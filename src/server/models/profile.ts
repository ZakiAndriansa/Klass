import "server-only";
import { eq } from "drizzle-orm";

import { db } from "@/server/db";
import { users } from "@/server/db/schema/auth";
import { userAvatars, userProfiles } from "@/server/db/schema/profile";
import { ValidationError } from "@/server/http/errors";
import { MAX_AVATAR_SIZE } from "@/types/api/profile";

// Kolom yang boleh dibaca sebagai profil. Kolom lain di `users` tidak ikut dikirim.
const profileColumns = {
  id: users.id,
  name: users.name,
  email: users.email,
  image: users.image,
  nim: userProfiles.nim,
  bio: userProfiles.bio,
  isSuperadmin: users.isSuperadmin,
};

/** Satu baris profil pengguna, seperti yang dikembalikan model ini. */
export type Profile = {
  id: string;
  name: string;
  email: string;
  image: string | null;
  nim: string | null;
  bio: string | null;
  isSuperadmin: boolean;
};

/** Isi biner foto profil unggahan manual pengguna. */
export type ProfileAvatar = {
  fileType: string;
  fileSize: number;
  fileData: Buffer;
};

type ProfileChanges = {
  name?: string;
  image?: string | null;
  nim?: string | null;
  bio?: string | null;
};

async function readProfile(
  koneksi: Pick<typeof db, "select">,
  id: string,
): Promise<Profile | null> {
  const [profil] = await koneksi
    .select(profileColumns)
    .from(users)
    .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
    .where(eq(users.id, id))
    .limit(1);

  if (!profil) return null;

  return {
    ...profil,
    nim: profil.nim ?? null,
    bio: profil.bio ?? null,
  };
}

function validateProfileChanges(data: ProfileChanges) {
  if (data.name !== undefined && (data.name.length < 3 || data.name.length > 50)) {
    throw new ValidationError("Nama harus antara 3 dan 50 karakter.");
  }
  if (data.nim !== undefined && data.nim !== null && data.nim.length > 40) {
    throw new ValidationError("NIM maksimal 40 karakter.");
  }
  if (data.bio !== undefined && data.bio !== null && data.bio.length > 280) {
    throw new ValidationError("Deskripsi profil maksimal 280 karakter.");
  }
}

export const profileModel = {
  // Mencari profil pengguna berdasarkan ID (menggabungkan `users` dan `user_profiles`)
  async findById(id: string): Promise<Profile | null> {
    return readProfile(db, id);
  },

  // Mengubah nama, foto, NIM, atau bio profil secara atomik dalam satu transaksi
  async update(id: string, data: ProfileChanges): Promise<Profile | null> {
    validateProfileChanges(data);

    const adaUbahUser = data.name !== undefined || data.image !== undefined;
    const adaUbahDetail = data.nim !== undefined || data.bio !== undefined;
    if (!adaUbahUser && !adaUbahDetail) {
      return readProfile(db, id);
    }

    return db.transaction(async (tx) => {
      const adaUser = await readProfile(tx, id);
      if (!adaUser) return null;

      if (adaUbahUser) {
        // Kolomnya ditulis satu per satu, bukan `.set(data)`. Dengan begitu kunci lain
        // yang ikut terkirim (misalnya `isSuperadmin` atau `email`) tidak pernah tersimpan.
        await tx.update(users).set({ name: data.name, image: data.image }).where(eq(users.id, id));
      }

      if (adaUbahDetail) {
        const nimBaru = data.nim !== undefined ? data.nim : adaUser.nim;
        const bioBaru = data.bio !== undefined ? data.bio : adaUser.bio;

        await tx
          .insert(userProfiles)
          .values({
            userId: id,
            nim: nimBaru,
            bio: bioBaru,
          })
          .onDuplicateKeyUpdate({
            set: {
              nim: nimBaru,
              bio: bioBaru,
            },
          });
      }

      return readProfile(tx, id);
    });
  },

  // Mengambil isi foto profil unggahan manual milik satu pengguna
  async findAvatar(userId: string): Promise<ProfileAvatar | null> {
    const [row] = await db
      .select({
        fileType: userAvatars.fileType,
        fileSize: userAvatars.fileSize,
        fileData: userAvatars.fileData,
      })
      .from(userAvatars)
      .where(eq(userAvatars.userId, userId))
      .limit(1);

    return row ?? null;
  },

  // Menyimpan atau mengganti foto profil unggahan manual dan memperbarui `users.image`
  async upsertAvatar(
    userId: string,
    avatar: ProfileAvatar,
    imageUrl: string,
  ): Promise<Profile | null> {
    if (
      !Number.isSafeInteger(avatar.fileSize) ||
      avatar.fileSize <= 0 ||
      avatar.fileSize > MAX_AVATAR_SIZE
    ) {
      throw new ValidationError("Ukuran foto profil harus antara 1 byte dan 2 MB.");
    }

    const profil = await profileModel.findById(userId);
    if (!profil) return null;

    await db.transaction(async (tx) => {
      await tx
        .insert(userAvatars)
        .values({
          userId,
          fileType: avatar.fileType,
          fileSize: avatar.fileSize,
          fileData: avatar.fileData,
        })
        .onDuplicateKeyUpdate({
          set: {
            fileType: avatar.fileType,
            fileSize: avatar.fileSize,
            fileData: avatar.fileData,
          },
        });

      await tx.update(users).set({ image: imageUrl }).where(eq(users.id, userId));
    });

    return profileModel.findById(userId);
  },

  // Menghapus foto profil unggahan manual dan mengosongkan `users.image`
  async removeAvatar(userId: string): Promise<Profile | null> {
    const profil = await profileModel.findById(userId);
    if (!profil) return null;

    await db.transaction(async (tx) => {
      await tx.delete(userAvatars).where(eq(userAvatars.userId, userId));
      await tx.update(users).set({ image: null }).where(eq(users.id, userId));
    });

    return profileModel.findById(userId);
  },
};
