import { and, eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/mysql2/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/env", () => ({
  env: {
    DATABASE_URL: process.env.TEST_DATABASE_URL ?? "mysql://localhost/klass_test_skipped",
  },
}));

import { db } from "@/server/db";
import { users } from "@/server/db/schema/auth";
import { classBans, classMembers, classes } from "@/server/db/schema/class";
import {
  assignmentProgress,
  assignments,
  subclassPj,
  subclasses,
} from "@/server/db/schema/subclass";
import { ConflictError } from "@/server/http/errors";

import { assignmentModel } from "./assignment";
import { classMemberModel } from "./class-member";

const testDbUrl = process.env.TEST_DATABASE_URL;
const jalankanDenganDb = testDbUrl ? describe : describe.skip;

async function bersihkanDataUji() {
  await db.delete(assignmentProgress);
  await db.delete(assignments);
  await db.delete(subclassPj);
  await db.delete(subclasses);
  await db.delete(classBans);
  await db.delete(classMembers);
  await db.delete(classes);
  await db.delete(users);
}

async function siapkanSkenarioDasar() {
  const waktu = new Date("2026-12-20T12:00:00.000Z");

  await db.insert(users).values([
    { id: "u-admin-1", name: "Admin 1", email: "admin1@uji.test", emailVerified: true },
    { id: "u-admin-2", name: "Admin 2", email: "admin2@uji.test", emailVerified: true },
    { id: "u-target", name: "Anggota Target", email: "target@uji.test", emailVerified: true },
    { id: "u-lain", name: "Anggota Lain", email: "lain@uji.test", emailVerified: true },
  ]);

  await db.insert(classes).values([
    { id: "kelas-a", name: "Kelas A", createdBy: "u-admin-1", status: "active" },
    { id: "kelas-b", name: "Kelas B", createdBy: "u-admin-1", status: "active" },
  ]);

  await db.insert(classMembers).values([
    { classId: "kelas-a", userId: "u-admin-1", role: "admin" },
    { classId: "kelas-a", userId: "u-target", role: "member" },
    { classId: "kelas-a", userId: "u-lain", role: "member" },
    { classId: "kelas-b", userId: "u-admin-1", role: "admin" },
    { classId: "kelas-b", userId: "u-target", role: "member" },
  ]);

  await db.insert(subclasses).values([
    { id: "sub-a1", classId: "kelas-a", name: "Basis Data" },
    { id: "sub-a2", classId: "kelas-a", name: "Pemrograman Web" },
    { id: "sub-b1", classId: "kelas-b", name: "Algoritma" },
  ]);

  await db.insert(subclassPj).values([
    { subclassId: "sub-a1", userId: "u-target" },
    { subclassId: "sub-b1", userId: "u-target" },
  ]);

  await db.insert(assignments).values([
    { id: "tgs-a1", subclassId: "sub-a1", title: "Tugas A1", createdBy: "u-admin-1", dueAt: waktu },
    { id: "tgs-a2", subclassId: "sub-a2", title: "Tugas A2", createdBy: "u-admin-1", dueAt: waktu },
    { id: "tgs-b1", subclassId: "sub-b1", title: "Tugas B1", createdBy: "u-admin-1", dueAt: waktu },
  ]);

  await db.insert(assignmentProgress).values([
    { assignmentId: "tgs-a1", userId: "u-target", status: "doing" },
    { assignmentId: "tgs-a2", userId: "u-target", status: "done" },
    { assignmentId: "tgs-b1", userId: "u-target", status: "done" },
    { assignmentId: "tgs-a1", userId: "u-lain", status: "doing" },
  ]);
}

jalankanDenganDb("integritas keanggotaan dan progres tugas (MySQL 8.4 nyata)", () => {
  beforeAll(async () => {
    await migrate(db, { migrationsFolder: "./drizzle" });
  });

  beforeEach(async () => {
    await bersihkanDataUji();
    await siapkanSkenarioDasar();
  });

  afterAll(async () => {
    await bersihkanDataUji();
    await (globalThis as { poolKlass?: { end?: () => Promise<void> } }).poolKlass?.end?.();
  });

  it("menghapus progres tugas dan PJ hanya di kelas asal saat keluar sendiri (leave)", async () => {
    const keluar = await classMemberModel.removeMember("kelas-a", "u-target");
    expect(keluar).toMatchObject({ classId: "kelas-a", userId: "u-target" });

    // Progres target di kelas A bersih, progres di kelas B tetap utuh.
    const progresTarget = await db
      .select()
      .from(assignmentProgress)
      .where(eq(assignmentProgress.userId, "u-target"));
    expect(progresTarget).toHaveLength(1);
    expect(progresTarget[0]).toMatchObject({ assignmentId: "tgs-b1", status: "done" });

    // Progres anggota lain di kelas A tetap utuh.
    const progresLain = await db
      .select()
      .from(assignmentProgress)
      .where(eq(assignmentProgress.userId, "u-lain"));
    expect(progresLain).toHaveLength(1);
    expect(progresLain[0]).toMatchObject({ assignmentId: "tgs-a1", status: "doing" });

    // PJ target di kelas A terhapus, di kelas B tetap ada.
    const pjTarget = await db.select().from(subclassPj).where(eq(subclassPj.userId, "u-target"));
    expect(pjTarget).toHaveLength(1);
    expect(pjTarget[0]?.subclassId).toBe("sub-b1");
  });

  it("membersihkan progres saat kick & ban serta membuka jalan hapus akun user tanpa tertahan RESTRICT", async () => {
    await classMemberModel.removeMember("kelas-a", "u-target", {
      onlyMembers: true,
      ban: { reason: "Spam" },
    });
    await classMemberModel.removeMember("kelas-b", "u-target");

    const banBaris = await db
      .select()
      .from(classBans)
      .where(and(eq(classBans.classId, "kelas-a"), eq(classBans.userId, "u-target")));
    expect(banBaris).toHaveLength(1);
    expect(banBaris[0]?.reason).toBe("Spam");

    // Pastikan tidak ada baris progres yatim sehingga DELETE FROM users berhasil.
    const progresTersisa = await db
      .select()
      .from(assignmentProgress)
      .where(eq(assignmentProgress.userId, "u-target"));
    expect(progresTersisa).toHaveLength(0);

    await db.delete(users).where(eq(users.id, "u-target"));
    const userTersisa = await db.select().from(users).where(eq(users.id, "u-target"));
    expect(userTersisa).toHaveLength(0);
  });

  it("menjaga aturan minimal satu admin tanpa menghapus progres, PJ, atau keanggotaan", async () => {
    await db
      .insert(assignmentProgress)
      .values({ assignmentId: "tgs-a1", userId: "u-admin-1", status: "done" });

    await expect(classMemberModel.removeMember("kelas-a", "u-admin-1")).rejects.toThrow(
      ConflictError,
    );

    const anggotaAdmin = await classMemberModel.findMember("kelas-a", "u-admin-1");
    expect(anggotaAdmin?.role).toBe("admin");

    const progresAdmin = await db
      .select()
      .from(assignmentProgress)
      .where(
        and(
          eq(assignmentProgress.assignmentId, "tgs-a1"),
          eq(assignmentProgress.userId, "u-admin-1"),
        ),
      );
    expect(progresAdmin).toHaveLength(1);
  });

  it("menolak upsertProgress untuk bukan anggota dan bebas race condition saat kick bersamaan", async () => {
    await expect(
      assignmentModel.upsertProgress("kelas-a", "sub-a1", "tgs-a1", "u-admin-2", "doing"),
    ).rejects.toThrow("Pengguna bukan anggota kelas ini.");

    // Simulasi race condition: keluarkan anggota bersamaan dengan pembaruan progres.
    const [hasilKeluarkan, hasilProgres] = await Promise.allSettled([
      classMemberModel.removeMember("kelas-a", "u-target", { onlyMembers: true }),
      assignmentModel.upsertProgress("kelas-a", "sub-a1", "tgs-a1", "u-target", "doing"),
    ]);

    expect(hasilKeluarkan.status).toBe("fulfilled");
    // Apapun urutan eksekusinya, setelah removeMember selesai tidak boleh ada progres tersisa di kelas A.
    const progresKelasA = await assignmentModel.listMyProgressByClass("kelas-a", "u-target");
    expect(progresKelasA).toHaveLength(0);
    if (hasilProgres.status === "rejected") {
      expect(hasilProgres.reason).toBeInstanceOf(ConflictError);
    }
  });
});
