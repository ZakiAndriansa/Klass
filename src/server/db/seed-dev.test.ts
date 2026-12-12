import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/mysql2/migrator";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mockEnv = vi.hoisted(() => ({
  NODE_ENV: "test" as "development" | "test" | "production",
  DATABASE_URL: "mysql://localhost/klass_test_skipped",
  ALLOW_DEV_SEED: undefined as string | undefined,
}));

vi.mock("@/env", async () => {
  const { resolveTestDatabaseUrl } = await import("./test-db-safety");
  mockEnv.DATABASE_URL = resolveTestDatabaseUrl(process.env.TEST_DATABASE_URL);
  return { env: mockEnv };
});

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
import { assertSafeTestDatabaseUrl } from "./test-db-safety";

describe("pengaman assertSafeForDevSeed", () => {
  it("menolak host db tanpa izin eksplisit ALLOW_DEV_SEED=true", () => {
    expect(() =>
      assertSafeForDevSeed({
        databaseUrl: "mysql://klass:klass_dev@db:3306/klass",
        nodeEnv: "development",
      }),
    ).toThrow("ALLOW_DEV_SEED=true");
    expect(() =>
      assertSafeForDevSeed({
        databaseUrl: "mysql://klass:klass_dev@db:3306/klass",
        nodeEnv: "development",
        allowDevSeed: "false",
      }),
    ).toThrow("ALLOW_DEV_SEED=true");
  });

  it("menolak host localhost tanpa izin eksplisit ALLOW_DEV_SEED=true", () => {
    expect(() =>
      assertSafeForDevSeed({
        databaseUrl: "mysql://klass:klass_dev@localhost:3307/klass",
        nodeEnv: "development",
      }),
    ).toThrow("ALLOW_DEV_SEED=true");
    expect(() =>
      assertSafeForDevSeed({
        databaseUrl: "mysql://klass:klass_dev@localhost:3307/klass",
        nodeEnv: "development",
        allowDevSeed: "",
      }),
    ).toThrow("ALLOW_DEV_SEED=true");
  });

  it("menolak NODE_ENV kosong tanpa izin eksplisit", () => {
    expect(() =>
      assertSafeForDevSeed({
        databaseUrl: "mysql://klass:klass_dev@db:3306/klass",
        nodeEnv: undefined,
      }),
    ).toThrow("ALLOW_DEV_SEED=true");
    expect(() =>
      assertSafeForDevSeed({
        databaseUrl: "mysql://klass:klass_dev@localhost:3307/klass",
        nodeEnv: "",
      }),
    ).toThrow("ALLOW_DEV_SEED=true");
    expect(() =>
      assertSafeForDevSeed({
        databaseUrl: "mysql://klass:klass_dev@localhost:3307/klass",
        nodeEnv: "",
        allowDevSeed: "true",
      }),
    ).toThrow("NODE_ENV");
  });

  it("selalu menolak NODE_ENV production meskipun ALLOW_DEV_SEED=true", () => {
    expect(() =>
      assertSafeForDevSeed({
        databaseUrl: "mysql://klass:klass_dev@localhost:3307/klass",
        nodeEnv: "production",
        allowDevSeed: "true",
      }),
    ).toThrow("produksi");
  });

  it("menolak host non-lokal seperti database beta atau production meskipun ALLOW_DEV_SEED=true", () => {
    expect(() =>
      assertSafeForDevSeed({
        databaseUrl: "mysql://user:pass@beta.klass.my.id:3306/klass",
        nodeEnv: "development",
        allowDevSeed: "true",
      }),
    ).toThrow("bukan host lokal");
    expect(() =>
      assertSafeForDevSeed({
        databaseUrl: "mysql://user:pass@klass.my.id:3306/klass",
        nodeEnv: "development",
        allowDevSeed: "true",
      }),
    ).toThrow("bukan host lokal");
  });

  it("mengizinkan konfigurasi development dan test yang memenuhi seluruh persyaratan", () => {
    expect(() =>
      assertSafeForDevSeed({
        databaseUrl: "mysql://klass:klass_dev@localhost:3307/klass",
        nodeEnv: "development",
        allowDevSeed: "true",
      }),
    ).not.toThrow();
    expect(() =>
      assertSafeForDevSeed({
        databaseUrl: "mysql://root@127.0.0.1:3306/klass",
        nodeEnv: "test",
        allowDevSeed: "true",
      }),
    ).not.toThrow();
    expect(() =>
      assertSafeForDevSeed({
        databaseUrl: "mysql://klass:klass_dev@db:3306/klass",
        nodeEnv: "development",
        allowDevSeed: "true",
      }),
    ).not.toThrow();
  });
});

const testDbUrl = process.env.TEST_DATABASE_URL;
const jalankanDenganDb = testDbUrl !== undefined ? describe : describe.skip;

async function bersihkanData() {
  assertSafeTestDatabaseUrl(process.env.TEST_DATABASE_URL);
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
    assertSafeTestDatabaseUrl(process.env.TEST_DATABASE_URL);
    await migrate(db, { migrationsFolder: "./drizzle" });
  });

  beforeEach(async () => {
    mockEnv.ALLOW_DEV_SEED = undefined;
    await bersihkanData();
  });

  afterEach(() => {
    mockEnv.ALLOW_DEV_SEED = undefined;
  });

  afterAll(async () => {
    await bersihkanData();
    await (globalThis as { poolKlass?: { end?: () => Promise<void> } }).poolKlass?.end?.();
  });

  it("menolak seedDevData bila ALLOW_DEV_SEED tidak disetel eksplisit menjadi true", async () => {
    await expect(seedDevData()).rejects.toThrow("ALLOW_DEV_SEED=true");
  });

  it("mengisi data contoh lengkap secara idempoten dan tidak menimpa data yang sudah ada", async () => {
    mockEnv.ALLOW_DEV_SEED = "true";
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
