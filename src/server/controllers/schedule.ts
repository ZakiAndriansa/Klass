import "server-only";

import { NotFoundError } from "@/server/http";
import { scheduleModel } from "@/server/models/schedule";
import { requireSubclassManager } from "@/server/permissions";
import { createScheduleSchema, updateScheduleSchema, type ScheduleDto } from "@/types/api/schedule";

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
  });

  return {
    id: getline.id,
    subclassId: getline.subclassId,
    weekday: getline.weekday,
    startTime: getline.startTime,
    endTime: getline.endTime,
    createdAt: getline.createdAt.toISOString(),
    updatedAt: getline.updatedAt.toISOString(),
  };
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
  });

  if (!getline) {
    throw new NotFoundError("Jadwal tidak ditemukan.");
  }

  return {
    id: getline.id,
    subclassId: getline.subclassId,
    weekday: getline.weekday,
    startTime: getline.startTime,
    endTime: getline.endTime,
    createdAt: getline.createdAt.toISOString(),
    updatedAt: getline.updatedAt.toISOString(),
  };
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
