import "server-only";
import { randomInt } from "node:crypto";
import { eq, sql } from "drizzle-orm";

import { env } from "@/env";
import { prepareDevAccounts } from "@/server/auth";

import { db } from "./index";
import { classMembers, classes } from "./schema/class";
import { userProfiles } from "./schema/profile";
import {
  assignmentProgress,
  assignmentReminders,
  assignments,
  materials,
  schedules,
  subclassPj,
  subclasses,
} from "./schema/subclass";

const HOST_LOKAL = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "db"]);
const HURUF_KODE = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

const ID_KELAS_CONTOH = "dev-kelas-contoh";
const KODE_UNDANGAN_BAWAAN = "K25A-DEV9";

function kodeUndanganAcak() {
  let kode = "";
  for (let i = 0; i < 8; i++) {
    if (i === 4) kode += "-";
    kode += HURUF_KODE[randomInt(HURUF_KODE.length)];
  }
  return kode;
}

export type DevSeedSafetyOptions = {
  databaseUrl?: string;
  nodeEnv?: string;
  allowDevSeed?: string;
};

/**
 * Pengaman berlapis agar data contoh BE-F12 tidak pernah dijalankan pada database
 * produksi, server (`beta.klass.my.id` / `klass.my.id`), atau tanpa izin eksplisit.
 */
export function assertSafeForDevSeed(opsi?: DevSeedSafetyOptions): void {
  const databaseUrl = opsi ? opsi.databaseUrl : env.DATABASE_URL;
  const nodeEnv = opsi ? opsi.nodeEnv : env.NODE_ENV;
  const allowDevSeed = opsi ? opsi.allowDevSeed : env.ALLOW_DEV_SEED;

  if (nodeEnv === "production" || process.env.NODE_ENV === "production") {
    throw new Error("Seed data contoh dilarang dijalankan di lingkungan produksi.");
  }

  if (allowDevSeed !== "true") {
    throw new Error(
      "Seed data contoh ditolak: setel ALLOW_DEV_SEED=true secara eksplisit di lingkungan pengembangan lokal.",
    );
  }

  if (nodeEnv !== "development" && nodeEnv !== "test") {
    throw new Error(
      "Seed data contoh hanya boleh dijalankan saat NODE_ENV bernilai development atau test.",
    );
  }

  if (typeof databaseUrl !== "string" || databaseUrl.trim() === "") {
    throw new Error("DATABASE_URL tidak valid untuk menjalankan seed data contoh.");
  }

  let parsed: URL;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new Error("DATABASE_URL tidak valid untuk menjalankan seed data contoh.");
  }

  if (parsed.protocol !== "mysql:") {
    throw new Error("Seed data contoh hanya mendukung koneksi MySQL lokal.");
  }

  if (!HOST_LOKAL.has(parsed.hostname.toLowerCase())) {
    throw new Error(
      `Seed data contoh ditolak karena host database (${parsed.hostname}) bukan host lokal pengembangan.`,
    );
  }
}

export type DevSeedSummary = {
  accountsPrepared: number;
  classId: string;
  inviteCode: string | null;
  subclassIds: string[];
};

/**
 * Mengisi data contoh BE-F12 (akun pengembangan, 1 kelas, 2 subkelas, keanggotaan,
 * PJ, materi, jadwal, tugas, pengingat, dan progres) secara idempoten tanpa
 * menghapus atau menimpa data yang sudah ada.
 */
export async function seedDevData(): Promise<DevSeedSummary> {
  assertSafeForDevSeed();

  // Memakai helper Better Auth resmi dari Zaki (tanpa menulis kata sandi di berkas ini).
  await prepareDevAccounts();

  await db.transaction(async (tx) => {
    await tx
      .insert(userProfiles)
      .values([
        {
          userId: "dev-admin-kelas",
          nim: "0000000001",
          bio: "Akun contoh Admin Kelas untuk pengujian pengaturan kelas dan PJ.",
        },
        {
          userId: "dev-pj",
          nim: "0000000002",
          bio: "Akun contoh PJ Subkelas untuk pengujian materi, jadwal, dan tugas.",
        },
        {
          userId: "dev-anggota",
          nim: "0000000003",
          bio: "Akun contoh Anggota Kelas untuk pengujian papan progres.",
        },
      ])
      .onDuplicateKeyUpdate({ set: { userId: sql`${userProfiles.userId}` } });

    const [kelasAda] = await tx
      .select({ id: classes.id })
      .from(classes)
      .where(eq(classes.id, ID_KELAS_CONTOH))
      .limit(1);

    if (!kelasAda) {
      const [kodeDipakai] = await tx
        .select({ id: classes.id })
        .from(classes)
        .where(eq(classes.inviteCode, KODE_UNDANGAN_BAWAAN))
        .limit(1);
      const inviteCode = kodeDipakai ? kodeUndanganAcak() : KODE_UNDANGAN_BAWAAN;

      await tx.insert(classes).values({
        id: ID_KELAS_CONTOH,
        name: "Informatika Semester 3 (Contoh)",
        createdBy: "dev-admin-kelas",
        status: "active",
        isListed: true,
        inviteCode,
        memberLimit: 40,
      });
    }

    await tx
      .insert(classMembers)
      .values([
        { classId: ID_KELAS_CONTOH, userId: "dev-admin-kelas", role: "admin" },
        { classId: ID_KELAS_CONTOH, userId: "dev-pj", role: "member" },
        { classId: ID_KELAS_CONTOH, userId: "dev-anggota", role: "member" },
      ])
      .onDuplicateKeyUpdate({ set: { classId: sql`${classMembers.classId}` } });

    await tx
      .insert(subclasses)
      .values([
        {
          id: "dev-subkelas-basdat",
          classId: ID_KELAS_CONTOH,
          name: "Basis Data",
          description: "Perancangan ERD, normalisasi, transaksi, dan integritas relasional.",
          color: "#3B82F6",
        },
        {
          id: "dev-subkelas-ppw",
          classId: ID_KELAS_CONTOH,
          name: "Pemrograman Web",
          description: "Arsitektur MVC, REST API, validasi skema, dan antarmuka responsif.",
          color: "#22C55E",
        },
      ])
      .onDuplicateKeyUpdate({ set: { id: sql`${subclasses.id}` } });

    await tx
      .insert(subclassPj)
      .values([{ subclassId: "dev-subkelas-basdat", userId: "dev-pj" }])
      .onDuplicateKeyUpdate({ set: { subclassId: sql`${subclassPj.subclassId}` } });

    await tx
      .insert(materials)
      .values([
        {
          id: "dev-materi-basdat-1",
          subclassId: "dev-subkelas-basdat",
          uploadedBy: "dev-pj",
          title: "Modul Normalisasi 1NF sampai 3NF",
          linkUrl: "https://example.test/klass/modul-normalisasi-3nf",
        },
        {
          id: "dev-materi-ppw-1",
          subclassId: "dev-subkelas-ppw",
          uploadedBy: "dev-admin-kelas",
          title: "Panduan Arsitektur MVC & REST API",
          linkUrl: "https://example.test/klass/panduan-mvc-rest-api",
        },
      ])
      .onDuplicateKeyUpdate({ set: { id: sql`${materials.id}` } });

    await tx
      .insert(schedules)
      .values([
        {
          id: "dev-jadwal-basdat-senin",
          subclassId: "dev-subkelas-basdat",
          weekday: 1,
          date: null,
          startTime: "08:00:00",
          endTime: "09:40:00",
          status: "offline",
          note: "Gedung Contoh R.301",
        },
        {
          id: "dev-jadwal-ppw-rabu",
          subclassId: "dev-subkelas-ppw",
          weekday: 3,
          date: null,
          startTime: "10:00:00",
          endTime: "11:40:00",
          status: "hybrid",
          note: "Gedung Contoh R.204 / Ruang Rapat Virtual",
        },
      ])
      .onDuplicateKeyUpdate({ set: { id: sql`${schedules.id}` } });

    const dueBasdat = new Date("2027-01-15T16:59:00.000Z");
    const duePpw = new Date("2027-01-20T16:59:00.000Z");
    const remindBasdat = new Date("2027-01-14T16:59:00.000Z");

    await tx
      .insert(assignments)
      .values([
        {
          id: "dev-tugas-basdat-1",
          subclassId: "dev-subkelas-basdat",
          createdBy: "dev-pj",
          title: "Perancangan ERD & Normalisasi",
          description: "Kumpulkan diagram ERD Crow's Foot beserta penjabaran bentuk normal ke-3.",
          dueAt: dueBasdat,
        },
        {
          id: "dev-tugas-ppw-1",
          subclassId: "dev-subkelas-ppw",
          createdBy: "dev-admin-kelas",
          title: "Implementasi Endpoint CRUD",
          description: "Buat endpoint tervalidasi Zod beserta uji controller dan model.",
          dueAt: duePpw,
        },
      ])
      .onDuplicateKeyUpdate({ set: { id: sql`${assignments.id}` } });

    await tx
      .insert(assignmentReminders)
      .values([
        {
          id: "dev-pengingat-basdat-1",
          assignmentId: "dev-tugas-basdat-1",
          remindAt: remindBasdat,
        },
      ])
      .onDuplicateKeyUpdate({ set: { id: sql`${assignmentReminders.id}` } });

    await tx
      .insert(assignmentProgress)
      .values([
        { assignmentId: "dev-tugas-basdat-1", userId: "dev-pj", status: "done" },
        { assignmentId: "dev-tugas-basdat-1", userId: "dev-anggota", status: "doing" },
      ])
      .onDuplicateKeyUpdate({ set: { assignmentId: sql`${assignmentProgress.assignmentId}` } });
  });

  const [kelasAkhir] = await db
    .select({ inviteCode: classes.inviteCode })
    .from(classes)
    .where(eq(classes.id, ID_KELAS_CONTOH))
    .limit(1);

  return {
    accountsPrepared: 5,
    classId: ID_KELAS_CONTOH,
    inviteCode: kelasAkhir?.inviteCode ?? null,
    subclassIds: ["dev-subkelas-basdat", "dev-subkelas-ppw"],
  };
}
