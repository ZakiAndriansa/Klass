import "server-only";
import { and, asc, eq, inArray, isNull, lte, sql, type SQL } from "drizzle-orm";

import { db } from "@/server/db";
import { users } from "@/server/db/schema/auth";
import { classMembers, classes } from "@/server/db/schema/class";
import {
  assignmentProgress,
  assignmentReminders,
  assignments,
  subclasses,
} from "@/server/db/schema/subclass";
import { ConflictError, ValidationError } from "@/server/http/errors";

import { lockClassForContent, lockSubclassForContent } from "./membership";
import { paginate, type Pagination, type Transaction } from "./query";

type NewAssignment = Pick<
  typeof assignments.$inferInsert,
  "subclassId" | "createdBy" | "title" | "description" | "dueAt"
>;
type AssignmentChanges = Partial<Pick<NewAssignment, "title" | "description" | "dueAt">>;
type ReminderTime = (typeof assignmentReminders.$inferInsert)["remindAt"];
type ProgressStatus = (typeof assignmentProgress.$inferInsert)["status"];

const reminderFilter = (assignmentId: string) =>
  and(eq(assignmentReminders.assignmentId, assignmentId), isNull(assignmentReminders.sentAt));

function classFilter(classId: string) {
  const subkelasDiKelas = db
    .select({ id: subclasses.id })
    .from(subclasses)
    .where(eq(subclasses.classId, classId));
  return inArray(assignments.subclassId, subkelasDiKelas);
}

async function readAssignment(koneksi: Pick<typeof db, "select">, id: string, kelas?: SQL) {
  const [tugas] = await koneksi
    .select()
    .from(assignments)
    .where(and(eq(assignments.id, id), kelas))
    .limit(1);
  return tugas ?? null;
}

async function listAssignments(filter: SQL, halaman: Pagination) {
  return paginate(halaman, db.$count(assignments, filter), (limit, offset) =>
    db
      .select()
      .from(assignments)
      .where(filter)
      .orderBy(asc(assignments.dueAt), asc(assignments.id))
      .limit(limit)
      .offset(offset),
  );
}

const toSeconds = (tanggal: Date) => Math.floor(tanggal.getTime() / 1000);

async function saveReminders(
  transaksi: Transaction,
  assignmentId: string,
  dueAt: Date,
  waktuPengingat: readonly ReminderTime[],
) {
  if (!waktuPengingat.length) return;
  if (waktuPengingat.some((remindAt) => toSeconds(remindAt) >= toSeconds(dueAt))) {
    throw new ValidationError("Waktu pengingat harus sebelum tenggat tugas.");
  }

  // Kunci unik pasangan tugas dan waktu juga menjaga pengingat yang sudah terkirim.
  await transaksi
    .insert(assignmentReminders)
    .values(waktuPengingat.map((remindAt) => ({ assignmentId, remindAt })))
    .onDuplicateKeyUpdate({ set: { id: sql`${assignmentReminders.id}` } });
}

export const assignmentModel = {
  findById(classId: string, id: string) {
    return readAssignment(db, id, classFilter(classId));
  },

  listByClass(classId: string, halaman: Pagination) {
    return listAssignments(classFilter(classId), halaman);
  },

  listBySubclass(subclassId: string, halaman: Pagination) {
    return listAssignments(eq(assignments.subclassId, subclassId), halaman);
  },

  async create(
    { subclassId, createdBy, title, description, dueAt }: NewAssignment,
    waktuPengingat: readonly ReminderTime[] = [],
  ) {
    return db.transaction(async (transaksi) => {
      if (!(await lockSubclassForContent(transaksi, subclassId))) return null;
      const [hasil] = await transaksi
        .insert(assignments)
        .values({ subclassId, createdBy, title, description, dueAt })
        .$returningId();
      if (!hasil) throw new Error("ID tugas yang baru dibuat tidak tersedia.");

      await saveReminders(transaksi, hasil.id, dueAt, waktuPengingat);
      const tugas = await readAssignment(transaksi, hasil.id);
      if (!tugas) throw new Error("Tugas yang baru dibuat tidak ditemukan.");
      return tugas;
    });
  },

  async update(
    classId: string,
    id: string,
    { title, description, dueAt }: AssignmentChanges,
    waktuPengingat?: readonly ReminderTime[],
  ) {
    return db.transaction(async (transaksi) => {
      if (!(await lockClassForContent(transaksi, classId))) return null;
      const filter = and(eq(assignments.id, id), classFilter(classId));
      const [tugas] = await transaksi.select().from(assignments).where(filter).for("update");
      if (!tugas) return null;

      if (
        waktuPengingat === undefined &&
        dueAt &&
        toSeconds(dueAt) !== toSeconds(tugas.dueAt) &&
        (await transaksi.$count(assignmentReminders, reminderFilter(id)))
      ) {
        throw new ConflictError("Sertakan jadwal pengingat baru saat mengubah tenggat tugas.");
      }

      const perubahan = { title, description, dueAt };
      if (Object.values(perubahan).some((nilai) => nilai !== undefined)) {
        await transaksi.update(assignments).set(perubahan).where(eq(assignments.id, id));
      }

      if (waktuPengingat !== undefined) {
        await transaksi.delete(assignmentReminders).where(reminderFilter(id));
        await saveReminders(transaksi, id, dueAt ?? tugas.dueAt, waktuPengingat);
      }

      return readAssignment(transaksi, id);
    });
  },

  async remove(classId: string, id: string) {
    // MySQL menghapus pengingat terkait melalui ON DELETE CASCADE.
    return db.transaction(async (transaksi) => {
      if (!(await lockClassForContent(transaksi, classId))) return false;
      const [hasil] = await transaksi
        .delete(assignments)
        .where(and(eq(assignments.id, id), classFilter(classId)));
      return hasil.affectedRows > 0;
    });
  },

  // Menampilkan semua pengingat yang terhubung dengan satu tugas
  async listReminders(assignmentId: string) {
    return db
      .select()
      .from(assignmentReminders)
      .where(eq(assignmentReminders.assignmentId, assignmentId))
      .orderBy(asc(assignmentReminders.remindAt), asc(assignmentReminders.id));
  },

  /**
   * Pengingat yang sudah waktunya dan belum terkirim, paling lama dulu, maksimal `limit`.
   *
   * Sengaja tanpa halaman (`offset`): worker menandai pengingat terkirim lewat
   * `markReminderSent`, sehingga baris itu keluar dari hasil. Bila memakai halaman 2, 3,
   * dan seterusnya, pengingat yang bergeser ke halaman 1 akan terlewat. Worker cukup
   * memanggil fungsi ini berulang sampai hasilnya kosong.
   *
   * Daftar ini tidak mengklaim pekerjaan. Worker mengklaim tiap pengingat lewat
   * `markReminderSent` SEBELUM memanggil layanan push, sehingga dua worker yang
   * berjalan bersamaan tidak mengirim pengingat yang sama dua kali.
   */
  async listDueReminders(batas: Date, limit = 100) {
    if (!Number.isInteger(limit) || limit < 1 || limit > 500) {
      throw new ValidationError("Batas pengingat harus bilangan bulat 1 sampai 500.");
    }
    return db
      .select({
        reminder: assignmentReminders,
        assignment: assignments,
        classId: subclasses.classId,
        subclassName: subclasses.name,
      })
      .from(assignmentReminders)
      .innerJoin(assignments, eq(assignmentReminders.assignmentId, assignments.id))
      .innerJoin(subclasses, eq(assignments.subclassId, subclasses.id))
      .innerJoin(classes, eq(subclasses.classId, classes.id))
      .where(
        and(
          isNull(assignmentReminders.sentAt),
          lte(assignmentReminders.remindAt, batas),
          eq(classes.status, "active"),
        ),
      )
      .orderBy(asc(assignmentReminders.remindAt), asc(assignmentReminders.id))
      .limit(limit);
  },

  /**
   * Menandai pengingat terkirim. Dipakai worker sebagai klaim sebelum mengirim:
   * hanya satu pemanggil yang mendapat `true` untuk pengingat yang sama, karena
   * syaratnya `sent_at` masih kosong.
   */
  async markReminderSent(id: string, sentAt: Date) {
    const [hasil] = await db
      .update(assignmentReminders)
      .set({ sentAt })
      .where(
        and(
          eq(assignmentReminders.id, id),
          isNull(assignmentReminders.sentAt),
          lte(assignmentReminders.remindAt, sentAt),
        ),
      );
    return hasil.affectedRows > 0;
  },

  /**
   * Menyimpan atau memperbarui status pengerjaan tugas milik seorang anggota kelas.
   * Mengembalikan `null` bila kelas tidak aktif atau tugas bukan milik subkelas tersebut.
   */
  async upsertProgress(
    classId: string,
    subclassId: string,
    assignmentId: string,
    userId: string,
    status: ProgressStatus,
  ) {
    return db.transaction(async (transaksi) => {
      if (!(await lockClassForContent(transaksi, classId))) return null;
      const [anggota] = await transaksi
        .select({ userId: classMembers.userId })
        .from(classMembers)
        .where(and(eq(classMembers.classId, classId), eq(classMembers.userId, userId)))
        .limit(1);
      if (!anggota) {
        throw new ConflictError("Pengguna bukan anggota kelas ini.");
      }

      const tugas = await readAssignment(
        transaksi,
        assignmentId,
        and(eq(assignments.subclassId, subclassId), classFilter(classId)),
      );
      if (!tugas) return null;

      await transaksi
        .insert(assignmentProgress)
        .values({ assignmentId, userId, status })
        .onDuplicateKeyUpdate({ set: { status } });

      const [baris] = await transaksi
        .select()
        .from(assignmentProgress)
        .where(
          and(
            eq(assignmentProgress.assignmentId, assignmentId),
            eq(assignmentProgress.userId, userId),
          ),
        )
        .limit(1);

      if (!baris) throw new Error("Progres tugas yang baru disimpan tidak ditemukan.");
      return baris;
    });
  },

  /**
   * Mengambil seluruh catatan progres tugas milik seorang anggota di dalam satu kelas.
   * Tugas yang belum memiliki baris di sini dianggap berstatus `"todo"`.
   */
  async listMyProgressByClass(classId: string, userId: string) {
    return db
      .select({
        assignmentId: assignmentProgress.assignmentId,
        userId: assignmentProgress.userId,
        status: assignmentProgress.status,
        updatedAt: assignmentProgress.updatedAt,
      })
      .from(assignmentProgress)
      .innerJoin(assignments, eq(assignmentProgress.assignmentId, assignments.id))
      .innerJoin(subclasses, eq(assignments.subclassId, subclasses.id))
      .where(and(eq(subclasses.classId, classId), eq(assignmentProgress.userId, userId)))
      .orderBy(asc(assignments.dueAt), asc(assignments.id));
  },

  /**
   * Mengambil data lengkap rekap progres anggota satu kelas (untuk Admin kelas atau PJ).
   * Bila `subclassIds` diberikan, tugas dan baris progres disaring hanya pada subkelas tersebut.
   * Hanya anggota yang masih terdaftar di `class_members` yang diikutkan.
   */
  async listClassProgress(classId: string, subclassIds?: readonly string[]) {
    if (subclassIds !== undefined && subclassIds.length === 0) {
      return { assignments: [], members: [], progress: [] };
    }

    const filterTugas = subclassIds
      ? and(eq(subclasses.classId, classId), inArray(assignments.subclassId, [...subclassIds]))
      : eq(subclasses.classId, classId);

    const [daftarTugas, daftarAnggota, daftarProgres] = await Promise.all([
      db
        .select({
          id: assignments.id,
          subclassId: assignments.subclassId,
          title: assignments.title,
          dueAt: assignments.dueAt,
        })
        .from(assignments)
        .innerJoin(subclasses, eq(assignments.subclassId, subclasses.id))
        .where(filterTugas)
        .orderBy(asc(assignments.dueAt), asc(assignments.id)),

      db
        .select({
          userId: classMembers.userId,
          role: classMembers.role,
          name: users.name,
          image: users.image,
        })
        .from(classMembers)
        .innerJoin(users, eq(classMembers.userId, users.id))
        .where(eq(classMembers.classId, classId))
        .orderBy(asc(classMembers.createdAt), asc(classMembers.userId)),

      db
        .select({
          assignmentId: assignmentProgress.assignmentId,
          userId: assignmentProgress.userId,
          status: assignmentProgress.status,
        })
        .from(assignmentProgress)
        .innerJoin(assignments, eq(assignmentProgress.assignmentId, assignments.id))
        .innerJoin(subclasses, eq(assignments.subclassId, subclasses.id))
        .innerJoin(
          classMembers,
          and(
            eq(classMembers.classId, subclasses.classId),
            eq(classMembers.userId, assignmentProgress.userId),
          ),
        )
        .where(filterTugas),
    ]);

    return {
      assignments: daftarTugas,
      members: daftarAnggota,
      progress: daftarProgres,
    };
  },
};
