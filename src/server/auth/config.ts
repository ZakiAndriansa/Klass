import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";

import { env, modePengembangan } from "@/env";
import { db } from "@/server/db";
import * as skemaAuth from "@/server/db/schema/auth";

/**
 * Konfigurasi login (Better Auth). Pemilik: Zaki.
 *
 * STATUS: alur login Google sudah tersambung (`/api/auth/*` dan tombol di `/login`),
 * tetapi baru aktif setelah `GOOGLE_CLIENT_ID` dan `GOOGLE_CLIENT_SECRET` diisi di `.env`
 * (caranya ada di `README.md` folder ini). Sebelum itu, saat pengembangan, masuknya
 * lewat akun contoh di `/dev/login` (lihat `dev-accounts.ts`).
 *
 * Konfigurasi ini dan `src/server/db/schema/auth.ts` adalah satu pasang. Mengubah
 * `additionalFields`, `usePlural`, atau menambah plugin berarti skema harus dibuat ulang
 * dan dibuatkan migrasi baru.
 *
 * Folder ini satu-satunya di luar `src/server/models` yang boleh mengimpor `db`,
 * karena Better Auth membaca dan menulis tabelnya sendiri.
 */

// Login Google baru aktif setelah dua kredensialnya diisi di `.env`.
const google =
  env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
    ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET }
    : undefined;

function createAuth() {
  return betterAuth({
    baseURL: env.NEXT_PUBLIC_APP_URL,
    secret: env.BETTER_AUTH_SECRET,

    database: drizzleAdapter(db, {
      provider: "mysql",
      // Nama tabel jamak (`users`, bukan `user`) supaya seragam dengan tabel lain.
      usePlural: true,
      schema: skemaAuth,
    }),

    user: {
      additionalFields: {
        isSuperadmin: {
          type: "boolean",
          required: true,
          defaultValue: false,
          // `input: false` berarti nilai ini tidak pernah diterima dari pengguna,
          // baik saat mendaftar maupun saat mengubah profil.
          input: false,
        },
      },
    },

    // Login email dan kata sandi HANYA untuk akun contoh saat pengembangan (`dev-accounts.ts`).
    // Di produksi fitur ini mati, sehingga satu-satunya cara masuk adalah Google.
    emailAndPassword: { enabled: modePengembangan },

    socialProviders: google ? { google } : {},

    // Profil diubah lewat `PATCH /api/v1/profile`, yang memvalidasi nama dan foto.
    // Alamat bawaan Better Auth ini ditutup supaya validasi itu tidak bisa dilewati,
    // dan email tidak bisa diganti karena undangan admin dicocokkan dengan email.
    disabledPaths: ["/update-user", "/change-email"],

    // Harus menjadi plugin terakhir: membuat cookie sesi bisa dipasang dari Server Action.
    plugins: [nextCookies()],
  });
}

type Auth = ReturnType<typeof createAuth>;

let cachedAuth: Auth | undefined;

/**
 * Better Auth yang sudah dikonfigurasi.
 *
 * Dibuat saat pertama kali dipakai, bukan saat berkas ini dimuat. Dengan begitu
 * `npm run build` tidak ikut menyalakan Better Auth, yang di mode produksi
 * menolak berjalan tanpa `BETTER_AUTH_SECRET`.
 */
export function getAuth(): Auth {
  cachedAuth ??= createAuth();
  return cachedAuth;
}

/**
 * Menjalankan permintaan ke `/api/auth/*` (login Google dan callback-nya).
 * Hanya dipakai `src/app/api/auth/[...all]/route.ts`.
 */
export function authHandler(req: Request): Promise<Response> {
  return getAuth().handler(req);
}

/** Bentuk sesi dan pengguna yang dikembalikan Better Auth, termasuk `isSuperadmin`. */
export type Session = Auth["$Infer"]["Session"];
