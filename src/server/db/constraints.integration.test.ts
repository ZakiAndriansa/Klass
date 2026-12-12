import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/mysql2/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/env", async () => {
  const { resolveTestDatabaseUrl } = await import("./test-db-safety");
  return {
    env: {
      DATABASE_URL: resolveTestDatabaseUrl(process.env.TEST_DATABASE_URL),
    },
  };
});

import { db } from "@/server/db";
import { users } from "@/server/db/schema/auth";
import { classBans, classes } from "@/server/db/schema/class";
import { userAvatars, userProfiles } from "@/server/db/schema/profile";
import { assignments, materials, schedules, subclasses } from "@/server/db/schema/subclass";

import { assertSafeTestDatabaseUrl } from "./test-db-safety";

const testDbUrl = process.env.TEST_DATABASE_URL;
const jalankanDenganDb = testDbUrl !== undefined ? describe : describe.skip;

function dapatkanErrorCode(galat: unknown): string | undefined {
  if (!galat || typeof galat !== "object") return undefined;
  if ("code" in galat && typeof galat.code === "string") return galat.code;
  if ("cause" in galat) return dapatkanErrorCode(galat.cause);
  return undefined;
}

async function expectConstraintDitolak(aksi: Promise<unknown>) {
  try {
    await aksi;
    expect.fail("Seharusnya ditolak oleh CHECK constraint MySQL.");
  } catch (galat) {
    expect(dapatkanErrorCode(galat)).toBe("ER_CHECK_CONSTRAINT_VIOLATED");
  }
}

async function bersihkanData() {
  assertSafeTestDatabaseUrl(process.env.TEST_DATABASE_URL);
  await db.delete(assignments);
  await db.delete(schedules);
  await db.delete(materials);
  await db.delete(subclasses);
  await db.delete(classBans);
  await db.delete(classes);
  await db.delete(userAvatars);
  await db.delete(userProfiles);
  await db.delete(users);
}

jalankanDenganDb("pengaman CHECK constraint database (MySQL 8.4 nyata)", () => {
  beforeAll(async () => {
    assertSafeTestDatabaseUrl(process.env.TEST_DATABASE_URL);
    await migrate(db, { migrationsFolder: "./drizzle" });
  });

  beforeEach(async () => {
    await bersihkanData();
    await db
      .insert(users)
      .values({ id: "u-1", name: "Fadlan", email: "fadlan@uji.test", emailVerified: true });
    await db.insert(classes).values({
      id: "k-1",
      name: "Kelas Uji",
      createdBy: "u-1",
      status: "active",
      memberLimit: 40,
    });
    await db.insert(subclasses).values({
      id: "s-1",
      classId: "k-1",
      name: "Basis Data",
      description: "Deskripsi awal",
    });
  });

  afterAll(async () => {
    await bersihkanData();
    await (globalThis as { poolKlass?: { end?: () => Promise<void> } }).poolKlass?.end?.();
  });

  it("menegakkan classes.member_limit NULL atau 1..10000 pada INSERT dan UPDATE", async () => {
    await expect(
      db.insert(classes).values({ id: "k-null", name: "Tanpa Batas", memberLimit: null }),
    ).resolves.toBeDefined();
    await expect(
      db.insert(classes).values({ id: "k-min", name: "Batas Min", memberLimit: 1 }),
    ).resolves.toBeDefined();
    await expect(
      db.insert(classes).values({ id: "k-max", name: "Batas Maks", memberLimit: 10000 }),
    ).resolves.toBeDefined();

    await expectConstraintDitolak(
      db.insert(classes).values({ id: "k-0", name: "Batas Nol", memberLimit: 0 }),
    );
    await expectConstraintDitolak(
      db.insert(classes).values({ id: "k-neg", name: "Batas Negatif", memberLimit: -1 }),
    );
    await expectConstraintDitolak(
      db.insert(classes).values({ id: "k-over", name: "Batas Lebih", memberLimit: 10001 }),
    );
    await expectConstraintDitolak(
      db.update(classes).set({ memberLimit: 0 }).where(eq(classes.id, "k-1")),
    );
  });

  it("menegakkan urutan waktu dan kesesuaian tanggal-hari pada schedules (INSERT dan UPDATE)", async () => {
    // 2026-12-07 adalah Senin (weekday 1) .. 2026-12-13 adalah Minggu (weekday 7).
    const contohTanggal = [
      { id: "j-1", weekday: 1, date: "2026-12-07" },
      { id: "j-2", weekday: 2, date: "2026-12-08" },
      { id: "j-3", weekday: 3, date: "2026-12-09" },
      { id: "j-4", weekday: 4, date: "2026-12-10" },
      { id: "j-5", weekday: 5, date: "2026-12-11" },
      { id: "j-6", weekday: 6, date: "2026-12-12" },
      { id: "j-7", weekday: 7, date: "2026-12-13" },
    ];
    for (const item of contohTanggal) {
      await expect(
        db.insert(schedules).values({
          id: item.id,
          subclassId: "s-1",
          weekday: item.weekday,
          date: item.date,
          startTime: "08:00:00",
          endTime: "09:40:00",
        }),
      ).resolves.toBeDefined();
    }

    // Jadwal berulang mingguan (date = null) valid.
    await expect(
      db.insert(schedules).values({
        id: "j-mingguan",
        subclassId: "s-1",
        weekday: 4,
        date: null,
        startTime: "10:00:00",
        endTime: "11:40:00",
      }),
    ).resolves.toBeDefined();

    // end_time <= start_time ditolak.
    await expectConstraintDitolak(
      db.insert(schedules).values({
        id: "j-jam-sama",
        subclassId: "s-1",
        weekday: 1,
        date: null,
        startTime: "08:00:00",
        endTime: "08:00:00",
      }),
    );
    await expectConstraintDitolak(
      db.update(schedules).set({ endTime: "07:00:00" }).where(eq(schedules.id, "j-1")),
    );

    // date tidak cocok dengan weekday ditolak saat INSERT maupun UPDATE.
    await expectConstraintDitolak(
      db.insert(schedules).values({
        id: "j-hari-salah",
        subclassId: "s-1",
        weekday: 2,
        date: "2026-12-07", // Senin, bukan Selasa
        startTime: "08:00:00",
        endTime: "09:40:00",
      }),
    );
    await expectConstraintDitolak(
      db.update(schedules).set({ date: "2026-12-08" }).where(eq(schedules.id, "j-1")),
    );
  });

  it("menegakkan sumber dan ukuran file pada materials", async () => {
    await expect(
      db.insert(materials).values({
        id: "m-link",
        subclassId: "s-1",
        uploadedBy: "u-1",
        title: "Link",
        linkUrl: "https://example.test/modul",
      }),
    ).resolves.toBeDefined();

    await expect(
      db.insert(materials).values({
        id: "m-foto",
        subclassId: "s-1",
        uploadedBy: "u-1",
        title: "Foto",
        fileName: "a.png",
        fileSize: 5_242_880,
        fileData: Buffer.from("png"),
        fileType: "image/png",
      }),
    ).resolves.toBeDefined();

    await expectConstraintDitolak(
      db.insert(materials).values({
        id: "m-kosong",
        subclassId: "s-1",
        uploadedBy: "u-1",
        title: "Tanpa Sumber",
      }),
    );
    await expectConstraintDitolak(
      db.insert(materials).values({
        id: "m-foto-besar",
        subclassId: "s-1",
        uploadedBy: "u-1",
        title: "Kebesaran",
        fileSize: 5_242_881,
        fileData: Buffer.from("png"),
        fileType: "image/png",
      }),
    );
    await expectConstraintDitolak(
      db.update(materials).set({ linkUrl: null }).where(eq(materials.id, "m-link")),
    );
  });

  it("menegakkan batas panjang teks dan ukuran avatar serta membolehkan NIM non-unik sesuai PRD", async () => {
    // Subkelas <= 125
    await expect(
      db
        .update(subclasses)
        .set({ description: "a".repeat(125) })
        .where(eq(subclasses.id, "s-1")),
    ).resolves.toBeDefined();
    await expectConstraintDitolak(
      db
        .update(subclasses)
        .set({ description: "a".repeat(126) })
        .where(eq(subclasses.id, "s-1")),
    );

    // Tugas <= 250
    const dueAt = new Date("2026-12-25T12:00:00.000Z");
    await expect(
      db.insert(assignments).values({
        id: "t-1",
        subclassId: "s-1",
        title: "Tugas",
        description: "b".repeat(250),
        dueAt,
      }),
    ).resolves.toBeDefined();
    await expectConstraintDitolak(
      db
        .update(assignments)
        .set({ description: "b".repeat(251) })
        .where(eq(assignments.id, "t-1")),
    );

    // Ban reason <= 500
    await expect(
      db.insert(classBans).values({ classId: "k-1", userId: "u-1", reason: "c".repeat(500) }),
    ).resolves.toBeDefined();
    await expectConstraintDitolak(
      db
        .update(classBans)
        .set({ reason: "c".repeat(501) })
        .where(eq(classBans.classId, "k-1")),
    );

    // Bio <= 280 dan dua pengguna boleh memiliki NIM identik (multi-kampus)
    await db
      .insert(users)
      .values({ id: "u-2", name: "Sari", email: "sari@uji.test", emailVerified: true });
    await expect(
      db.insert(userProfiles).values([
        { userId: "u-1", nim: "1313624001", bio: "d".repeat(280) },
        { userId: "u-2", nim: "1313624001", bio: null },
      ]),
    ).resolves.toBeDefined();
    await expectConstraintDitolak(
      db
        .update(userProfiles)
        .set({ bio: "d".repeat(281) })
        .where(eq(userProfiles.userId, "u-1")),
    );

    // Avatar 1..2097152 byte
    await expect(
      db.insert(userAvatars).values({
        userId: "u-1",
        fileType: "image/png",
        fileSize: 2_097_152,
        fileData: Buffer.from("ok"),
      }),
    ).resolves.toBeDefined();
    await expectConstraintDitolak(
      db.update(userAvatars).set({ fileSize: 0 }).where(eq(userAvatars.userId, "u-1")),
    );
    await expectConstraintDitolak(
      db.update(userAvatars).set({ fileSize: 2_097_153 }).where(eq(userAvatars.userId, "u-1")),
    );
  });
});
