import { describe, expect, it, vi } from "vitest";

import {
  assertSafeTestDatabaseUrl,
  extractTestDatabaseName,
  resolveTestDatabaseUrl,
} from "./test-db-safety";

describe("pengaman URL pengujian database", () => {
  it("mengambil nama database dari URL MySQL yang valid", () => {
    expect(extractTestDatabaseName("mysql://klass:klass_dev@localhost:3309/klass_pr_test")).toBe(
      "klass_pr_test",
    );
    expect(extractTestDatabaseName("mysql://root@127.0.0.1:3306/db_uji?timezone=Z")).toBe("db_uji");
    expect(extractTestDatabaseName("  mysql://klass:klass_dev@db:3306/KLASS_TEST  ")).toBe(
      "KLASS_TEST",
    );
  });

  it("menerima database yang namanya mengandung uji atau test (case-insensitive)", () => {
    expect(assertSafeTestDatabaseUrl("mysql://klass:klass_dev@localhost:3309/klass_test")).toBe(
      "mysql://klass:klass_dev@localhost:3309/klass_test",
    );
    expect(assertSafeTestDatabaseUrl("mysql://klass:klass_dev@localhost:3309/klass_pr_test")).toBe(
      "mysql://klass:klass_dev@localhost:3309/klass_pr_test",
    );
    expect(assertSafeTestDatabaseUrl("mysql://root@127.0.0.1:3306/klass_uji")).toBe(
      "mysql://root@127.0.0.1:3306/klass_uji",
    );
    expect(assertSafeTestDatabaseUrl("mysql://user:pass@db:3306/uji_integrasi?ssl=false")).toBe(
      "mysql://user:pass@db:3306/uji_integrasi?ssl=false",
    );
    expect(assertSafeTestDatabaseUrl("  mysql://localhost:3307/KLASS_TEST  ")).toBe(
      "mysql://localhost:3307/KLASS_TEST",
    );
  });

  it("menolak URL kosong, tidak valid, non-MySQL, atau tanpa nama database", () => {
    expect(() => assertSafeTestDatabaseUrl(undefined)).toThrow("wajib diisi");
    expect(() => assertSafeTestDatabaseUrl("")).toThrow("wajib diisi");
    expect(() => assertSafeTestDatabaseUrl("   ")).toThrow("wajib diisi");
    expect(() => assertSafeTestDatabaseUrl("bukan-url")).toThrow("tidak valid");
    expect(() => assertSafeTestDatabaseUrl("postgres://localhost:5432/klass_test")).toThrow(
      "protokol mysql://",
    );
    expect(() => assertSafeTestDatabaseUrl("mysql://localhost:3307")).toThrow(
      "mencantumkan nama database uji",
    );
    expect(() => assertSafeTestDatabaseUrl("mysql://localhost:3307/")).toThrow(
      "mencantumkan nama database uji",
    );
    expect(() => assertSafeTestDatabaseUrl("mysql://localhost:3307/?timezone=Z")).toThrow(
      "mencantumkan nama database uji",
    );
    expect(() => assertSafeTestDatabaseUrl("mysql://localhost:3307/klass/test")).toThrow(
      "path nama database yang tidak valid",
    );
    expect(() => assertSafeTestDatabaseUrl("mysql://localhost:3307/%E0%A4%A")).toThrow(
      "tidak valid",
    );
  });

  it("menolak database aplikasi asli atau non-uji yang tidak mengandung uji atau test", () => {
    expect(() => assertSafeTestDatabaseUrl("mysql://klass:klass_dev@localhost:3307/klass")).toThrow(
      'nama database "klass"',
    );
    expect(() => assertSafeTestDatabaseUrl("mysql://root@localhost:3306/klass_dev")).toThrow(
      'nama database "klass_dev"',
    );
    expect(() => assertSafeTestDatabaseUrl("mysql://user:pass@db:3306/production")).toThrow(
      'nama database "production"',
    );
  });

  it("resolveTestDatabaseUrl mengembalikan placeholder saat undefined dan memvalidasi nilai selain undefined", () => {
    expect(resolveTestDatabaseUrl(undefined)).toBe("mysql://localhost/klass_test_skipped");
    expect(resolveTestDatabaseUrl("mysql://klass:klass_dev@localhost:3309/klass_pr_test")).toBe(
      "mysql://klass:klass_dev@localhost:3309/klass_pr_test",
    );
    expect(() => resolveTestDatabaseUrl("")).toThrow("wajib diisi");
    expect(() => resolveTestDatabaseUrl("mysql://klass:klass_dev@localhost:3307/klass")).toThrow(
      'nama database "klass"',
    );
  });

  it("mencegah pemanggilan fungsi penghapusan data ketika URL menunjuk database aplikasi asli", async () => {
    const hapusTabelTiruan = vi.fn(async () => {});

    async function bersihkanDataTerlindung(testDbUrl: string | undefined) {
      assertSafeTestDatabaseUrl(testDbUrl);
      await hapusTabelTiruan();
    }

    await expect(
      bersihkanDataTerlindung("mysql://klass:klass_dev@localhost:3307/klass"),
    ).rejects.toThrow('nama database "klass"');
    await expect(bersihkanDataTerlindung(undefined)).rejects.toThrow("wajib diisi");
    expect(hapusTabelTiruan).toHaveBeenCalledTimes(0);

    await expect(
      bersihkanDataTerlindung("mysql://klass:klass_dev@localhost:3309/klass_pr_test"),
    ).resolves.toBeUndefined();
    expect(hapusTabelTiruan).toHaveBeenCalledTimes(1);
  });
});
