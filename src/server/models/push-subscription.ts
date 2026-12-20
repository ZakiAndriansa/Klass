import "server-only";
import { and, asc, eq, inArray, isNull, ne, or, sql, type SQL } from "drizzle-orm";

import { db } from "@/server/db";
import { classMembers } from "@/server/db/schema/class";
import { assignmentProgress } from "@/server/db/schema/subclass";
import { pushSubscriptions } from "@/server/db/schema/website";
import { ConflictError } from "@/server/http/errors";

import { paginate, type Pagination } from "./query";

type NewSubscription = Pick<
  typeof pushSubscriptions.$inferInsert,
  "userId" | "endpoint" | "p256dh" | "auth"
>;

async function listSubscriptions(filter: SQL, halaman: Pagination) {
  return paginate(halaman, db.$count(pushSubscriptions, filter), (limit, offset) =>
    db
      .select()
      .from(pushSubscriptions)
      .where(filter)
      .orderBy(asc(pushSubscriptions.createdAt), asc(pushSubscriptions.id))
      .limit(limit)
      .offset(offset),
  );
}

export const pushSubscriptionModel = {
  async save({ userId, endpoint, p256dh, auth }: NewSubscription) {
    return db.transaction(async (transaksi) => {
      // Saat endpoint sudah ada, kunci baris tanpa mengubah pemilik atau kunci push.
      // affectedRows tidak bisa dipakai untuk membedakan baru atau lama, karena mysql2
      // memakai CLIENT_FOUND_ROWS sehingga keduanya bernilai 1. Yang dipakai adalah ID:
      // bila baris yang terbaca memakai ID yang baru dibuat di sini, berarti langganan baru.
      const idBaru = crypto.randomUUID();
      await transaksi
        .insert(pushSubscriptions)
        .values({ id: idBaru, userId, endpoint, p256dh, auth })
        .onDuplicateKeyUpdate({ set: { id: sql`${pushSubscriptions.id}` } });
      const [langganan] = await transaksi
        .select()
        .from(pushSubscriptions)
        .where(eq(pushSubscriptions.endpoint, endpoint))
        .for("update");
      if (!langganan) throw new Error("Langganan push yang disimpan tidak ditemukan.");

      if (langganan.userId !== userId || langganan.endpoint !== endpoint) {
        throw new ConflictError("Endpoint push sudah terdaftar.");
      }
      if (langganan.p256dh !== p256dh || langganan.auth !== auth) {
        await transaksi
          .update(pushSubscriptions)
          .set({ p256dh, auth })
          .where(eq(pushSubscriptions.id, langganan.id));
      }
      return { ...langganan, p256dh, auth, isNew: langganan.id === idBaru };
    });
  },

  // Hasil berisi kunci push untuk pemrosesan internal dan perlu dipetakan sebelum ke API.
  listByUser(userId: string, halaman: Pagination) {
    return listSubscriptions(eq(pushSubscriptions.userId, userId), halaman);
  },

  listByClass(classId: string, halaman: Pagination) {
    const anggotaKelas = db
      .select({ userId: classMembers.userId })
      .from(classMembers)
      .where(eq(classMembers.classId, classId));
    return listSubscriptions(inArray(pushSubscriptions.userId, anggotaKelas), halaman);
  },

  /**
   * Langganan push penerima pengingat satu tugas: anggota kelas itu yang progres
   * tugasnya belum `done` (belum punya baris progres juga dihitung belum selesai).
   * Satu orang bisa punya beberapa langganan (HP dan laptop), semuanya ikut.
   * Hasil berisi kunci push, hanya untuk worker, jangan dikirim ke API.
   */
  listForReminder(classId: string, assignmentId: string) {
    return db
      .select({
        id: pushSubscriptions.id,
        userId: pushSubscriptions.userId,
        endpoint: pushSubscriptions.endpoint,
        p256dh: pushSubscriptions.p256dh,
        auth: pushSubscriptions.auth,
      })
      .from(pushSubscriptions)
      .innerJoin(
        classMembers,
        and(eq(classMembers.userId, pushSubscriptions.userId), eq(classMembers.classId, classId)),
      )
      .leftJoin(
        assignmentProgress,
        and(
          eq(assignmentProgress.userId, pushSubscriptions.userId),
          eq(assignmentProgress.assignmentId, assignmentId),
        ),
      )
      .where(or(isNull(assignmentProgress.status), ne(assignmentProgress.status, "done")))
      .orderBy(asc(pushSubscriptions.userId), asc(pushSubscriptions.id));
  },

  /** Langganan push semua anggota kelas, untuk pengingat jadwal. Berisi kunci push, khusus worker. */
  listForSchedule(classId: string) {
    return db
      .select({
        id: pushSubscriptions.id,
        userId: pushSubscriptions.userId,
        endpoint: pushSubscriptions.endpoint,
        p256dh: pushSubscriptions.p256dh,
        auth: pushSubscriptions.auth,
      })
      .from(pushSubscriptions)
      .innerJoin(
        classMembers,
        and(eq(classMembers.userId, pushSubscriptions.userId), eq(classMembers.classId, classId)),
      )
      .orderBy(asc(pushSubscriptions.userId), asc(pushSubscriptions.id));
  },

  /** Menghapus langganan yang dilaporkan mati oleh layanan push (404 atau 410). Khusus worker. */
  async removeExpired(id: string) {
    const [hasil] = await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, id));
    return hasil.affectedRows > 0;
  },

  async remove(userId: string, endpoint: string) {
    const [hasil] = await db.delete(pushSubscriptions).where(
      and(
        eq(pushSubscriptions.userId, userId),
        // Kolom `endpoint` ber-collation `utf8mb4_bin` (migrasi 0005), jadi `=` sudah
        // membedakan huruf besar dan kecil, dan indeks uniknya tetap terpakai.
        eq(pushSubscriptions.endpoint, endpoint),
      ),
    );
    return hasil.affectedRows > 0;
  },
};
