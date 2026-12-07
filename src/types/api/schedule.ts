import { z } from "zod";

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Cara kuliah berlangsung. Bila tidak dikirim saat membuat jadwal, nilainya `offline`. */
export const scheduleStatusSchema = z.enum(["offline", "online", "hybrid"], {
  error: "Status jadwal harus offline, online, atau hybrid.",
});
export type ScheduleStatus = z.infer<typeof scheduleStatusSchema>;

/**
 * Keterangan bebas, misalnya nomor ruangan atau tautan rapat. Teks kosong atau
 * hanya spasi disimpan sebagai null, supaya tidak ada catatan yang tampak terisi padahal kosong.
 */
const noteSchema = z
  .string({ error: "Catatan jadwal harus berupa teks." })
  .trim()
  .max(250, "Catatan jadwal maksimal 250 karakter.")
  .transform((nilai) => (nilai === "" ? null : nilai))
  .nullable();

function toSeconds(waktu: string) {
  const [jam, menit] = waktu.split(":").map(Number);
  return jam * 3600 + menit * 60;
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
      .regex(timeRegex, "Jam mulai harus berformat HH:MM, contoh 08:00."),
    endTime: z
      .string({ error: "Jam selesai wajib diisi." })
      .trim()
      .regex(timeRegex, "Jam selesai harus berformat HH:MM, contoh 09:40."),
    status: scheduleStatusSchema.default("offline"),
    note: noteSchema.optional(),
  })
  .refine((data) => toSeconds(data.endTime) > toSeconds(data.startTime), {
    message: "Jam selesai harus setelah jam mulai pada hari yang sama.",
    path: ["endTime"],
  });

export type CreateScheduleInput = z.infer<typeof createScheduleSchema>;

/**
 * SKEMA ZOD (PATCH /api/v1/subclasses/[subclassId]/schedules/[scheduleId])
 */
export const updateScheduleSchema = z
  .object({
    weekday: z
      .number({ error: "Hari jadwal harus berupa angka." })
      .int("Hari jadwal harus bilangan bulat.")
      .min(1, "Hari jadwal minimal 1 (Senin).")
      .max(7, "Hari jadwal maksimal 7 (Minggu).")
      .optional(),
    startTime: z
      .string({ error: "Jam mulai harus berupa teks." })
      .trim()
      .regex(timeRegex, "Jam mulai harus berformat HH:MM, contoh 08:00.")
      .optional(),
    endTime: z
      .string({ error: "Jam selesai harus berupa teks." })
      .trim()
      .regex(timeRegex, "Jam selesai harus berformat HH:MM, contoh 09:40.")
      .optional(),
    status: scheduleStatusSchema.optional(),
    note: noteSchema.optional(),
  })
  .refine((data) => Object.values(data).some((nilai) => nilai !== undefined), {
    message: "Kirim minimal satu field untuk diubah.",
  })
  .refine(
    (data) =>
      data.startTime === undefined ||
      data.endTime === undefined ||
      toSeconds(data.endTime) > toSeconds(data.startTime),
    {
      message: "Jam selesai harus setelah jam mulai pada hari yang sama.",
      path: ["endTime"],
    },
  );

export type UpdateScheduleInput = z.infer<typeof updateScheduleSchema>;

export type ScheduleDto = {
  id: string;
  subclassId: string;
  weekday: number;
  startTime: string;
  endTime: string;
  status: ScheduleStatus;
  note: string | null;
  createdAt: string;
  updatedAt: string;
};
