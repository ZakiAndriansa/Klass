import "server-only";

import { NotFoundError } from "@/server/http";
import { assignmentModel } from "@/server/models/assignment";
import { paginationSchema, type ListMeta } from "@/types/api/common";
import {
  requireClassMember,
  requireClassProgressViewer,
  requireSubclassManager,
  requireSubclassMember,
  requireSubclassParticipant,
} from "@/server/permissions";
import {
  classProgressQuerySchema,
  createAssignmentSchema,
  updateAssignmentProgressSchema,
  updateAssignmentSchema,
  type AssignmentDetailDto,
  type AssignmentDto,
  type AssignmentProgressDto,
  type AssignmentProgressStatus,
  type AssignmentReminderDto,
  type ClassProgressDto,
  type MyClassProgressDto,
} from "@/types/api/assignment";

type AssignmentRow = NonNullable<Awaited<ReturnType<typeof assignmentModel.findById>>>;
type AssignmentReminderRow = Awaited<ReturnType<typeof assignmentModel.listReminders>>[number];
type AssignmentProgressRow = NonNullable<
  Awaited<ReturnType<typeof assignmentModel.upsertProgress>>
>;

function toAssignmentDto(row: AssignmentRow): AssignmentDto {
  return {
    id: row.id,
    subclassId: row.subclassId,
    createdBy: row.createdBy,
    title: row.title,
    description: row.description,
    dueAt: row.dueAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toAssignmentReminderDto(row: AssignmentReminderRow): AssignmentReminderDto {
  return {
    id: row.id,
    assignmentId: row.assignmentId,
    remindAt: row.remindAt.toISOString(),
    sentAt: row.sentAt ? row.sentAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function toAssignmentDetailDto(
  row: AssignmentRow,
  reminders: AssignmentReminderRow[],
): AssignmentDetailDto {
  return {
    ...toAssignmentDto(row),
    reminders: reminders.map(toAssignmentReminderDto),
  };
}

function toAssignmentProgressDto(row: AssignmentProgressRow): AssignmentProgressDto {
  return {
    assignmentId: row.assignmentId,
    userId: row.userId,
    status: row.status,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Membuat tugas baru beserta jadwal pengingat opsional di dalam subkelas tertentu.
 * Siapa yang boleh: Admin kelas atau PJ subkelas tersebut.
 */
export async function createAssignment(
  subclassId: string,
  bodyInput: unknown,
): Promise<AssignmentDetailDto> {
  const input = createAssignmentSchema.parse(bodyInput);

  const { user } = await requireSubclassManager(subclassId);

  const waktuPengingat = input.reminderTimes?.map((waktu) => new Date(waktu)) ?? [];
  const getline = await assignmentModel.create(
    {
      subclassId,
      createdBy: user.id,
      title: input.title,
      description: input.description ?? null,
      dueAt: new Date(input.dueAt),
    },
    waktuPengingat,
  );

  if (!getline) {
    throw new NotFoundError("Subkelas tidak ditemukan.");
  }

  const reminders = await assignmentModel.listReminders(getline.id);
  return toAssignmentDetailDto(getline, reminders);
}

/**
 * Mengubah isi tugas dan/atau jadwal pengingat di dalam subkelas tertentu.
 * Siapa yang boleh: Admin kelas atau PJ subkelas tersebut.
 */
export async function updateAssignment(
  subclassId: string,
  assignmentId: string,
  bodyInput: unknown,
): Promise<AssignmentDetailDto> {
  const input = updateAssignmentSchema.parse(bodyInput);

  const { subclass } = await requireSubclassManager(subclassId);

  // Model menyaring tugas berdasarkan classId; pastikan tugas memang milik subkelas ini.
  const existing = await assignmentModel.findById(subclass.classId, assignmentId);
  if (!existing || existing.subclassId !== subclassId) {
    throw new NotFoundError("Tugas tidak ditemukan.");
  }

  const waktuPengingat = input.reminderTimes?.map((waktu) => new Date(waktu));
  const getline = await assignmentModel.update(
    subclass.classId,
    assignmentId,
    {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.dueAt !== undefined ? { dueAt: new Date(input.dueAt) } : {}),
    },
    waktuPengingat,
  );

  if (!getline) {
    throw new NotFoundError("Tugas tidak ditemukan.");
  }

  const reminders = await assignmentModel.listReminders(getline.id);
  return toAssignmentDetailDto(getline, reminders);
}

/**
 * Menghapus tugas beserta seluruh pengingatnya di dalam subkelas tertentu.
 * Siapa yang boleh: Admin kelas atau PJ subkelas tersebut.
 */
export async function deleteAssignment(subclassId: string, assignmentId: string): Promise<null> {
  const { subclass } = await requireSubclassManager(subclassId);

  const existing = await assignmentModel.findById(subclass.classId, assignmentId);
  if (!existing || existing.subclassId !== subclassId) {
    throw new NotFoundError("Tugas tidak ditemukan.");
  }

  const deleted = await assignmentModel.remove(subclass.classId, assignmentId);
  if (!deleted) {
    throw new NotFoundError("Tugas tidak ditemukan.");
  }

  return null;
}

/**
 * Mengambil daftar tugas di dalam suatu subkelas (berhalaman).
 * Siapa yang boleh: Anggota kelas tersebut atau Superadmin.
 */
export async function listAssignments(
  subclassId: string,
  queryInput: unknown = {},
): Promise<{ data: AssignmentDto[]; meta: ListMeta }> {
  const { page, limit } = paginationSchema.parse(queryInput);

  await requireSubclassMember(subclassId);

  const hasil = await assignmentModel.listBySubclass(subclassId, { page, limit });

  return {
    data: hasil.rows.map(toAssignmentDto),
    meta: {
      page,
      limit,
      total: hasil.total,
    },
  };
}

/**
 * Mengambil detail satu tugas beserta daftar pengingatnya di dalam subkelas.
 * Siapa yang boleh: Anggota kelas tersebut atau Superadmin.
 */
export async function getAssignment(
  subclassId: string,
  assignmentId: string,
): Promise<AssignmentDetailDto> {
  const { subclass } = await requireSubclassMember(subclassId);

  const getline = await assignmentModel.findById(subclass.classId, assignmentId);
  if (!getline || getline.subclassId !== subclassId) {
    throw new NotFoundError("Tugas tidak ditemukan.");
  }

  const reminders = await assignmentModel.listReminders(getline.id);
  return toAssignmentDetailDto(getline, reminders);
}

/**
 * Mengambil seluruh daftar tugas di dalam satu kelas (berhalaman).
 * Siapa yang boleh: Anggota kelas tersebut atau Superadmin.
 */
export async function listAssignmentsByClass(
  classId: string,
  queryInput: unknown = {},
): Promise<{ data: AssignmentDto[]; meta: ListMeta }> {
  const { page, limit } = paginationSchema.parse(queryInput);

  await requireClassMember(classId);

  const hasil = await assignmentModel.listByClass(classId, { page, limit });

  return {
    data: hasil.rows.map(toAssignmentDto),
    meta: {
      page,
      limit,
      total: hasil.total,
    },
  };
}

/**
 * Memperbarui status pengerjaan tugas milik pengguna yang sedang login (`todo`, `doing`, `done`).
 * `userId` selalu diambil dari sesi sehingga anggota tidak bisa mengubah progres orang lain.
 * Siapa yang boleh: Anggota kelas aktif tersebut (bukan superadmin non-anggota, bukan kelas arsip).
 */
export async function updateMyAssignmentProgress(
  subclassId: string,
  assignmentId: string,
  bodyInput: unknown,
): Promise<AssignmentProgressDto> {
  const { status } = updateAssignmentProgressSchema.parse(bodyInput);
  const { user, subclass } = await requireSubclassParticipant(subclassId);

  const baris = await assignmentModel.upsertProgress(
    subclass.classId,
    subclassId,
    assignmentId,
    user.id,
    status,
  );
  if (!baris) {
    throw new NotFoundError("Tugas tidak ditemukan.");
  }

  return toAssignmentProgressDto(baris);
}

/**
 * Mengambil seluruh status pengerjaan tugas milik pengguna yang sedang login di satu kelas.
 * Siapa yang boleh: Anggota kelas tersebut atau Superadmin (superadmin non-anggota mendapat daftar kosong).
 */
export async function getMyClassProgress(classId: string): Promise<MyClassProgressDto> {
  const { user, role } = await requireClassMember(classId);
  if (role === null) {
    return { items: [] };
  }

  const baris = await assignmentModel.listMyProgressByClass(classId, user.id);
  return {
    items: baris.map(toAssignmentProgressDto),
  };
}

/**
 * Mengambil rekap progres tugas seluruh anggota aktif satu kelas.
 * - Admin kelas: melihat seluruh subkelas di kelas tersebut (bisa disaring lewat `subclassId`).
 * - PJ subkelas: hanya melihat subkelas yang ia pegang.
 * Siapa yang boleh: Admin kelas atau PJ subkelas (termasuk pada kelas yang sudah diarsipkan).
 */
export async function getClassProgress(
  classId: string,
  queryInput: unknown = {},
): Promise<ClassProgressDto> {
  const { subclassId } = classProgressQuerySchema.parse(queryInput);
  const { managedSubclassIds } = await requireClassProgressViewer(classId, { subclassId });

  const filterSubkelas = subclassId ? [subclassId] : (managedSubclassIds ?? undefined);
  const {
    assignments: daftarTugas,
    members: daftarAnggota,
    progress: daftarProgres,
  } = await assignmentModel.listClassProgress(classId, filterSubkelas);

  const petaStatusPerAnggota = new Map<string, Record<string, AssignmentProgressStatus>>();
  const hitunganPerTugas = new Map<string, { doing: number; done: number }>();

  for (const baris of daftarProgres) {
    const petaUser = petaStatusPerAnggota.get(baris.userId) ?? {};
    petaUser[baris.assignmentId] = baris.status;
    petaStatusPerAnggota.set(baris.userId, petaUser);

    if (baris.status === "doing" || baris.status === "done") {
      const hitung = hitunganPerTugas.get(baris.assignmentId) ?? { doing: 0, done: 0 };
      hitung[baris.status] += 1;
      hitunganPerTugas.set(baris.assignmentId, hitung);
    }
  }

  const jumlahAnggota = daftarAnggota.length;

  return {
    managedSubclassIds,
    assignments: daftarTugas.map((tugas) => {
      const hitung = hitunganPerTugas.get(tugas.id) ?? { doing: 0, done: 0 };
      const todo = Math.max(0, jumlahAnggota - hitung.doing - hitung.done);
      return {
        id: tugas.id,
        subclassId: tugas.subclassId,
        title: tugas.title,
        dueAt: tugas.dueAt.toISOString(),
        counts: {
          todo,
          doing: hitung.doing,
          done: hitung.done,
        },
      };
    }),
    members: daftarAnggota.map((anggota) => ({
      userId: anggota.userId,
      name: anggota.name,
      image: anggota.image,
      role: anggota.role,
      statuses: petaStatusPerAnggota.get(anggota.userId) ?? {},
    })),
  };
}
