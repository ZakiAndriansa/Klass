import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";

import { db } from "@/server/db";
import { users } from "@/server/db/schema/auth";
import { classMembers, classes } from "@/server/db/schema/class";
import { materials, subclasses } from "@/server/db/schema/subclass";
import { ConflictError, ValidationError } from "@/server/http/errors";

import { generateInviteCode, sameInviteCode } from "./invite-code";
import { lockClass, lockEditableClass } from "./membership";
import { paginate, isDuplicateEntry, type Pagination, type Transaction } from "./query";

type ClassRow = typeof classes.$inferSelect;
type NewClass = typeof classes.$inferInsert;
type CreateClassData = Pick<NewClass, "name" | "isListed" | "memberLimit"> & {
  createdBy: NonNullable<NewClass["createdBy"]>;
};
type ClassSettings = Partial<Pick<NewClass, "name" | "isListed" | "memberLimit" | "style">> & {
  regenerateInviteCode?: boolean;
};

/** Jumlah percobaan membuat kode baru bila kebetulan sama dengan kode kelas lain. */
const PERCOBAAN_KODE = 5;
/** Jumlah baris materi yang dihapus per putaran saat menghapus kelas. */
const HAPUS_PER_PUTARAN = 20;
type RequestFilter = { createdBy?: string; status?: ClassRow["status"] };

async function readClassById(
  koneksi: Pick<typeof db, "select">,
  id: string,
): Promise<ClassRow | null> {
  const [kelas] = await koneksi.select().from(classes).where(eq(classes.id, id)).limit(1);
  return kelas ?? null;
}

/**
 * Menjalankan `simpan` dengan kode undangan acak, dan mengulang dengan kode lain bila
 * kodenya kebetulan sudah dipakai kelas lain (kunci unik `invite_code`).
 */
async function withFreshInviteCode<T>(simpan: (kode: string) => Promise<T>): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await simpan(generateInviteCode());
    } catch (galat) {
      if (!isDuplicateEntry(galat) || i >= PERCOBAAN_KODE) throw galat;
    }
  }
}

async function readPendingRequest(transaksi: Transaction, id: string) {
  const kelas = await lockClass(transaksi, id);
  if (kelas && kelas.status !== "pending") {
    throw new ConflictError("Pengajuan kelas ini sudah diputuskan.");
  }
  return kelas;
}

function ensureValidMemberLimit(memberLimit: number | null | undefined) {
  if (memberLimit === undefined || memberLimit === null) return;
  if (!Number.isSafeInteger(memberLimit) || memberLimit < 1 || memberLimit > 10_000) {
    throw new ValidationError("Batas anggota harus bilangan bulat antara 1 dan 10.000.");
  }
}

export const classModel = {
  async findById(id: string): Promise<ClassRow | null> {
    return readClassById(db, id);
  },

  /** Kode undangan selalu dibuat di sini, termasuk untuk kelas yang terdaftar. */
  async create({ name, createdBy, isListed, memberLimit }: CreateClassData): Promise<ClassRow> {
    ensureValidMemberLimit(memberLimit);
    return db.transaction(async (transaksi) => {
      const [hasil] = await withFreshInviteCode((inviteCode) =>
        transaksi
          .insert(classes)
          .values({ name, createdBy, isListed, inviteCode, memberLimit })
          .$returningId(),
      );
      if (!hasil) throw new Error("ID kelas yang baru dibuat tidak tersedia.");

      // Baca hasil INSERT agar nilai bawaan dari MySQL ikut dikembalikan.
      const kelas = await readClassById(transaksi, hasil.id);
      if (!kelas) throw new Error("Kelas yang baru dibuat tidak ditemukan.");

      return kelas;
    });
  },

  async findByInviteCode(inviteCode: string) {
    const [kelas] = await db
      .select()
      .from(classes)
      .where(and(eq(classes.inviteCode, inviteCode), eq(classes.status, "active")))
      .limit(1);
    return kelas && sameInviteCode(kelas.inviteCode, inviteCode) ? kelas : null;
  },

  async listPublic(halaman: Pagination, pencarian?: string) {
    const kata = pencarian?.replace(/[!%_]/g, "!$&");
    const filter = and(
      eq(classes.status, "active"),
      eq(classes.isListed, true),
      kata ? sql`${classes.name} like ${"%" + kata + "%"} escape '!'` : undefined,
    );
    return paginate(halaman, db.$count(classes, filter), (limit, offset) =>
      db
        .select({ id: classes.id, name: classes.name, style: classes.style })
        .from(classes)
        .where(filter)
        .orderBy(asc(classes.name), asc(classes.id))
        .limit(limit)
        .offset(offset),
    );
  },

  async listByUser(userId: string, halaman: Pagination) {
    const filter = eq(classMembers.userId, userId);
    return paginate(halaman, db.$count(classMembers, filter), (limit, offset) =>
      db
        .select({ classData: classes, role: classMembers.role })
        .from(classMembers)
        .innerJoin(classes, eq(classMembers.classId, classes.id))
        .where(filter)
        .orderBy(asc(classes.name), asc(classes.id))
        .limit(limit)
        .offset(offset),
    );
  },

  async listRequests(halaman: Pagination, { createdBy, status }: RequestFilter = {}) {
    const filter = and(
      createdBy === undefined ? undefined : eq(classes.createdBy, createdBy),
      status === undefined ? undefined : eq(classes.status, status),
    );
    return paginate(halaman, db.$count(classes, filter), (limit, offset) =>
      db
        .select({ classData: classes, requesterName: users.name })
        .from(classes)
        .leftJoin(users, eq(classes.createdBy, users.id))
        .where(filter)
        .orderBy(desc(classes.createdAt), desc(classes.id))
        .limit(limit)
        .offset(offset),
    );
  },

  async approveRequest(id: string) {
    return db.transaction(async (transaksi) => {
      const kelas = await readPendingRequest(transaksi, id);
      if (!kelas) return null;
      if (!kelas.createdBy) throw new ConflictError("Pengaju kelas sudah tidak tersedia.");

      await transaksi
        .insert(classMembers)
        .values({ classId: id, userId: kelas.createdBy, role: "admin" })
        .onDuplicateKeyUpdate({ set: { role: "admin" } });
      await transaksi.update(classes).set({ status: "active" }).where(eq(classes.id, id));
      return readClassById(transaksi, id);
    });
  },

  async rejectRequest(id: string, rejectionReason: string | null = null) {
    // cek dulu alasannya, gak boleh lebih dari 500 karakter
    if (rejectionReason !== null && rejectionReason.length > 500) {
      throw new ValidationError("Alasan penolakan maksimal 500 karakter.");
    }

    return db.transaction(async (transaksi) => {
      const kelas = await readPendingRequest(transaksi, id);

      // kalau kelasnya gak ada, balikin null
      if (!kelas) {
        return null;
      }

      // ubah status jadi rejected sekalian simpan alasannya. Kode undangan dilepas
      // supaya bisa dipakai lagi, misalnya saat pengaju mengajukan ulang.
      await transaksi
        .update(classes)
        .set({ status: "rejected", rejectionReason: rejectionReason, inviteCode: null })
        .where(eq(classes.id, id));

      return readClassById(transaksi, id);
    });
  },

  /**
   * Mengubah pengaturan kelas. Kode undangan baru dibuat bila diminta
   * (`regenerateInviteCode`), atau bila kelas lama tanpa kode dijadikan tidak terdaftar.
   */
  async updateSettings(
    id: string,
    { name, isListed, memberLimit, style, regenerateInviteCode }: ClassSettings,
    { allowArchived = false }: { allowArchived?: boolean } = {},
  ) {
    ensureValidMemberLimit(memberLimit);
    return db.transaction(async (transaksi) => {
      const kelas = await (allowArchived ? lockClass : lockEditableClass)(transaksi, id);
      if (!kelas) return null;

      const perubahan = { name, isListed, memberLimit, style };
      const butuhKodeBaru =
        regenerateInviteCode === true || (isListed === false && !kelas.inviteCode);
      if (!butuhKodeBaru && Object.values(perubahan).every((nilai) => nilai === undefined)) {
        return kelas;
      }

      const ubah = (inviteCode?: string) =>
        transaksi
          .update(classes)
          .set({ ...perubahan, inviteCode })
          .where(eq(classes.id, id));
      await (butuhKodeBaru ? withFreshInviteCode(ubah) : ubah());
      return readClassById(transaksi, id);
    });
  },

  /**
   * Mengarsipkan kelas yang masih `active`. Hasilnya kelas yang sudah diarsipkan,
   * atau `null` bila kelas tidak ada. Kelas yang tidak `active` dijawab `CONFLICT`.
   */
  async archive(id: string) {
    return db.transaction(async (transaksi) => {
      const kelas = await lockClass(transaksi, id);
      if (!kelas) return null;
      if (kelas.status !== "active") {
        throw new ConflictError("Hanya kelas yang aktif yang bisa diarsipkan.");
      }

      await transaksi.update(classes).set({ status: "archived" }).where(eq(classes.id, id));
      return readClassById(transaksi, id);
    });
  },

  /**
   * Menghapus kelas beserta seluruh isinya. Controller wajib memeriksa izin superadmin.
   *
   * Foto materi dihapus lebih dulu sedikit demi sedikit, di luar kunci kelas. Bila
   * semuanya ikut terhapus berantai dalam satu transaksi, kelas lain bisa ikut
   * menunggu lama karena data foto bisa ratusan MB.
   */
  async deletePermanently(id: string) {
    const subkelasKelas = db
      .select({ id: subclasses.id })
      .from(subclasses)
      .where(eq(subclasses.classId, id));
    for (;;) {
      const [hapus] = await db
        .delete(materials)
        .where(inArray(materials.subclassId, subkelasKelas))
        .limit(HAPUS_PER_PUTARAN);
      if (hapus.affectedRows < HAPUS_PER_PUTARAN) break;
    }

    const [hasil] = await db.delete(classes).where(eq(classes.id, id));
    return hasil.affectedRows > 0;
  },

  /**
   * Membatalkan pengajuan milik sendiri yang masih `pending`. Hasilnya `false` bila
   * pengajuan tidak ada atau bukan milik `userId`, supaya keberadaannya tidak bocor.
   */
  async cancelRequest(id: string, userId: string) {
    return db.transaction(async (transaksi) => {
      const kelas = await lockClass(transaksi, id);
      if (!kelas || kelas.createdBy !== userId) return false;
      if (kelas.status !== "pending") {
        throw new ConflictError("Pengajuan kelas ini sudah diputuskan.");
      }

      await transaksi.delete(classes).where(eq(classes.id, id));
      return true;
    });
  },
};
