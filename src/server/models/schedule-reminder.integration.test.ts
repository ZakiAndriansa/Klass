import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/mysql2/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/env", async () => {
  const { resolveTestDatabaseUrl } = await import("@/server/db/test-db-safety");
  return { env: { DATABASE_URL: resolveTestDatabaseUrl(process.env.TEST_DATABASE_URL) } };
});

import { db } from "@/server/db";
import { users } from "@/server/db/schema/auth";
import { classes, classMembers } from "@/server/db/schema/class";
import { scheduleExceptions, schedules, subclasses } from "@/server/db/schema/subclass";
import { pushSubscriptions } from "@/server/db/schema/website";
import { assertSafeTestDatabaseUrl } from "@/server/db/test-db-safety";

import { pushSubscriptionModel } from "./push-subscription";
import { scheduleModel } from "./schedule";

const jalankanDenganDb = process.env.TEST_DATABASE_URL !== undefined ? describe : describe.skip;

async function bersihkanData() {
  assertSafeTestDatabaseUrl(process.env.TEST_DATABASE_URL);
  await db.delete(classes);
  await db.delete(users);
}

/** Id jadwal yang mulai dalam 30 menit setelah `waktu` (ditulis dalam WIB). */
async function akanMulai(waktu: string) {
  const dari = new Date(`${waktu}+07:00`);
  const hasil = await scheduleModel.listUpcoming(dari, new Date(dari.getTime() + 30 * 60_000));
  return hasil.map(({ scheduleId }) => scheduleId);
}

jalankanDenganDb("pengingat jadwal (MySQL 8.4 nyata)", () => {
  beforeAll(async () => {
    assertSafeTestDatabaseUrl(process.env.TEST_DATABASE_URL);
    await migrate(db, { migrationsFolder: "./drizzle" });
  });

  // Senin 21 Desember 2026 pukul 08.00, mingguan.
  beforeEach(async () => {
    await bersihkanData();
    await db.insert(users).values([
      { id: "u-1", name: "Anggota", email: "anggota@uji.test", emailVerified: true },
      { id: "u-2", name: "Orang Luar", email: "luar@uji.test", emailVerified: true },
    ]);
    await db
      .insert(classes)
      .values({ id: "k-1", name: "Kelas Uji", createdBy: "u-1", status: "active" });
    await db.insert(classMembers).values({ classId: "k-1", userId: "u-1" });
    await db.insert(subclasses).values({ id: "s-1", classId: "k-1", name: "Basis Data" });
    await db.insert(schedules).values({
      id: "j-1",
      subclassId: "s-1",
      weekday: 1,
      startTime: "08:00:00",
      endTime: "09:40:00",
    });
  });

  afterAll(async () => {
    await bersihkanData();
    await db.$client.end();
  });

  it("hanya menemukan pertemuan yang mulai dalam 30 menit", async () => {
    await expect(akanMulai("2026-12-21T07:29:59")).resolves.toEqual([]);
    await expect(akanMulai("2026-12-21T07:30:00")).resolves.toEqual(["j-1"]);
    await expect(akanMulai("2026-12-21T07:59:59")).resolves.toEqual(["j-1"]);
    await expect(akanMulai("2026-12-21T08:00:00")).resolves.toEqual([]);
    await expect(akanMulai("2026-12-22T07:30:00")).resolves.toEqual([]);
  });

  it("mengklaim satu pertemuan sekali saja, minggu berikutnya tetap diingatkan", async () => {
    const mulai = new Date("2026-12-21T08:00:00+07:00");
    const klaim = await Promise.all([
      scheduleModel.claimReminder("j-1", mulai),
      scheduleModel.claimReminder("j-1", mulai),
    ]);

    expect(klaim.sort()).toEqual([false, true]);
    await expect(akanMulai("2026-12-21T07:40:00")).resolves.toEqual([]);
    await expect(akanMulai("2026-12-28T07:40:00")).resolves.toEqual(["j-1"]);
    await expect(scheduleModel.claimReminder("sudah-dihapus", mulai)).resolves.toBe(false);
  });

  it("tidak mengingatkan pertemuan yang ditiadakan", async () => {
    await db
      .insert(scheduleExceptions)
      .values({ scheduleId: "j-1", originalDate: "2026-12-21", cancelled: true });

    await expect(akanMulai("2026-12-21T07:30:00")).resolves.toEqual([]);
  });

  it("mengikuti waktu baru pertemuan yang dipindah ke hari lain", async () => {
    await db.insert(scheduleExceptions).values({
      scheduleId: "j-1",
      originalDate: "2026-12-21",
      date: "2026-12-23",
      startTime: "13:00:00",
      endTime: "14:40:00",
      status: "online",
    });

    await expect(akanMulai("2026-12-21T07:30:00")).resolves.toEqual([]);
    await expect(akanMulai("2026-12-23T12:30:00")).resolves.toEqual(["j-1"]);
  });

  it("menemukan jadwal satu tanggal yang mulai lewat tengah malam", async () => {
    await db.insert(schedules).values({
      id: "j-2",
      subclassId: "s-1",
      weekday: 4,
      date: "2026-12-24",
      startTime: "00:10:00",
      endTime: "01:00:00",
    });

    await expect(akanMulai("2026-12-23T23:45:00")).resolves.toEqual(["j-2"]);
  });

  it("melewati kelas yang diarsipkan", async () => {
    await db.update(classes).set({ status: "archived" }).where(eq(classes.id, "k-1"));

    await expect(akanMulai("2026-12-21T07:30:00")).resolves.toEqual([]);
  });

  it("penerimanya hanya langganan milik anggota kelas", async () => {
    await db.insert(pushSubscriptions).values(
      ["u-1", "u-2"].map((userId) => ({
        id: `l-${userId}`,
        userId,
        endpoint: `https://push.test/${userId}`,
        p256dh: "p",
        auth: "a",
      })),
    );

    const penerima = await pushSubscriptionModel.listForSchedule("k-1");
    expect(penerima.map(({ id }) => id)).toEqual(["l-u-1"]);
  });
});
