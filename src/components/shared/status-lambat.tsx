"use client";

import { useEffect, useState } from "react";
import { RotateCw } from "lucide-react";

type TahapLambat = "normal" | "lambat" | "sangat-lambat";

const JEDA_LAMBAT_MS = 5_000;
const JEDA_SANGAT_LAMBAT_MS = 12_000;

/**
 * Pendamping client ringan untuk `MemuatKlass`.
 *
 * Menampilkan catatan kontekstual di awal, lalu secara bertahap menenangkan
 * pengguna bila koneksi sedang lambat (> 5 detik) dan menawarkan tombol muat
 * ulang bila proses terlalu lama (> 12 detik).
 */
export function StatusLambat({ catatanAwal }: { catatanAwal?: string }) {
  const [tahap, setTahap] = useState<TahapLambat>("normal");

  useEffect(() => {
    const pengingatLambat = window.setTimeout(() => {
      setTahap("lambat");
    }, JEDA_LAMBAT_MS);

    const pengingatSangatLambat = window.setTimeout(() => {
      setTahap("sangat-lambat");
    }, JEDA_SANGAT_LAMBAT_MS);

    return () => {
      window.clearTimeout(pengingatLambat);
      window.clearTimeout(pengingatSangatLambat);
    };
  }, []);

  const teks =
    tahap === "sangat-lambat"
      ? "Memuat terlalu lama. Periksa koneksi internetmu atau coba muat ulang."
      : tahap === "lambat"
        ? "Koneksi agak lambat — masih mencoba memuat data…"
        : catatanAwal;

  if (!teks && tahap === "normal") return null;

  return (
    <div className="memuat-klass__status-lambat">
      {teks ? <p className="memuat-klass__catatan">{teks}</p> : null}
      {tahap === "sangat-lambat" ? (
        <button
          type="button"
          className="memuat-klass__muat-ulang"
          onClick={() => window.location.reload()}
        >
          <RotateCw size={13} aria-hidden="true" />
          Muat ulang halaman
        </button>
      ) : null}
    </div>
  );
}
