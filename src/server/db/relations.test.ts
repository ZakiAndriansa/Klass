import { createTableRelationsHelpers, eq, extractTablesRelationalConfig } from "drizzle-orm";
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
import * as schema from "@/server/db/schema";
import { users } from "@/server/db/schema/auth";
import { classes } from "@/server/db/schema/class";
import { userAvatars, userProfiles } from "@/server/db/schema/profile";
import { schedules, subclasses } from "@/server/db/schema/subclass";

import { assertSafeTestDatabaseUrl } from "./test-db-safety";

describe("relasi schema Drizzle", () => {
  it("mendaftarkan seluruh relasi yang sebelumnya belum lengkap tanpa konflik", () => {
    const hasil = extractTablesRelationalConfig(schema, createTableRelationsHelpers);

    expect(Object.keys(hasil.tables.classes.relations)).toEqual(
      expect.arrayContaining(["creator", "members", "bans", "adminInvites", "subclasses"]),
    );
    expect(Object.keys(hasil.tables.users.relations)).toEqual(
      expect.arrayContaining([
        "sessions",
        "accounts",
        "profile",
        "avatar",
        "createdClasses",
        "classMemberships",
        "subclassPjs",
        "uploadedMaterials",
        "createdAssignments",
        "assignmentProgress",
        "pushSubscriptions",
      ]),
    );
    expect(Object.keys(hasil.tables.userProfiles.relations)).toEqual(["user"]);
    expect(Object.keys(hasil.tables.userAvatars.relations)).toEqual(["user"]);
  });
});

const testDbUrl = process.env.TEST_DATABASE_URL;
const jalankanDenganDb = testDbUrl !== undefined ? describe : describe.skip;

async function bersihkanData() {
  assertSafeTestDatabaseUrl(process.env.TEST_DATABASE_URL);
  await db.delete(schedules);
  await db.delete(subclasses);
  await db.delete(classes);
  await db.delete(userAvatars);
  await db.delete(userProfiles);
  await db.delete(users);
}

jalankanDenganDb("relasi Drizzle dan indeks jadwal kalender (MySQL 8.4 nyata)", () => {
  beforeAll(async () => {
    assertSafeTestDatabaseUrl(process.env.TEST_DATABASE_URL);
    await migrate(db, { migrationsFolder: "./drizzle" });
  });

  beforeEach(async () => {
    await bersihkanData();
    await db.insert(users).values({
      id: "u-rel",
      name: "Fadlan Relasi",
      email: "fadlan.rel@uji.test",
      emailVerified: true,
    });
    await db.insert(userProfiles).values({
      userId: "u-rel",
      nim: "1313624001",
      bio: "Bio uji relasi",
    });
    await db.insert(userAvatars).values({
      userId: "u-rel",
      fileType: "image/png",
      fileSize: 4,
      fileData: Buffer.from("png1"),
    });
    await db.insert(classes).values({
      id: "k-rel",
      name: "Kelas Relasi",
      createdBy: "u-rel",
      status: "active",
    });
    await db.insert(subclasses).values([
      { id: "s-rel-1", classId: "k-rel", name: "Basis Data" },
      { id: "s-rel-2", classId: "k-rel", name: "Pemrograman Web" },
    ]);
  });

  afterAll(async () => {
    await bersihkanData();
    await (globalThis as { poolKlass?: { end?: () => Promise<void> } }).poolKlass?.end?.();
  });

  it("dapat membaca relasi classes -> subclasses, creator dan users <-> profile/avatar via db.query", async () => {
    const kelasDenganSubkelas = await db.query.classes.findFirst({
      where: eq(classes.id, "k-rel"),
      with: {
        creator: true,
        subclasses: true,
      },
    });
    expect(kelasDenganSubkelas?.creator?.id).toBe("u-rel");
    expect(kelasDenganSubkelas?.subclasses).toHaveLength(2);

    const penggunaDenganProfil = await db.query.users.findFirst({
      where: eq(users.id, "u-rel"),
      with: {
        profile: true,
        avatar: true,
        createdClasses: true,
      },
    });
    expect(penggunaDenganProfil?.profile?.nim).toBe("1313624001");
    expect(penggunaDenganProfil?.avatar?.fileType).toBe("image/png");
    expect(penggunaDenganProfil?.createdClasses).toHaveLength(1);

    const profilDenganUser = await db.query.userProfiles.findFirst({
      where: eq(userProfiles.userId, "u-rel"),
      with: { user: true },
    });
    expect(profilDenganUser?.user.email).toBe("fadlan.rel@uji.test");
  });
});
