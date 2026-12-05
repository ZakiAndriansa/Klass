import { z } from "zod";

const timeRegex = /^(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;

function toSeconds(waktu: string) {
  const [jam, menit, detik = 0] = waktu.split(":").map(Number);
  return jam * 3600 + menit * 60 + detik;
}

/**
 * SKEMA ZOD (POST /api/v1/subclasses/[subclassId]/schedules)
 * weekday: 1 (Senin) sampai 7 (Minggu).
 */
export const createScheduleSchema = z
  .object({
    weekday: z
      .number({ error: "Hari jadwal harus berupa angka." })
      .int("Hari jadwal harus bilangan bulat.")
      .min(1, "Hari jadwal minimal 1 (Senin).")
      .max(7, "Hari jadwal maksimal 7 (Minggu)."),
    startTime: z
      .string({ error: "Jam mulai wajib diisi." })
      .trim()
      .regex(timeRegex, "Jam mulai harus berupa waktu HH:MM atau HH:MM:SS."),
    endTime: z
      .string({ error: "Jam selesai wajib diisi." })
      .trim()
      .regex(timeRegex, "Jam selesai harus berupa waktu HH:MM atau HH:MM:SS."),
  })
  .refine((data) => toSeconds(data.endTime) > toSeconds(data.startTime), {
    message: "Jam selesai harus setelah jam mulai pada hari yang sama.",
    path: ["endTime"],
  });

export type CreateScheduleInput = z.infer<typeof createScheduleSchema>;

export type ScheduleDto = {
  id: string;
  subclassId: string;
  weekday: number;
  startTime: string;
  endTime: string;
  createdAt: string;
  updatedAt: string;
};
