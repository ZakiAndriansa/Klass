"use client";

import { useEffect, useId, useRef, useState } from "react";

import { cn } from "@/lib/utils";

const DURASI_KONFIRMASI_MS = 3_500;

/**
 * Dialog memakai elemen <dialog> asli, jadi focus trap, Escape, dan
 * pengembalian fokus ke tombol pemicu ditangani peramban.
 *
 * Perlindungan tutup tidak sengaja: klik di area backdrop (di luar modal)
 * pertama kali memunculkan notifikasi "Klik lagi untuk menutup" di bagian bawah
 * modal selama 3,5 detik; klik kedua barulah menutup dialog. Tombol `×` di
 * kanan atas tetap menutup langsung dalam sekali klik.
 *
 * Pemakaian: kendalikan lewat props `terbuka` dan `saatTutup`.
 */
type DialogProps = {
  terbuka: boolean;
  saatTutup: () => void;
  judul: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Default `true`: klik backdrop butuh dua kali klik agar modal tidak tertutup tidak sengaja. */
  konfirmasiSaatTutup?: boolean;
  className?: string;
};

export function Dialog({
  terbuka,
  saatTutup,
  judul,
  children,
  footer,
  konfirmasiSaatTutup = true,
  className,
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const timerKonfirmasiRef = useRef<number | null>(null);
  const [konfirmasiBackdrop, setKonfirmasiBackdrop] = useState(false);

  // Satu halaman bisa punya lebih dari satu dialog (mis. antrean + panel tolak).
  // Tanpa id unik, `aria-labelledby` menunjuk judul dialog yang salah.
  const idJudul = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (terbuka && !dialog.open) {
      dialog.showModal();
    } else if (!terbuka && dialog.open) {
      dialog.close();
    }
  }, [terbuka]);

  useEffect(() => {
    return () => {
      if (timerKonfirmasiRef.current !== null) {
        window.clearTimeout(timerKonfirmasiRef.current);
      }
    };
  }, []);

  function resetKonfirmasi() {
    if (timerKonfirmasiRef.current !== null) {
      window.clearTimeout(timerKonfirmasiRef.current);
      timerKonfirmasiRef.current = null;
    }
    setKonfirmasiBackdrop(false);
  }

  function tutupLangsung() {
    resetKonfirmasi();
    saatTutup();
  }

  function tanganiKlikBackdrop() {
    if (!konfirmasiSaatTutup || konfirmasiBackdrop) {
      tutupLangsung();
      return;
    }

    setKonfirmasiBackdrop(true);

    if (timerKonfirmasiRef.current !== null) {
      window.clearTimeout(timerKonfirmasiRef.current);
    }
    timerKonfirmasiRef.current = window.setTimeout(() => {
      timerKonfirmasiRef.current = null;
      setKonfirmasiBackdrop(false);
    }, DURASI_KONFIRMASI_MS);
  }

  const tampilKonfirmasi = terbuka && konfirmasiBackdrop;

  return (
    <dialog
      ref={dialogRef}
      className={cn("modal", className)}
      aria-labelledby={idJudul}
      onClose={() => {
        resetKonfirmasi();
        saatTutup();
      }}
      onCancel={(e) => {
        e.preventDefault();
        tutupLangsung();
      }}
      onClick={(e) => {
        // Klik tepat pada <dialog> berarti di area backdrop, bukan isi sheet.
        if (e.target === dialogRef.current) tanganiKlikBackdrop();
      }}
    >
      <div className="modal__sheet">
        <div className="modal__header">
          <h3 className="modal__title" id={idJudul}>
            {judul}
          </h3>
          <button
            type="button"
            className="modal__close"
            aria-label="Tutup dialog"
            onClick={tutupLangsung}
          >
            &times;
          </button>
        </div>
        <div className="modal__body">{children}</div>
        {footer ? <div className="modal__footer">{footer}</div> : null}
        {tampilKonfirmasi ? (
          <div className="modal__peringatan-tutup" role="status" aria-live="polite">
            Klik lagi di luar modal untuk menutup
          </div>
        ) : null}
      </div>
    </dialog>
  );
}
