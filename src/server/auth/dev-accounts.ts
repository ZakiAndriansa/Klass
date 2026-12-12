import "server-only";
import { hashPassword } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";

import { db } from "@/server/db";
import { accounts, users } from "@/server/db/schema/auth";
import type { DevAccountDto } from "@/types/api/dev-auth";

import { getAuth } from "./config";

/**
 * Akun contoh untuk pengembangan. Pemilik: Zaki.
 *
 * Satu peran punya satu akun. Daftarnya ditulis langsung di sini (hardcode) supaya
 * semua anggota tim memakai akun yang sama dengan `id` yang sama di laptop masing-masing.
 * Karena `id`-nya tetap, data contoh tabel lain boleh merujuk ke `id` ini.
 *
 * Akun baru dimasukkan ke tabel `users` saat pertama kali dipakai masuk, lalu sesinya
 * dibuat Better Auth seperti login biasa. Tidak ada tabel atau kolom tambahan.
 *
 * CATATAN: peran admin kelas, PJ, dan anggota di sini baru berupa label. Akun ini
 * belum tergabung di kelas mana pun, karena belum ada data contoh untuk tabel
 * `class_members` dan `subclass_pj`. Sampai data contohnya dibuat, yang benar-benar
 * berbeda hanya superadmin (`users.is_superadmin`).
 */
export const DEV_ACCOUNTS: readonly DevAccountDto[] = [
  {
    id: "dev-superadmin",
    name: "Superadmin Contoh",
    email: "superadmin@klass.test",
    role: "superadmin",
    roleLabel: "Superadmin",
    description: "Mengurus website: menyetujui pengajuan kelas dan mengelola poster.",
    redirectTo: "/dashboard",
  },
  {
    id: "dev-admin-kelas",
    name: "Admin Kelas Contoh",
    email: "admin.kelas@klass.test",
    role: "class_admin",
    roleLabel: "Admin kelas",
    description: "Mengatur satu kelas: tema, subkelas, PJ, serta kick dan ban anggota.",
    redirectTo: "/classes",
  },
  {
    id: "dev-pj",
    name: "PJ Contoh",
    email: "pj@klass.test",
    role: "subclass_pj",
    roleLabel: "PJ subkelas",
    description: "Mengisi materi, jadwal, dan tugas di subkelas yang dipegangnya.",
    redirectTo: "/classes",
  },
  {
    id: "dev-anggota",
    name: "Anggota Contoh",
    email: "anggota@klass.test",
    role: "member",
    roleLabel: "Anggota",
    description: "Sudah bergabung di kelas: melihat materi, jadwal, dan tugas.",
    redirectTo: "/classes",
  },
  {
    id: "dev-pengguna",
    name: "Pengguna Baru Contoh",
    email: "pengguna@klass.test",
    role: "user",
    roleLabel: "Pengguna baru",
    description: "Sudah punya akun tetapi belum bergabung di kelas mana pun.",
    redirectTo: "/dashboard",
  },
];

/**
 * Kata sandi bersama semua akun contoh. Sengaja ditulis di kode: akun ini hanya
 * hidup saat pengembangan, dan login kata sandi dimatikan di produksi
 * (`emailAndPassword` di `config.ts`). Pengguna tidak pernah mengetiknya;
 * halaman `/dev/login` cukup diklik.
 */
const DEV_PASSWORD = "klass-akun-contoh";

export function findDevAccount(id: string): DevAccountDto | undefined {
  return DEV_ACCOUNTS.find((akun) => akun.id === id);
}

/**
 * Memastikan baris `users` dan `accounts` milik akun contoh tersedia tanpa
 * menimpa data yang sudah diubah. Aman dipanggil berulang kali.
 */
async function prepareDevAccount(akun: DevAccountDto): Promise<void> {
  const accountRowId = `${akun.id}-akun`;
  const [adaUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, akun.id))
    .limit(1);
  const [adaAkun] = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(eq(accounts.id, accountRowId))
    .limit(1);

  if (adaUser && adaAkun) return;

  const kataSandi = adaAkun ? null : await hashPassword(DEV_PASSWORD);

  await db.transaction(async (tx) => {
    if (!adaUser) {
      await tx.insert(users).values({
        id: akun.id,
        name: akun.name,
        email: akun.email,
        emailVerified: true,
        isSuperadmin: akun.role === "superadmin",
      });
    }

    if (!adaAkun && kataSandi) {
      // Better Auth menyimpan kata sandi di tabel `accounts` dengan penyedia `credential`.
      await tx.insert(accounts).values({
        id: accountRowId,
        userId: akun.id,
        accountId: akun.id,
        providerId: "credential",
        password: kataSandi,
      });
    }
  });
}

/** Menyiapkan seluruh akun contoh ke database secara idempoten. */
export async function prepareDevAccounts(): Promise<void> {
  for (const akun of DEV_ACCOUNTS) {
    await prepareDevAccount(akun);
  }
}

/** Masuk sebagai akun contoh: membuat sesi dan memasang cookie-nya. */
export async function signInDevAccount(akun: DevAccountDto): Promise<void> {
  await prepareDevAccount(akun);

  await getAuth().api.signInEmail({
    body: { email: akun.email, password: DEV_PASSWORD },
    headers: await headers(),
  });
}
