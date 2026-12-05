import { z } from "zod";

/**
 * SKEMA ZOD (POST /api/v1/subclasses/[subclassId]/materials)
 */
export const createMaterialSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Judul tidak boleh kosong.")
      .max(150, "Judul maksimal 150 karakter."),
    fileUrl: z
      .string()
      .trim()
      .max(2048, "URL file maksimal 2048 karakter.")
      .transform((val) => (val === "" ? null : val))
      .refine(
        (val) =>
          val === null ||
          val === undefined ||
          z.url({ protocol: /^https?$/ }).safeParse(val).success,
        "Tautan harus berupa URL http atau https yang valid",
      )
      .nullable()
      .optional(),
    linkUrl: z
      .string()
      .trim()
      .max(2048, "Tautan maksimal 2048 karakter.")
      .transform((val) => (val === "" ? null : val))
      .refine(
        (val) =>
          val === null ||
          val === undefined ||
          z.url({ protocol: /^https?$/ }).safeParse(val).success,
        "Tautan harus berupa URL http atau https yang valid.",
      )
      .nullable()
      .optional(),
    fileName: z
      .string()
      .trim()
      .max(255, "Nama file maksimal 255 karakter.")
      .transform((val) => (val === "" ? null : val))
      .nullable()
      .optional(),
    fileSize: z
      .number({ error: "Ukuran file harus berupa angka." })
      .int("Ukuran file harus berupa bilangan bulat.")
      .min(0, "Ukuran file tidak boleh negatif.")
      .nullable()
      .optional(),
  })
  .refine((data) => Boolean(data.fileUrl || data.linkUrl), {
    message: "Materi harus memiliki file atau tautan.",
    path: ["fileUrl"],
  });

export type CreateMaterialInput = z.infer<typeof createMaterialSchema>;

export type MaterialDto = {
  id: string;
  subclassId: string;
  uploadedBy: string | null;
  title: string;
  fileUrl: string | null;
  linkUrl: string | null;
  fileName: string | null;
  fileSize: number | null;
  createdAt: string;
  updatedAt: string;
};
