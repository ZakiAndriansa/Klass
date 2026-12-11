import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/mysql2/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/env", () => ({
  env: {
    NODE_ENV: "test",
    DATABASE_URL: process.env.TEST_DATABASE_URL ?? "mysql://localhost/klass_test_skipped",
  },
}));

import { db } from "@/server/db";
import { accounts, users } from "@/server/db/schema/auth";
import { classMembers, classes } from "@/server/db/schema/class";
import { userProfiles } from "@/server/db/schema/profile";
import {
  assignmentProgress,
  assignmentReminders,
  assignments,
  materials,
  schedules,
  subclassPj,
  subclasses,
} from "@/server/db/schema/subclass";

import { assertSafeForDevSeed, seedDevData } from "./seed-dev";

describe("pengaman assertSafeForDevSeed", () => {
  it("menolak NODE_ENV production meskipun memakai database localhost", () => {
    expect(() =>
      assertSafeForDevSeed("mysql://klass:klass_dev@localhost:3307/klass", "production"),
    ).toThrow("produksi");
  });

  it("menolak host non-lokal seperti database beta atau production", () => {
    expect(() =>
      assertSafeForDevSeed("mysql://user:pass@beta.klass.my.id:3306/klass", "development"),
    ).toThrow("bukan host lokal");
  });

  it("mengizinkan host pengembangan lokal saat mode development atau test", () => {
    expect(() =>
      assertSafeForDevSeed("mysql://klass:klass_dev@localhost:3307/klass", "development"),
    ).not.toThrow();
    expect(() => assertSafeForDevSeed("mysql://root@127.0.0.1:3306/klass", "test")).not.toThrow();
    expect(() =>
      assertSafeForDevSeed("mysql://klass:klass_dev@db:3306/klass", "development"),
    ).not.toThrow();
  });
});

const testDbUrl = process.env.TEST_DATABASE_URL;
const jalankanDenganDb = testDbUrl ? describe : describe.skip;

async function bersihkanData() {
  await db.delete(assignmentProgress);
  await db.delete(assignmentReminders);
  await db.delete(assignments);
  await db.delete(schedules);
  await db.delete(materials);
  await db.delete(subclassPj);
  await db.delete(subclasses);
  await db.delete(classMembers);
  await db.delete(classes);
  await db.delete(userProfiles);
  await db.delete(accounts);
  await db.delete(users);
}

jalankanDenganDb("seedDevData BE-F12 (MySQL 8.4 nyata)", () => {
  beforeAll(async () => {
    await migrate(db, { migrationsFolder: "./drizzle" });
  });

  beforeEach(async () => {
    await bersihkanData();
  });

  afterAll(async () => {
    await bersihkanData();
    await (globalThis as { poolKlass?: { end?: () => Promise<void> } }).poolKlass?.end?.();
  });

  it("mengisi data contoh lengkap secara idempoten dan tidak menimpa data yang sudah ada", async () => {
    const pertama = await seedDevData();
    expect(pertama).toMatchObject({
      accountsPrepared: 5,
      classId: "dev-kelas-contoh",
      subclassIds: ["dev-subkelas-basdat", "dev-subkelas-ppw"],
    });

    // Pastikan credential login Better Auth dan keanggotaan terbentuk.
    const semuaAkun = await db.select().from(accounts);
    expect(semuaAkun).toHaveLength(5);

    const anggota = await db
      .select()
      .from(classMembers)
      .where(eq(classMembers.classId, "dev-kelas-contoh"));
    expect(anggota).toHaveLength(3);

    const pj = await db
      .select()
      .from(subclassPj)
      .where(eq(subclassPj.subclassId, "dev-subkelas-basdat"));
    expect(pj).toHaveLength(1);
    expect(pj[0]?.userId).toBe("dev-pj");

    // Tambah kelas buatan pengguna dan ubah nama kelas contoh untuk menguji sifat non-destruktif.
    await db.insert(classes).values({
      id: "kelas-buatan-pengguna",
      name: "Kelas Milik Sendiri",
      createdBy: "dev-pengguna",
      status: "active",
    });
    await db
      .update(classes)
      .set({ name: "Nama Sudah Diedit" })
      .where(eq(classes.id, "dev-kelas-contoh"));

    // Jalankan seed untuk kedua kalinya: wajib sukses tanpa duplikasi maupun menghapus perubahan.
    await expect(seedDevData()).resolves.toMatchObject({ classId: "dev-kelas-contoh" });

    const kelasContoh = await db.select().from(classes).where(eq(classes.id, "dev-kelas-contoh"));
    expect(kelasContoh[0]?.name).toBe("Nama Sudah Diedit");

    const kelasPengguna = await db
      .select()
      .from(classes)
      .where(eq(classes.id, "kelas-buatan-pengguna"));
    expect(kelasPengguna).toHaveLength(1);
    expect(await db.select().from(subclasses)).toHaveLength(2);
    expect(await db.select().from(materials)).toHaveLength(2);
    expect(await db.select().from(schedules)).toHaveLength(2);
    expect(await db.select().from(assignments)).toHaveLength(2);
    expect(await db.select().from(assignmentProgress)).toHaveLength(2);
  });
});
