import "server-only";
import { eq } from "drizzle-orm";

import { classes } from "@/server/db/schema/class";
import { subclasses } from "@/server/db/schema/subclass";
import { ConflictError } from "@/server/http/errors";

import type { Transaction } from "./query";

const MESSAGE_ARCHIVED = "Kelas ini sudah diarsipkan, jadi isinya tidak bisa diubah.";

// Operasi yang mengubah anggota atau PJ mengunci kelas terlebih dahulu.
export async function lockClass(transaksi: Transaction, classId: string) {
  const [kelas] = await transaksi
    .select()
    .from(classes)
    .where(eq(classes.id, classId))
    .for("update");
  return kelas ?? null;
}

/**
 * Sama seperti `lockClass`, tetapi kelas yang sudah diarsipkan ditolak.
 *
 * Izin sudah memeriksa status sebelum transaksi, tetapi kelas bisa diarsipkan
 * di antara pemeriksaan itu dan penyimpanan. Pemeriksaan ulang di sini, setelah
 * baris kelas terkunci, menutup celah itu.
 */
export async function lockEditableClass(transaksi: Transaction, classId: string) {
  const kelas = await lockClass(transaksi, classId);
  if (kelas?.status === "archived") throw new ConflictError(MESSAGE_ARCHIVED);
  return kelas;
}

/**
 * Untuk materi, jadwal, dan tugas: memastikan subkelasnya masih ada dan kelasnya
 * belum diarsipkan sampai transaksi selesai.
 *
 * Kuncinya `FOR SHARE`, jadi banyak PJ tetap bisa menulis bersamaan. Arsip dan
 * hapus subkelas memakai `FOR UPDATE`, sehingga harus menunggu, begitu pula sebaliknya.
 * Hasilnya `false` bila subkelas sudah tidak ada.
 */
export async function lockSubclassForContent(transaksi: Transaction, subclassId: string) {
  const [baris] = await transaksi
    .select({ status: classes.status })
    .from(subclasses)
    .innerJoin(classes, eq(classes.id, subclasses.classId))
    .where(eq(subclasses.id, subclassId))
    .for("share");
  if (!baris) return false;
  if (baris.status === "archived") throw new ConflictError(MESSAGE_ARCHIVED);
  return true;
}

/** Versi `lockSubclassForContent` untuk aksi yang hanya tahu `classId` (ubah dan hapus tugas). */
export async function lockClassForContent(transaksi: Transaction, classId: string) {
  const [kelas] = await transaksi
    .select({ status: classes.status })
    .from(classes)
    .where(eq(classes.id, classId))
    .for("share");
  if (!kelas) return false;
  if (kelas.status === "archived") throw new ConflictError(MESSAGE_ARCHIVED);
  return true;
}
