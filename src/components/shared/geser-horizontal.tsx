"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

/**
 * Pembungkus daftar/navigasi mendatar (`overflow-x: auto`) dengan petunjuk
 * visual bahwa isi dapat digeser ke kiri/kanan.
 *
 * Menampilkan gradasi lembut dan tombol panah kecil di tepi yang masih punya
 * isi tersembunyi, lalu otomatis menghilang ketika guliran sudah mentok atau
 * saat seluruh isi muat di layar (mis. di desktop).
 */
export function GeserHorizontal({
  children,
  className,
  kelasIsi,
  ariaLabel,
  kunciAktif,
}: {
  children: React.ReactNode;
  className?: string;
  /** Kelas CSS pada elemen `<nav>` yang digulir. */
  kelasIsi?: string;
  ariaLabel?: string;
  /** Berubah saat tab aktif berganti agar tab aktif otomatis tergulir ke tampilan. */
  kunciAktif?: string;
}) {
  const jalurRef = useRef<HTMLElement>(null);
  const [bisaKiri, setBisaKiri] = useState(false);
  const [bisaKanan, setBisaKanan] = useState(false);

  useEffect(() => {
    const el = jalurRef.current;
    if (!el) return;

    function perbarui() {
      if (!el) return;
      const kiri = el.scrollLeft > 4;
      const kanan = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
      setBisaKiri(kiri);
      setBisaKanan(kanan);
    }

    const frame = window.requestAnimationFrame(perbarui);
    el.addEventListener("scroll", perbarui, { passive: true });
    window.addEventListener("resize", perbarui);

    const pengamat = typeof ResizeObserver !== "undefined" ? new ResizeObserver(perbarui) : null;
    pengamat?.observe(el);

    return () => {
      window.cancelAnimationFrame(frame);
      el.removeEventListener("scroll", perbarui);
      window.removeEventListener("resize", perbarui);
      pengamat?.disconnect();
    };
  }, []);

  useEffect(() => {
    const el = jalurRef.current;
    if (!el || !kunciAktif) return;

    const aktif = el.querySelector<HTMLElement>(".is-active");
    if (aktif && el.scrollWidth > el.clientWidth) {
      aktif.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }, [kunciAktif]);

  function geser(arah: -1 | 1) {
    const el = jalurRef.current;
    if (!el) return;
    el.scrollBy({ left: arah * 170, behavior: "smooth" });
  }

  return (
    <div
      className={cn(
        "geser-x",
        bisaKiri && "geser-x--kiri",
        bisaKanan && "geser-x--kanan",
        className,
      )}
    >
      <nav ref={jalurRef} className={cn("geser-x__jalur", kelasIsi)} aria-label={ariaLabel}>
        {children}
      </nav>

      {bisaKiri ? (
        <button
          type="button"
          className="geser-x__tombol geser-x__tombol--kiri"
          aria-label="Geser ke kiri"
          onClick={() => geser(-1)}
        >
          <ChevronLeft size={14} strokeWidth={2.6} aria-hidden="true" />
        </button>
      ) : null}

      {bisaKanan ? (
        <button
          type="button"
          className="geser-x__tombol geser-x__tombol--kanan"
          aria-label="Geser ke kanan"
          onClick={() => geser(1)}
        >
          <ChevronRight size={14} strokeWidth={2.6} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
