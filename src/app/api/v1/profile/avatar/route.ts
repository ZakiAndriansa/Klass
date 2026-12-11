import { removeProfileAvatar, uploadProfileAvatar } from "@/server/controllers/profile";
import { handle, isMultipart, ok, readForm, ValidationError } from "@/server/http";
import { MAX_AVATAR_UPLOAD_BYTES } from "@/types/api/profile";

/**
 * POST /api/v1/profile/avatar
 * Mengunggah atau mengganti foto profil pengguna (`multipart/form-data`, field `file`).
 */
export const POST = handle(async (req) => {
  if (!isMultipart(req)) {
    throw new ValidationError("Unggahan foto profil harus dikirim sebagai multipart/form-data.", {
      file: ["Kirim berkas foto menggunakan multipart/form-data."],
    });
  }

  const profil = await uploadProfileAvatar(() => readForm(req, MAX_AVATAR_UPLOAD_BYTES));
  return ok(profil);
});

/**
 * DELETE /api/v1/profile/avatar
 * Menghapus foto profil unggahan manual dan kembali memakai inisial nama.
 */
export const DELETE = handle(async () => {
  const profil = await removeProfileAvatar();
  return ok(profil);
});
