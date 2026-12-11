import "server-only";
import { eq } from "drizzle-orm";

import { db } from "@/server/db";
import { users } from "@/server/db/schema/auth";
import { userAvatars, userProfiles } from "@/server/db/schema/profile";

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

export const profileModel = {
  // Mencari profil pengguna berdasarkan ID (menggabungkan `users` dan `user_profiles`)
  async findById(id: string): Promise<Profile | null> {
    const [profil] = await db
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
  },

  // Mengubah nama, foto, NIM, atau bio profil
  async update(id: string, data: ProfileChanges): Promise<Profile | null> {
    const adaUbahUser = data.name !== undefined || data.image !== undefined;
    const adaUbahDetail = data.nim !== undefined || data.bio !== undefined;

    if (adaUbahUser) {
      // Kolomnya ditulis satu per satu, bukan `.set(data)`. Dengan begitu kunci lain
      // yang ikut terkirim (misalnya `isSuperadmin` atau `email`) tidak pernah tersimpan.
      await db.update(users).set({ name: data.name, image: data.image }).where(eq(users.id, id));
    }

    if (adaUbahDetail) {
      const adaUser = await profileModel.findById(id);
      if (!adaUser) return null;

      const nimBaru = data.nim !== undefined ? data.nim : adaUser.nim;
      const bioBaru = data.bio !== undefined ? data.bio : adaUser.bio;

      await db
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

    return profileModel.findById(id);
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
