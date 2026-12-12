import { migrate } from "drizzle-orm/mysql2/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/env", async () => {
  const { resolveTestDatabaseUrl } = await import("@/server/db/test-db-safety");
  return {
    env: {
      DATABASE_URL: resolveTestDatabaseUrl(process.env.TEST_DATABASE_URL),
    },
  };
});

import { db } from "@/server/db";
import { users } from "@/server/db/schema/auth";
import { userProfiles } from "@/server/db/schema/profile";
import { assertSafeTestDatabaseUrl } from "@/server/db/test-db-safety";

import { profileModel } from "./profile";

const testDbUrl = process.env.TEST_DATABASE_URL;
const jalankanDenganDb = testDbUrl !== undefined ? describe : describe.skip;

async function bersihkanData() {
  assertSafeTestDatabaseUrl(process.env.TEST_DATABASE_URL);
  await db.delete(userProfiles);
  await db.delete(users);
}

jalankanDenganDb("transaksi update profil (MySQL 8.4 nyata)", () => {
  beforeAll(async () => {
    assertSafeTestDatabaseUrl(process.env.TEST_DATABASE_URL);
    await migrate(db, { migrationsFolder: "./drizzle" });
  });

  beforeEach(async () => {
    await bersihkanData();
    await db.insert(users).values({
      id: "u-profil",
      name: "Fadlan Awal",
      email: "fadlan.tx@uji.test",
      emailVerified: true,
    });
    await db.insert(userProfiles).values({
      userId: "u-profil",
      nim: "1313624001",
      bio: "Bio awal",
    });
  });

  afterAll(async () => {
    await bersihkanData();
    await (globalThis as { poolKlass?: { end?: () => Promise<void> } }).poolKlass?.end?.();
  });

  it("menyimpan perubahan users dan user_profiles secara atomik", async () => {
    const hasil = await profileModel.update("u-profil", {
      name: "Fadlan Terbarui",
      nim: "1313624099",
      bio: "Bio baru",
    });

    expect(hasil).toMatchObject({
      id: "u-profil",
      name: "Fadlan Terbarui",
      nim: "1313624099",
      bio: "Bio baru",
    });
  });

  it("membatalkan perubahan users (ROLLBACK) jika penulisan user_profiles gagal", async () => {
    const transaksiAsli = db.transaction.bind(db);
    vi.spyOn(db, "transaction").mockImplementationOnce((callback) =>
      transaksiAsli(async (tx) => {
        const txDenganGagalInsert = new Proxy(tx, {
          get(target, prop, receiver) {
            if (prop === "insert") {
              return () => {
                throw new Error("Simulasi gagal penulisan user_profiles");
              };
            }
            return Reflect.get(target, prop, receiver);
          },
        });
        return callback(txDenganGagalInsert);
      }),
    );

    await expect(
      profileModel.update("u-profil", {
        name: "Nama Seharusnya Batal",
        nim: "1313624077",
        bio: "Bio batal",
      }),
    ).rejects.toThrow("Simulasi gagal penulisan user_profiles");

    const setelahGagal = await profileModel.findById("u-profil");
    expect(setelahGagal?.name).toBe("Fadlan Awal");
    expect(setelahGagal?.nim).toBe("1313624001");
    expect(setelahGagal?.bio).toBe("Bio awal");
  });
});
