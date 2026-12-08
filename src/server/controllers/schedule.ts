import "server-only";

import { NotFoundError } from "@/server/http";
import { scheduleModel } from "@/server/models/schedule";
import { paginationSchema, type ListMeta } from "@/types/api/common";
import {
  requireClassMember,
  requireSubclassManager,
  requireSubclassMember,
} from "@/server/permissions";
import {
  createScheduleSchema,
  originalDateSchema,
  scheduleCalendarQuerySchema,
  updateScheduleSchema,
  upsertScheduleExceptionSchema,
  weekdayOf,
  type ScheduleDto,
  type ScheduleExceptionDto,
  type ScheduleOccurrenceDto,
} from "@/types/api/schedule";

type ScheduleRow = NonNullable<Awaited<ReturnType<typeof scheduleModel.findById>>>;
type ExceptionRow = NonNullable<Awaited<ReturnType<typeof scheduleModel.upsertException>>>;
type OccurrenceRow = NonNullable<Awaited<ReturnType<typeof scheduleModel.listCalendar>>>[number];

/** "08:00:00" dari MySQL menjadi "08:00". */
const toHourMinute = (waktu: string) => waktu.slice(0, 5);

function toScheduleDto(row: ScheduleRow): ScheduleDto {
  return {
    id: row.id,
    subclassId: row.subclassId,
    weekday: row.weekday,
    date: row.date,
    startTime: toHourMinute(row.startTime),
    endTime: toHourMinute(row.endTime),
    status: row.status,
    note: row.note,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toScheduleExceptionDto(row: ExceptionRow): ScheduleExceptionDto {
  return {
    id: row.id,
    scheduleId: row.scheduleId,
    originalDate: row.originalDate,
    cancelled: row.cancelled,
    date: row.date,
    startTime: row.startTime === null ? null : toHourMinute(row.startTime),
    endTime: row.endTime === null ? null : toHourMinute(row.endTime),
    status: row.status,
    note: row.note,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toScheduleOccurrenceDto(row: OccurrenceRow): ScheduleOccurrenceDto {
  return {
    ...row,
    weekday: weekdayOf(row.date),
    startTime: toHourMinute(row.startTime),
    endTime: toHourMinute(row.endTime),
  };
}

/**
 * Menambahkan jadwal baru (mingguan atau satu tanggal) di dalam subkelas tertentu.
 * Siapa yang boleh: Admin kelas atau PJ subkelas tersebut.
 */
export async function createSchedule(subclassId: string, bodyInput: unknown): Promise<ScheduleDto> {
  const input = createScheduleSchema.parse(bodyInput);

  await requireSubclassManager(subclassId);

  const getline = await scheduleModel.create({
    subclassId,
    weekday: input.weekday,
    date: input.date,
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
    ...(input.date !== undefined ? { date: input.date } : {}),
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

/**
 * Mengambil daftar pengecualian satu jadwal mingguan (berhalaman), urut tanggal pertemuan asli.
 * Siapa yang boleh: Anggota kelas tersebut atau Superadmin.
 */
export async function listScheduleExceptions(
  subclassId: string,
  scheduleId: string,
  queryInput: unknown = {},
): Promise<{ data: ScheduleExceptionDto[]; meta: ListMeta }> {
  const { page, limit } = paginationSchema.parse(queryInput);

  await requireSubclassMember(subclassId);

  const getline = await scheduleModel.listExceptions(subclassId, scheduleId, { page, limit });
  if (!getline) {
    throw new NotFoundError("Jadwal tidak ditemukan.");
  }

  return {
    data: getline.rows.map(toScheduleExceptionDto),
    meta: {
      page,
      limit,
      total: getline.total,
    },
  };
}

/**
 * Memindah, mengubah, atau meniadakan SATU pertemuan dari jadwal mingguan.
 * Pertemuan minggu lain tidak berubah. Bila pengecualian tanggal itu sudah ada, isinya diganti.
 * Siapa yang boleh: Admin kelas atau PJ subkelas tersebut.
 */
export async function upsertScheduleException(
  subclassId: string,
  scheduleId: string,
  originalDateInput: unknown,
  bodyInput: unknown,
): Promise<ScheduleExceptionDto> {
  const originalDate = originalDateSchema.parse(originalDateInput);
  const input = upsertScheduleExceptionSchema.parse(bodyInput);

  await requireSubclassManager(subclassId);

  const getline = await scheduleModel.upsertException(subclassId, scheduleId, originalDate, input);
  if (!getline) {
    throw new NotFoundError("Jadwal tidak ditemukan.");
  }

  return toScheduleExceptionDto(getline);
}

/**
 * Menghapus pengecualian, sehingga pertemuan itu kembali mengikuti jadwal mingguannya.
 * Siapa yang boleh: Admin kelas atau PJ subkelas tersebut.
 */
export async function deleteScheduleException(
  subclassId: string,
  scheduleId: string,
  originalDateInput: unknown,
): Promise<null> {
  const originalDate = originalDateSchema.parse(originalDateInput);

  await requireSubclassManager(subclassId);

  const deleted = await scheduleModel.removeException(subclassId, scheduleId, originalDate);
  if (!deleted) {
    throw new NotFoundError("Pengecualian jadwal tidak ditemukan.");
  }

  return null;
}

/**
 * Kalender kelas: semua pertemuan nyata antara `from` dan `to` (maksimal 62 hari),
 * dengan jadwal mingguan sudah dijabarkan per tanggal dan pengecualian sudah diterapkan.
 * Bisa dibatasi ke satu subkelas lewat `subclassId`.
 * Siapa yang boleh: Anggota kelas tersebut atau Superadmin.
 */
export async function getScheduleCalendar(
  classId: string,
  queryInput: unknown,
): Promise<ScheduleOccurrenceDto[]> {
  const { from, to, subclassId } = scheduleCalendarQuerySchema.parse(queryInput);

  await requireClassMember(classId);

  const getline = await scheduleModel.listCalendar(classId, from, to, subclassId);
  if (!getline) {
    throw new NotFoundError("Subkelas tidak ditemukan.");
  }

  return getline.map(toScheduleOccurrenceDto);
}
