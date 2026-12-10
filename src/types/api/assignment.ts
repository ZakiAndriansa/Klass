import { z } from "zod";

/**
 * Kolom `due_at` dan `remind_at` bertipe TIMESTAMP, yang hanya menampung tahun 1970
 * sampai 19 Januari 2038. Di luar itu MySQL menolak dan hasilnya 500, jadi dicegah di sini.
 */
const BATAS_AWAL = Date.parse("1970-01-02T00:00:00Z");
const BATAS_AKHIR = Date.parse("2038-01-01T00:00:00Z");

/**
 * Kolom TIMESTAMP tidak menyimpan pecahan detik, dan MySQL membulatkannya ke atas atau
 * ke bawah. Pecahannya dibuang di sini supaya yang disimpan sama dengan yang divalidasi;
 * tanpa ini, pengingat 10:00:00.600 tersimpan sebagai 10:00:01 dan bisa sama dengan tenggat.
 */
const isoDatetime = (pesan: string) =>
  z.iso
    .datetime({ offset: true, error: pesan })
    .refine((nilai) => {
      const waktu = Date.parse(nilai);
      return waktu >= BATAS_AWAL && waktu < BATAS_AKHIR;
    }, "Tanggal harus di antara tahun 1970 dan 2037.")
    .transform((nilai) => new Date(Math.floor(Date.parse(nilai) / 1000) * 1000).toISOString());

const toSeconds = (tanggal: string) => Math.floor(new Date(tanggal).getTime() / 1000);

function validateReminderBeforeDue(
  dueAt: string,
  reminderTimes: readonly string[] | undefined,
  ctx: z.RefinementCtx,
) {
  if (!reminderTimes?.length) return;

  const dueSeconds = toSeconds(dueAt);
  const adaTidakValid = reminderTimes.some((remindAt) => toSeconds(remindAt) >= dueSeconds);
  if (adaTidakValid) {
    ctx.addIssue({
      code: "custom",
      path: ["reminderTimes"],
      message: "Waktu pengingat harus sebelum tenggat tugas.",
    });
  }
}

/** Pengingat yang waktunya sudah lewat tidak akan pernah dikirim, jadi ditolak. */
function validateReminderInFuture(
  reminderTimes: readonly string[] | undefined,
  ctx: z.RefinementCtx,
) {
  if (!reminderTimes?.length) return;

  const sekarang = Date.now();
  if (reminderTimes.some((remindAt) => new Date(remindAt).getTime() <= sekarang)) {
    ctx.addIssue({
      code: "custom",
      path: ["reminderTimes"],
      message: "Waktu pengingat harus di masa depan.",
    });
  }
}

/**
 * SKEMA ZOD (POST /api/v1/subclasses/[subclassId]/assignments)
 */
export const createAssignmentSchema = z
  .object({
    title: z
      .string({ error: "Judul tugas wajib diisi." })
      .trim()
      .min(1, "Judul tugas tidak boleh kosong.")
      .max(150, "Judul tugas maksimal 150 karakter."),
    description: z
      .string({ error: "Deskripsi tugas harus berupa teks." })
      .trim()
      .max(250, "Deskripsi tugas maksimal 250 karakter.")
      .transform((val) => (val === "" ? null : val))
      .nullable()
      .optional(),
    dueAt: isoDatetime("Tenggat tugas harus berupa tanggal ISO 8601 yang valid."),
    reminderTimes: z
      .array(isoDatetime("Waktu pengingat harus berupa tanggal ISO 8601 yang valid."), {
        error: "reminderTimes harus berupa daftar tanggal.",
      })
      .max(2, "Pengingat maksimal 2 jadwal.")
      .optional(),
  })
  .superRefine((data, ctx) => {
    validateReminderInFuture(data.reminderTimes, ctx);
    validateReminderBeforeDue(data.dueAt, data.reminderTimes, ctx);
  });

export type CreateAssignmentInput = z.infer<typeof createAssignmentSchema>;

/**
 * SKEMA ZOD (PATCH /api/v1/subclasses/[subclassId]/assignments/[assignmentId])
 */
export const updateAssignmentSchema = z
  .object({
    title: z
      .string({ error: "Judul tugas harus berupa teks." })
      .trim()
      .min(1, "Judul tugas tidak boleh kosong.")
      .max(150, "Judul tugas maksimal 150 karakter.")
      .optional(),
    description: z
      .string({ error: "Deskripsi tugas harus berupa teks." })
      .trim()
      .max(250, "Deskripsi tugas maksimal 250 karakter.")
      .transform((val) => (val === "" ? null : val))
      .nullable()
      .optional(),
    dueAt: isoDatetime("Tenggat tugas harus berupa tanggal ISO 8601 yang valid.").optional(),
    reminderTimes: z
      .array(isoDatetime("Waktu pengingat harus berupa tanggal ISO 8601 yang valid."), {
        error: "reminderTimes harus berupa daftar tanggal.",
      })
      .max(2, "Pengingat maksimal 2 jadwal.")
      .optional(),
  })
  .refine((data) => Object.values(data).some((nilai) => nilai !== undefined), {
    message: "Kirim minimal satu field untuk diubah.",
  })
  .superRefine((data, ctx) => {
    validateReminderInFuture(data.reminderTimes, ctx);
    if (!data.dueAt) return;
    validateReminderBeforeDue(data.dueAt, data.reminderTimes, ctx);
  });

export type UpdateAssignmentInput = z.infer<typeof updateAssignmentSchema>;

export type AssignmentReminderDto = {
  id: string;
  assignmentId: string;
  remindAt: string;
  sentAt: string | null;
  createdAt: string;
};

export type AssignmentDto = {
  id: string;
  subclassId: string;
  createdBy: string | null;
  title: string;
  description: string | null;
  dueAt: string;
  createdAt: string;
  updatedAt: string;
};

export type AssignmentDetailDto = AssignmentDto & {
  reminders: AssignmentReminderDto[];
};

export const ASSIGNMENT_PROGRESS_STATUSES = ["todo", "doing", "done"] as const;

export type AssignmentProgressStatus = (typeof ASSIGNMENT_PROGRESS_STATUSES)[number];

/**
 * SKEMA ZOD (PUT /api/v1/subclasses/[subclassId]/assignments/[assignmentId]/progress)
 */
export const updateAssignmentProgressSchema = z.object({
  status: z.enum(ASSIGNMENT_PROGRESS_STATUSES, {
    error: "Status progres harus todo, doing, atau done.",
  }),
});

export type UpdateAssignmentProgressInput = z.infer<typeof updateAssignmentProgressSchema>;

/**
 * SKEMA ZOD (GET /api/v1/classes/[classId]/progress)
 */
export const classProgressQuerySchema = z.object({
  subclassId: z.string().trim().min(1, "ID subkelas tidak valid.").optional(),
});

export type ClassProgressQuery = z.infer<typeof classProgressQuerySchema>;

export type AssignmentProgressDto = {
  assignmentId: string;
  userId: string;
  status: AssignmentProgressStatus;
  updatedAt: string;
};

export type MyClassProgressDto = {
  items: AssignmentProgressDto[];
};

export type ClassProgressAssignmentDto = {
  id: string;
  subclassId: string;
  title: string;
  dueAt: string;
  counts: {
    todo: number;
    doing: number;
    done: number;
  };
};

export type ClassProgressMemberDto = {
  userId: string;
  name: string;
  image: string | null;
  role: "admin" | "member";
  /** Peta `assignmentId -> status` (tugas yang belum tercatat dianggap `"todo"`). */
  statuses: Record<string, AssignmentProgressStatus>;
};

export type ClassProgressDto = {
  /** `null` berarti Admin kelas (seluruh subkelas); array berarti PJ pada subkelas tertentu. */
  managedSubclassIds: string[] | null;
  assignments: ClassProgressAssignmentDto[];
  members: ClassProgressMemberDto[];
};
