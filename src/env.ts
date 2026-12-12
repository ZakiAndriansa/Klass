import "server-only";
import { z } from "zod";

/**
 * Variabel lingkungan yang dipakai server.
 * Pemilik: Zaki. Menambah variabel baru berarti menambahkannya di sini DAN di `.env.example`.
 *
 * Kode lain tidak membaca `process.env` langsung, tetapi mengimpor `env` dari berkas ini,
 * supaya salah ketik atau nilai kosong ketahuan saat aplikasi mulai, bukan saat dipakai.
 */
const skemaEnv = z.object({
  // Diisi otomatis oleh Next.js: `development` saat `npm run dev`, `production` saat build dan start.
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  DATABASE_URL: z
    .string({ error: "DATABASE_URL belum diisi." })
    .startsWith("mysql://", "DATABASE_URL harus diawali mysql://"),
  NEXT_PUBLIC_APP_URL: z.url().default("http://localhost:3000"),

  // Login (Better Auth). Boleh kosong saat pengembangan; caranya di src/server/auth/README.md.
  BETTER_AUTH_SECRET: z.string().min(32).optional(),
  GOOGLE_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),

  // Notifikasi push (F10). Dibuat sekali per server dengan `npx web-push generate-vapid-keys`.
  // Tanpa dua kunci ini aplikasi tetap jalan, tetapi notifikasi tidak dikirim.
  // Mengganti kunci membuat semua langganan lama tidak berlaku lagi.
  VAPID_PUBLIC_KEY: z.string().min(1).optional(),
  VAPID_PRIVATE_KEY: z.string().min(1).optional(),
  // Kontak pemilik server untuk layanan push (URL https atau mailto:). Jangan https://localhost,
  // karena Safari menolaknya.
  VAPID_SUBJECT: z
    .string()
    .regex(/^(https:\/\/|mailto:)/, "VAPID_SUBJECT harus diawali https:// atau mailto:")
    .default("https://klass.my.id"),

  // Izin eksplisit untuk menjalankan `npm run db:seed` di lingkungan lokal.
  // Bawaannya tidak aktif; jangan pernah diisi di server (beta.klass.my.id dan klass.my.id).
  ALLOW_DEV_SEED: z.string().optional(),
});

const hasil = skemaEnv.safeParse(process.env);

if (!hasil.success) {
  const daftar = hasil.error.issues
    .map((isu) => `  ${isu.path.join(".")}: ${isu.message}`)
    .join("\n");
  throw new Error(
    `Variabel lingkungan tidak valid:\n${daftar}\n\nSalin .env.example menjadi .env lalu isi nilainya.`,
  );
}

export const env = hasil.data;

/**
 * `true` selama aplikasi tidak berjalan sebagai produksi.
 * Dipakai untuk fitur khusus pengembangan, misalnya akun contoh di `/dev/login`.
 */
export const modePengembangan = env.NODE_ENV !== "production";
