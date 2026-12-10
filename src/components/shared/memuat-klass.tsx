import { cn } from "@/lib/utils";

import { StatusLambat } from "./status-lambat";

/**
 * Penanda memuat seragam untuk seluruh aplikasi Klass.
 *
 * Menampilkan aset animasi pra-render `public/logo/klass-loading.webp`
 * (logo map Klass berputar mulus, diekspor dari generator HTML + JS terpisah)
 * tanpa beban animasi JS/CSS di halaman. Pada perangkat dengan preferensi
 * `prefers-reduced-motion: reduce`, otomatis menampilkan lambang statis.
 */
export function MemuatKlass({
  label = "Memuat data…",
  catatan,
  penuh = false,
  padat = false,
  className,
}: {
  /** Teks status utama di bawah logo berputar. */
  label?: string;
  /** Penjelasan singkat tambahan (opsional). */
  catatan?: string;
  /** Mengisi tinggi layar penuh (mis. `loading.tsx` tingkat rute). */
  penuh?: boolean;
  /** Ukuran lebih ringkas untuk panel atau bagian kecil. */
  padat?: boolean;
  className?: string;
}) {
  const ukuran = padat ? 72 : 104;

  return (
    <div
      className={cn(
        "memuat-klass",
        penuh && "memuat-klass--penuh",
        padat && "memuat-klass--padat",
        className,
      )}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="memuat-klass__wadah">
        <div className="memuat-klass__media" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo/klass-loading.webp"
            alt=""
            width={ukuran}
            height={ukuran}
            className="memuat-klass__animasi"
            decoding="async"
            fetchPriority="high"
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo/klass-mark.svg"
            alt=""
            width={ukuran}
            height={Math.round((ukuran * 663) / 849)}
            className="memuat-klass__statis"
          />
        </div>

        <p className="memuat-klass__label">{label}</p>
        <StatusLambat catatanAwal={catatan} />
      </div>
    </div>
  );
}
