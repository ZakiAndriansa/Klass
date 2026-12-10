"use client";

import { useEffect, useId, useRef, useState } from "react";

import { cn } from "@/lib/utils";

const DURASI_KONFIRMASI_MS = 3_500;

/**
 * Dialog memakai elemen <dialog> asli, jadi focus trap, Escape, dan
 * pengembalian fokus ke tombol pemicu ditangani peramban.
 *
 * Perlindungan tutup tidak sengaja: klik backdrop, tombol `×`, atau tekan `Esc`
 * pertama kali memunculkan notifikasi "Klik lagi untuk menutup" selama 3,5 detik;
 * klik/tekan kedua barulah menutup dialog.
 *
 * Pemakaian: kendalikan lewat props `terbuka` dan `saatTutup`.
 */
type DialogProps = {
  terbuka: boolean;
  saatTutup: () => void;
  judul: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Default `true`: butuh dua kali klik/Esc untuk mencegah modal tertutup tidak sengaja. */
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
  const [pesanKonfirmasi, setPesanKonfirmasi] = useState<string | null>(null);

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
    setPesanKonfirmasi(null);
  }

  function mintaTutup(sumber: "klik" | "esc") {
    if (!konfirmasiSaatTutup) {
      resetKonfirmasi();
      saatTutup();
      return;
    }

    if (pesanKonfirmasi !== null) {
      resetKonfirmasi();
      saatTutup();
      return;
    }

    setPesanKonfirmasi(
      sumber === "esc" ? "Tekan Esc atau klik lagi untuk menutup" : "Klik lagi untuk menutup",
    );

    if (timerKonfirmasiRef.current !== null) {
      window.clearTimeout(timerKonfirmasiRef.current);
    }
    timerKonfirmasiRef.current = window.setTimeout(() => {
      timerKonfirmasiRef.current = null;
      setPesanKonfirmasi(null);
    }, DURASI_KONFIRMASI_MS);
  }

  const tampilKonfirmasi = terbuka && pesanKonfirmasi !== null;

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
        mintaTutup("esc");
      }}
      onClick={(e) => {
        // Klik tepat pada <dialog> berarti di area backdrop, bukan isi sheet.
        if (e.target === dialogRef.current) mintaTutup("klik");
      }}
    >
      <div className="modal__sheet">
        {tampilKonfirmasi ? (
          <div className="modal__peringatan-tutup" role="status" aria-live="polite">
            {pesanKonfirmasi}
          </div>
        ) : null}

        <div className="modal__header">
          <h3 className="modal__title" id={idJudul}>
            {judul}
          </h3>
          <button
            type="button"
            className={cn("modal__close", tampilKonfirmasi && "is-konfirmasi")}
            aria-label={tampilKonfirmasi ? "Klik lagi untuk menutup dialog" : "Tutup dialog"}
            title={tampilKonfirmasi ? "Klik lagi untuk menutup" : "Tutup"}
            onClick={() => mintaTutup("klik")}
          >
            &times;
          </button>
        </div>
        <div className="modal__body">{children}</div>
        {footer ? <div className="modal__footer">{footer}</div> : null}
      </div>
    </dialog>
  );
}
