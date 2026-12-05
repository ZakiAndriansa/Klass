import "server-only";

import { scheduleModel } from "@/server/models/schedule";
import { requireSubclassManager } from "@/server/permissions";
import { createScheduleSchema, type ScheduleDto } from "@/types/api/schedule";

/**
 * Menambahkan jadwal mingguan baru di dalam subkelas tertentu.
 * Siapa yang boleh: Admin kelas atau PJ subkelas tersebut.
 */
export async function createSchedule(subclassId: string, bodyInput: unknown): Promise<ScheduleDto> {
  const input = createScheduleSchema.parse(bodyInput);

  await requireSubclassManager(subclassId);

  const row = await scheduleModel.create({
    subclassId,
    weekday: input.weekday,
    startTime: input.startTime,
    endTime: input.endTime,
  });

  return {
    id: row.id,
    subclassId: row.subclassId,
    weekday: row.weekday,
    startTime: row.startTime,
    endTime: row.endTime,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
