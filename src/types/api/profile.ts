import { z } from "zod";

/** Ukuran maksimal foto profil unggahan: 2 MB. */
export const MAX_AVATAR_SIZE = 2 * 1024 * 1024;

/** Batas seluruh body unggahan foto profil: file + ruang pembatas multipart. */
export const MAX_AVATAR_UPLOAD_BYTES = MAX_AVATAR_SIZE + 64 * 1024;

/** Jenis berkas gambar yang diizinkan untuk foto profil. */
export const ALLOWED_AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;

export const updateProfileSchema = z.object({
  name: z
    .string({ error: "Nama wajib diisi." })
    .trim()
    .min(3, "Nama minimal 3 karakter.")
    .max(50, "Nama maksimal 50 karakter."),
  nim: z
    .string({ error: "NIM harus berupa teks." })
    .trim()
    .max(40, "NIM maksimal 40 karakter.")
    .transform((nilai) => (nilai === "" ? null : nilai))
    .nullable()
    .optional(),
  bio: z
    .string({ error: "Deskripsi profil harus berupa teks." })
    .trim()
    .max(280, "Deskripsi profil maksimal 280 karakter.")
    .transform((nilai) => (nilai === "" ? null : nilai))
    .nullable()
    .optional(),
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
  nim: string | null;
  bio: string | null;
  isSuperadmin: boolean;
};
