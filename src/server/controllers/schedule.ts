import "server-only";

import { NotFoundError } from "@/server/http";
import { scheduleModel } from "@/server/models/schedule";
import { paginationSchema, type ListMeta } from "@/types/api/common";
import {
  requireClassMember,
  requireSubclassManager,
  requireSubclassMember,
} from "@/server/permissions";
import { createScheduleSchema, updateScheduleSchema, type ScheduleDto } from "@/types/api/schedule";

type ScheduleRow = NonNullable<Awaited<ReturnType<typeof scheduleModel.findById>>>;

function toScheduleDto(row: ScheduleRow): ScheduleDto {
  return {
    id: row.id,
    subclassId: row.subclassId,
    weekday: row.weekday,
    startTime: row.startTime.slice(0, 5),
    endTime: row.endTime.slice(0, 5),
    status: row.status,
    note: row.note,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Menambahkan jadwal mingguan baru di dalam subkelas tertentu.
 * Siapa yang boleh: Admin kelas atau PJ subkelas tersebut.
 */
export async function createSchedule(subclassId: string, bodyInput: unknown): Promise<ScheduleDto> {
  const input = createScheduleSchema.parse(bodyInput);

  await requireSubclassManager(subclassId);

  const getline = await scheduleModel.create({
    subclassId,
    weekday: input.weekday,
    startTime: input.startTime,
    endTime: input.endTime,
    status: input.status,
    note: input.note ?? null,
  });

  if (!getline) {
    throw new NotFoundError("Subkelas tidak ditemukan.");
  }

  return toScheduleDto(getline);
}

/**
 * Mengubah jadwal di dalam subkelas tertentu.
 * Siapa yang boleh: Admin kelas atau PJ subkelas tersebut.
 */
export async function updateSchedule(
  subclassId: string,
  scheduleId: string,
  bodyInput: unknown,
): Promise<ScheduleDto> {
  const input = updateScheduleSchema.parse(bodyInput);

  await requireSubclassManager(subclassId);

  const getline = await scheduleModel.update(subclassId, scheduleId, {
    ...(input.weekday !== undefined ? { weekday: input.weekday } : {}),
    ...(input.startTime !== undefined ? { startTime: input.startTime } : {}),
    ...(input.endTime !== undefined ? { endTime: input.endTime } : {}),
    ...(input.status !== undefined ? { status: input.status } : {}),
    ...(input.note !== undefined ? { note: input.note } : {}),
  });

  if (!getline) {
    throw new NotFoundError("Jadwal tidak ditemukan.");
  }

  return toScheduleDto(getline);
}

/**
 * Menghapus jadwal di dalam subkelas tertentu.
 * Siapa yang boleh: Admin kelas atau PJ subkelas tersebut.
 */
export async function deleteSchedule(subclassId: string, scheduleId: string): Promise<null> {
  await requireSubclassManager(subclassId);

  const deleted = await scheduleModel.remove(subclassId, scheduleId);
  if (!deleted) {
    throw new NotFoundError("Jadwal tidak ditemukan.");
  }

  return null;
}

/**
 * Mengambil daftar jadwal di dalam suatu subkelas (berhalaman).
 * Siapa yang boleh: Anggota kelas tersebut atau Superadmin.
 */
export async function listSchedules(
  subclassId: string,
  queryInput: unknown = {},
): Promise<{ data: ScheduleDto[]; meta: ListMeta }> {
  const { page, limit } = paginationSchema.parse(queryInput);

  await requireSubclassMember(subclassId);

  const getline = await scheduleModel.listBySubclass(subclassId, { page, limit });

  return {
    data: getline.rows.map(toScheduleDto),
    meta: {
      page,
      limit,
      total: getline.total,
    },
  };
}

/**
 * Mengambil detail satu jadwal di dalam subkelas.
 * Siapa yang boleh: Anggota kelas tersebut atau Superadmin.
 */
export async function getSchedule(subclassId: string, scheduleId: string): Promise<ScheduleDto> {
  await requireSubclassMember(subclassId);

  const getline = await scheduleModel.findById(subclassId, scheduleId);
  if (!getline) {
    throw new NotFoundError("Jadwal tidak ditemukan.");
  }

  return toScheduleDto(getline);
}

/**
 * Mengambil seluruh jadwal di dalam satu kelas (berhalaman).
 * Siapa yang boleh: Anggota kelas tersebut atau Superadmin.
 */
export async function listSchedulesByClass(
  classId: string,
  queryInput: unknown = {},
): Promise<{ data: ScheduleDto[]; meta: ListMeta }> {
  const { page, limit } = paginationSchema.parse(queryInput);

  await requireClassMember(classId);

  const getline = await scheduleModel.listByClass(classId, { page, limit });

  return {
    data: getline.rows.map(toScheduleDto),
    meta: {
      page,
      limit,
      total: getline.total,
    },
  };
}
