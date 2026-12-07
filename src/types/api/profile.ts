import { z } from "zod";

export const updateProfileSchema = z.object({
  name: z
    .string({ error: "Nama wajib diisi." })
    .trim()
    .min(3, "Nama minimal 3 karakter.")
    .max(50, "Nama maksimal 50 karakter."),
  image: z
    .url({ protocol: /^https?$/, error: "URL avatar harus diawali http:// atau https://." })
    .max(2048, "URL avatar maksimal 2048 karakter.")
    .nullable()
    .optional(),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export type ProfileDto = {
  id: string;
  name: string;
  email: string;
  image: string | null;
  isSuperadmin: boolean;
};
