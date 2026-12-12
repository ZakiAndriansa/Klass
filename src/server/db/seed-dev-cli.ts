import { loadEnvConfig } from "@next/env";

// Muat `.env` sebelum mengimpor modul server agar validasi `@/env` terbaca lengkap.
loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");

async function main() {
  const { seedDevData } = await import("./seed-dev");
  const ringkasan = await seedDevData();

  console.log(
    `[db:seed] Selesai: ${ringkasan.accountsPrepared} akun contoh, kelas "${ringkasan.classId}" (kode: ${ringkasan.inviteCode ?? "-"}), subkelas: ${ringkasan.subclassIds.join(", ")}.`,
  );
  process.exit(0);
}

main().catch((galat: unknown) => {
  console.error("[db:seed] Gagal mengisi data contoh:", galat);
  process.exit(1);
});
