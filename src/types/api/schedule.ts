import { z } from "zod";

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

/** Rentang terpanjang yang boleh diminta dari kalender jadwal, dalam hari. */
export const CALENDAR_MAX_DAYS = 62;

/** Cara kuliah berlangsung. Bila tidak dikirim saat membuat jadwal, nilainya `offline`. */
export const scheduleStatusSchema = z.enum(["offline", "online", "hybrid"], {
  error: "Status jadwal harus offline, online, atau hybrid.",
});
export type ScheduleStatus = z.infer<typeof scheduleStatusSchema>;

/** Benar bila teks `YYYY-MM-DD` adalah tanggal yang ada di kalender (bukan 2026-02-30). */
function isRealDate(tanggal: string) {
  if (!dateRegex.test(tanggal)) return false;
  const waktu = new Date(`${tanggal}T00:00:00Z`);
  return !Number.isNaN(waktu.getTime()) && waktu.toISOString().slice(0, 10) === tanggal;
}

/** Hari dari tanggal `YYYY-MM-DD`: 1 (Senin) sampai 7 (Minggu), sama dengan `weekday` jadwal. */
export function weekdayOf(tanggal: string) {
  const hari = new Date(`${tanggal}T00:00:00Z`).getUTCDay();
  return hari === 0 ? 7 : hari;
}

/** Tanggal `YYYY-MM-DD` ditambah sejumlah hari (boleh negatif). */
export function addDays(tanggal: string, jumlah: number) {
  const waktu = new Date(`${tanggal}T00:00:00Z`);
  waktu.setUTCDate(waktu.getUTCDate() + jumlah);
  return waktu.toISOString().slice(0, 10);
}

/** Selisih hari dari `dari` ke `sampai`. */
export function daysBetween(dari: string, sampai: string) {
  return Math.round(
    (Date.parse(`${sampai}T00:00:00Z`) - Date.parse(`${dari}T00:00:00Z`)) / 86_400_000,
  );
}

/** Tanggal berformat `YYYY-MM-DD`, contoh 2026-12-08. */
export function dateSchema(label: string) {
  return z
    .string({ error: `${label} harus berupa teks.` })
    .trim()
    .refine(
      isRealDate,
      `${label} harus tanggal yang benar berformat YYYY-MM-DD, contoh 2026-12-08.`,
    );
}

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

const weekdaySchema = z
  .number({ error: "Hari jadwal harus berupa angka." })
  .int("Hari jadwal harus bilangan bulat.")
  .min(1, "Hari jadwal minimal 1 (Senin).")
  .max(7, "Hari jadwal maksimal 7 (Minggu).");

const startTimeSchema = z
  .string({ error: "Jam mulai wajib diisi." })
  .trim()
  .regex(timeRegex, "Jam mulai harus berformat HH:MM, contoh 08:00.");

const endTimeSchema = z
  .string({ error: "Jam selesai wajib diisi." })
  .trim()
  .regex(timeRegex, "Jam selesai harus berformat HH:MM, contoh 09:40.");

function toSeconds(waktu: string) {
  const [jam, menit] = waktu.split(":").map(Number);
  return jam * 3600 + menit * 60;
}

const TIME_ORDER_MESSAGE = "Jam selesai harus setelah jam mulai pada hari yang sama.";
const WEEKDAY_MISMATCH_MESSAGE = "Hari jadwal tidak sama dengan hari pada tanggal yang dipilih.";

/**
 * SKEMA ZOD (POST /api/v1/subclasses/[subclassId]/schedules)
 *
 * Dua jenis jadwal:
 * 1. Mingguan: kirim `weekday` (1 Senin sampai 7 Minggu) tanpa `date`.
 * 2. Satu tanggal: kirim `date` (YYYY-MM-DD). `weekday` boleh tidak dikirim, diisi dari tanggalnya.
 */
export const createScheduleSchema = z
  .object({
    weekday: weekdaySchema.optional(),
    date: dateSchema("Tanggal jadwal").optional(),
    startTime: startTimeSchema,
    endTime: endTimeSchema,
    status: scheduleStatusSchema.default("offline"),
    note: noteSchema.optional(),
  })
  .refine((data) => data.weekday !== undefined || data.date !== undefined, {
    message:
      "Isi hari (weekday) untuk jadwal mingguan, atau tanggal (date) untuk jadwal satu tanggal.",
    path: ["weekday"],
  })
  .refine(
    (data) =>
      data.date === undefined ||
      data.weekday === undefined ||
      weekdayOf(data.date) === data.weekday,
    { message: WEEKDAY_MISMATCH_MESSAGE, path: ["weekday"] },
  )
  .refine((data) => toSeconds(data.endTime) > toSeconds(data.startTime), {
    message: TIME_ORDER_MESSAGE,
    path: ["endTime"],
  })
  .transform(({ weekday, date, ...sisa }) => ({
    ...sisa,
    date: date ?? null,
    weekday: date === undefined ? (weekday as number) : weekdayOf(date),
  }));

export type CreateScheduleInput = z.infer<typeof createScheduleSchema>;

/**
 * SKEMA ZOD (PATCH /api/v1/subclasses/[subclassId]/schedules/[scheduleId])
 *
 * Mengubah jadwal ini untuk SEMUA minggu. Untuk memindah atau meniadakan satu pertemuan
 * saja, pakai pengecualian (PUT .../schedules/[scheduleId]/exceptions/[originalDate]).
 * `date` hanya untuk jadwal satu tanggal; jenis jadwal tidak bisa diubah.
 */
export const updateScheduleSchema = z
  .object({
    weekday: weekdaySchema.optional(),
    date: dateSchema("Tanggal jadwal").optional(),
    startTime: startTimeSchema.optional(),
    endTime: endTimeSchema.optional(),
    status: scheduleStatusSchema.optional(),
    note: noteSchema.optional(),
  })
  .refine((data) => Object.values(data).some((nilai) => nilai !== undefined), {
    message: "Kirim minimal satu field untuk diubah.",
  })
  .refine(
    (data) =>
      data.date === undefined ||
      data.weekday === undefined ||
      weekdayOf(data.date) === data.weekday,
    { message: WEEKDAY_MISMATCH_MESSAGE, path: ["weekday"] },
  )
  .refine(
    (data) =>
      data.startTime === undefined ||
      data.endTime === undefined ||
      toSeconds(data.endTime) > toSeconds(data.startTime),
    { message: TIME_ORDER_MESSAGE, path: ["endTime"] },
  );

export type UpdateScheduleInput = z.infer<typeof updateScheduleSchema>;

export type ScheduleDto = {
  id: string;
  subclassId: string;
  /** 1 (Senin) sampai 7 (Minggu). Untuk jadwal satu tanggal, sama dengan hari pada `date`. */
  weekday: number;
  /** null: berulang tiap minggu. Terisi (YYYY-MM-DD): hanya pada tanggal itu. */
  date: string | null;
  startTime: string;
  endTime: string;
  status: ScheduleStatus;
  note: string | null;
  createdAt: string;
  updatedAt: string;
};

/** Parameter `[originalDate]` di URL pengecualian: tanggal pertemuan asli yang diubah. */
export const originalDateSchema = dateSchema("Tanggal pertemuan");

/**
 * SKEMA ZOD (PUT /api/v1/subclasses/[subclassId]/schedules/[scheduleId]/exceptions/[originalDate])
 *
 * 1. `{ "cancelled": true }` meniadakan pertemuan pada `originalDate`.
 * 2. Tanpa `cancelled` (atau false): pertemuan dipindah. `date`, `startTime`, dan `endTime` wajib.
 *    `status` dan `note` yang tidak dikirim diambil dari jadwal mingguannya.
 */
export const upsertScheduleExceptionSchema = z
  .object({
    cancelled: z.boolean({ error: "cancelled harus true atau false." }).default(false),
    date: dateSchema("Tanggal pengganti").optional(),
    startTime: startTimeSchema.optional(),
    endTime: endTimeSchema.optional(),
    status: scheduleStatusSchema.optional(),
    note: noteSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.cancelled) return;
    if (data.date === undefined)
      ctx.addIssue({ code: "custom", message: "Tanggal pengganti wajib diisi.", path: ["date"] });
    if (data.startTime === undefined)
      ctx.addIssue({ code: "custom", message: "Jam mulai wajib diisi.", path: ["startTime"] });
    if (data.endTime === undefined)
      ctx.addIssue({ code: "custom", message: "Jam selesai wajib diisi.", path: ["endTime"] });
    if (
      data.startTime !== undefined &&
      data.endTime !== undefined &&
      toSeconds(data.endTime) <= toSeconds(data.startTime)
    )
      ctx.addIssue({ code: "custom", message: TIME_ORDER_MESSAGE, path: ["endTime"] });
  });

export type UpsertScheduleExceptionInput = z.infer<typeof upsertScheduleExceptionSchema>;

export type ScheduleExceptionDto = {
  id: string;
  scheduleId: string;
  /** Tanggal pertemuan asli yang diubah (YYYY-MM-DD). */
  originalDate: string;
  /** true: pertemuan ditiadakan, kolom di bawah ini null. */
  cancelled: boolean;
  /** Tanggal pertemuan pengganti. Boleh sama dengan `originalDate` bila hanya jam atau status yang berubah. */
  date: string | null;
  startTime: string | null;
  endTime: string | null;
  status: ScheduleStatus | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
};

/** SKEMA ZOD (GET /api/v1/classes/[classId]/schedules/calendar?from=&to=&subclassId=) */
export const scheduleCalendarQuerySchema = z
  .object({
    from: dateSchema("Tanggal awal (from)"),
    to: dateSchema("Tanggal akhir (to)"),
    subclassId: z
      .string({ error: "subclassId harus berupa teks." })
      .trim()
      .min(1, "subclassId tidak boleh kosong.")
      .optional(),
  })
  .refine((data) => daysBetween(data.from, data.to) >= 0, {
    message: "Tanggal akhir (to) tidak boleh sebelum tanggal awal (from).",
    path: ["to"],
  })
  .refine((data) => daysBetween(data.from, data.to) < CALENDAR_MAX_DAYS, {
    message: `Rentang kalender maksimal ${CALENDAR_MAX_DAYS} hari.`,
    path: ["to"],
  });

export type ScheduleCalendarQuery = z.infer<typeof scheduleCalendarQuerySchema>;

/** Satu pertemuan nyata di kalender, setelah jadwal mingguan dijabarkan dan pengecualian diterapkan. */
export type ScheduleOccurrenceDto = {
  scheduleId: string;
  subclassId: string;
  subclassName: string;
  subclassColor: string;
  /** "weekly": dari jadwal mingguan. "once": jadwal satu tanggal. */
  repeat: "weekly" | "once";
  /** Tanggal pertemuan berlangsung (YYYY-MM-DD). Untuk pertemuan yang ditiadakan, tanggal aslinya. */
  date: string;
  /** Tanggal asli menurut jadwal mingguan. Sama dengan `date` bila tidak dipindah. */
  originalDate: string;
  weekday: number;
  startTime: string;
  endTime: string;
  status: ScheduleStatus;
  note: string | null;
  /** true bila pertemuan ini berbeda dari jadwal mingguannya (dipindah, diubah, atau ditiadakan). */
  isException: boolean;
  /** true bila pertemuan ini ditiadakan. Tetap dikirim supaya kalender bisa menandainya. */
  cancelled: boolean;
};
