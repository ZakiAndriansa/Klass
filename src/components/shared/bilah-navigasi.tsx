"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * Bilah progres tipis (3px) di puncak layar saat perpindahan halaman internal.
 *
 * Memberi umpan balik instan begitu tautan diklik, lalu merampungkan diri
 * saat rute tujuan selesai dimuat. Manipulasi visual dilakukan langsung lewat
 * ref (`transform: scaleX(...)`) agar tidak memicu re-render React selama
 * transisi berjalan.
 */
export function BilahNavigasi() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const kunciRute = `${pathname}?${searchParams.toString()}`;

  const wadahRef = useRef<HTMLDivElement>(null);
  const isiRef = useRef<HTMLDivElement>(null);
  const sedangJalanRef = useRef(false);
  const nilaiRef = useRef(0);
  const timerTampilRef = useRef<number | null>(null);
  const timerMajuRef = useRef<number | null>(null);
  const timerTutupRef = useRef<number | null>(null);
  const timerBatasRef = useRef<number | null>(null);

  useEffect(() => {
    function bersihkanTimer() {
      if (timerTampilRef.current !== null) {
        window.clearTimeout(timerTampilRef.current);
        timerTampilRef.current = null;
      }
      if (timerMajuRef.current !== null) {
        window.clearInterval(timerMajuRef.current);
        timerMajuRef.current = null;
      }
      if (timerTutupRef.current !== null) {
        window.clearTimeout(timerTutupRef.current);
        timerTutupRef.current = null;
      }
      if (timerBatasRef.current !== null) {
        window.clearTimeout(timerBatasRef.current);
        timerBatasRef.current = null;
      }
    }

    function aturSkala(nilai: number) {
      nilaiRef.current = nilai;
      if (isiRef.current) {
        isiRef.current.style.transform = `scaleX(${nilai})`;
      }
    }

    function sembunyikan() {
      bersihkanTimer();
      sedangJalanRef.current = false;
      wadahRef.current?.classList.remove("is-aktif");
      timerTutupRef.current = window.setTimeout(() => {
        aturSkala(0);
      }, 220);
    }

    function mulai() {
      bersihkanTimer();
      sedangJalanRef.current = true;
      aturSkala(0.14);

      // Jeda 60ms agar perpindahan yang sudah di-prefetch tidak berkedip.
      timerTampilRef.current = window.setTimeout(() => {
        if (!sedangJalanRef.current) return;
        wadahRef.current?.classList.add("is-aktif");
        aturSkala(0.28);

        timerMajuRef.current = window.setInterval(() => {
          if (!sedangJalanRef.current) return;
          const sisa = 0.9 - nilaiRef.current;
          if (sisa <= 0.01) return;
          aturSkala(Math.min(0.9, nilaiRef.current + sisa * 0.22));
        }, 320);
      }, 60);

      // Pengaman bila navigasi dibatalkan oleh halaman tujuan.
      timerBatasRef.current = window.setTimeout(() => {
        if (sedangJalanRef.current) sembunyikan();
      }, 15_000);
    }

    function tanganiKlik(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target;
      if (!(target instanceof Element)) return;

      const tautan = target.closest("a[href]");
      if (!(tautan instanceof HTMLAnchorElement)) return;
      if (tautan.target && tautan.target !== "_self") return;
      if (tautan.hasAttribute("download")) return;

      const hrefMentah = tautan.getAttribute("href");
      if (!hrefMentah || hrefMentah.startsWith("#")) return;

      let tujuan: URL;
      try {
        tujuan = new URL(tautan.href, window.location.href);
      } catch {
        return;
      }

      if (tujuan.origin !== window.location.origin) return;
      if (
        tujuan.pathname === window.location.pathname &&
        tujuan.search === window.location.search
      ) {
        return;
      }

      mulai();
    }

    function tanganiPopState() {
      mulai();
    }

    document.addEventListener("click", tanganiKlik, true);
    window.addEventListener("popstate", tanganiPopState);

    return () => {
      document.removeEventListener("click", tanganiKlik, true);
      window.removeEventListener("popstate", tanganiPopState);
      bersihkanTimer();
    };
  }, []);

  // Selesaikan bilah progres setiap kali rute berhasil berpindah.
  useEffect(() => {
    if (!sedangJalanRef.current) return;

    if (timerTampilRef.current !== null) {
      window.clearTimeout(timerTampilRef.current);
      timerTampilRef.current = null;
    }
    if (timerMajuRef.current !== null) {
      window.clearInterval(timerMajuRef.current);
      timerMajuRef.current = null;
    }
    if (timerBatasRef.current !== null) {
      window.clearTimeout(timerBatasRef.current);
      timerBatasRef.current = null;
    }

    sedangJalanRef.current = false;

    const sedangTampil = wadahRef.current?.classList.contains("is-aktif");
    if (!sedangTampil) {
      nilaiRef.current = 0;
      if (isiRef.current) isiRef.current.style.transform = "scaleX(0)";
      return;
    }

    nilaiRef.current = 1;
    if (isiRef.current) isiRef.current.style.transform = "scaleX(1)";

    timerTutupRef.current = window.setTimeout(() => {
      wadahRef.current?.classList.remove("is-aktif");
      timerTutupRef.current = window.setTimeout(() => {
        nilaiRef.current = 0;
        if (isiRef.current) isiRef.current.style.transform = "scaleX(0)";
      }, 220);
    }, 140);
  }, [kunciRute]);

  return (
    <div ref={wadahRef} className="bilah-navigasi" aria-hidden="true">
      <div ref={isiRef} className="bilah-navigasi__isi" style={{ transform: "scaleX(0)" }} />
    </div>
  );
}
