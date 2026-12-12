import "server-only";

const SKIPPED_TEST_DATABASE_URL = "mysql://localhost/klass_test_skipped";

/**
 * Membaca nama database dari URL koneksi pengujian.
 * Menolak URL kosong, tidak valid, non-MySQL, atau yang tidak mencantumkan nama database.
 */
export function extractTestDatabaseName(databaseUrl: string): string {
  const trimmed = databaseUrl.trim();
  if (trimmed === "") {
    throw new Error(
      "TEST_DATABASE_URL wajib diisi untuk menjalankan pengujian integrasi database.",
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(
      "TEST_DATABASE_URL tidak valid. Gunakan format mysql://pengguna:sandi@host:port/nama_db_uji.",
    );
  }

  if (parsed.protocol !== "mysql:") {
    throw new Error("TEST_DATABASE_URL harus memakai protokol mysql://.");
  }

  const rawPath = parsed.pathname.startsWith("/") ? parsed.pathname.slice(1) : parsed.pathname;
  if (rawPath === "") {
    throw new Error("TEST_DATABASE_URL harus mencantumkan nama database uji.");
  }

  if (rawPath.includes("/")) {
    throw new Error("TEST_DATABASE_URL memuat path nama database yang tidak valid.");
  }

  let databaseName: string;
  try {
    databaseName = decodeURIComponent(rawPath).trim();
  } catch {
    throw new Error(
      "TEST_DATABASE_URL tidak valid. Gunakan format mysql://pengguna:sandi@host:port/nama_db_uji.",
    );
  }

  if (databaseName === "") {
    throw new Error("TEST_DATABASE_URL harus mencantumkan nama database uji.");
  }

  return databaseName;
}

/**
 * Memastikan `TEST_DATABASE_URL` hanya menunjuk ke database uji/test agar operasi
 * migrasi dan pembersihan data tidak pernah menyentuh database aplikasi atau produksi.
 */
export function assertSafeTestDatabaseUrl(databaseUrl: string | undefined): string {
  if (typeof databaseUrl !== "string" || databaseUrl.trim() === "") {
    throw new Error(
      "TEST_DATABASE_URL wajib diisi untuk menjalankan pengujian integrasi database.",
    );
  }

  const databaseName = extractTestDatabaseName(databaseUrl);
  const lowerName = databaseName.toLowerCase();

  if (!lowerName.includes("uji") && !lowerName.includes("test")) {
    throw new Error(
      `Pengujian database ditolak: nama database "${databaseName}" pada TEST_DATABASE_URL harus mengandung kata "uji" atau "test" agar tidak menghapus data aplikasi.`,
    );
  }

  return databaseUrl.trim();
}

/**
 * Mengembalikan URL pengganti saat `TEST_DATABASE_URL` belum disetel (suite dilewati),
 * atau memvalidasi URL secara ketat bila variabel tersebut diisi.
 */
export function resolveTestDatabaseUrl(databaseUrl: string | undefined): string {
  if (databaseUrl === undefined) {
    return SKIPPED_TEST_DATABASE_URL;
  }

  return assertSafeTestDatabaseUrl(databaseUrl);
}
