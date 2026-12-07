import "server-only";

import { NotFoundError } from "@/server/http";
import { assignmentModel } from "@/server/models/assignment";
import { paginationSchema, type ListMeta } from "@/types/api/common";
import {
  requireClassMember,
  requireSubclassManager,
  requireSubclassMember,
} from "@/server/permissions";
import {
  createAssignmentSchema,
  updateAssignmentSchema,
  type AssignmentDetailDto,
  type AssignmentDto,
  type AssignmentReminderDto,
} from "@/types/api/assignment";

type AssignmentRow = NonNullable<Awaited<ReturnType<typeof assignmentModel.findById>>>;
type AssignmentReminderRow = Awaited<ReturnType<typeof assignmentModel.listReminders>>[number];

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
