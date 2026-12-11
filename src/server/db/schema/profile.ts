import { sql } from "drizzle-orm";
import {
  check,
  customType,
  int,
  mysqlTable,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/mysql-core";

import { users } from "./auth";

/** Isi foto profil pengguna (MEDIUMBLOB). Batas unggahan aplikasi 2 MB. */
const mediumblob = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "mediumblob";
  },
});

/**
 * Data tambahan profil pengguna (NIM dan bio/deskripsi).
 *
 * Dipisah dari tabel `users` agar skema `auth.ts` milik Better Auth tidak
 * diubah. Seluruh data di sini bisa diedit pengguna lewat `PATCH /api/v1/profile`,
 * sedangkan `users.email` tetap terkunci mengikuti akun login.
 */
export const userProfiles = mysqlTable(
  "user_profiles",
  {
    userId: varchar("user_id", { length: 36 })
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),

    nim: varchar("nim", { length: 40 }),

    bio: text("bio"),

    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  (table) => [check("user_profiles_bio_length_check", sql`CHAR_LENGTH(${table.bio}) <= 280`)],
);

/**
 * Foto profil unggahan manual pengguna.
 *
 * Dipisah dari tabel `users` agar skema `auth.ts` milik Better Auth tidak
 * diubah. Saat pengguna mendaftar lewat Google, `users.image` otomatis terisi
 * URL foto Google; saat pengguna mengunggah foto sendiri, berkasnya disimpan
 * di sini dan `users.image` diarahkan ke `/api/v1/users/{id}/avatar`.
 */
export const userAvatars = mysqlTable(
  "user_avatars",
  {
    userId: varchar("user_id", { length: 36 })
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),

    fileType: varchar("file_type", { length: 50 }).notNull(),

    fileSize: int("file_size").notNull(),

    fileData: mediumblob("file_data").notNull(),

    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  (table) => [
    check(
      "user_avatars_file_size_check",
      sql`${table.fileSize} > 0 AND ${table.fileSize} <= 2097152`,
    ),
  ],
);
