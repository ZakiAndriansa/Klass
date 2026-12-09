import Link from "next/link";
import { ArrowUpRight, CalendarDays, ClipboardCheck, FileText } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Satu map kelas di landing, selalu dalam keadaan terbuka supaya tiga berkas
 * di dalamnya (Materi, Tugas, Jadwal) langsung terbaca dan bisa diklik tanpa
 * perlu membuka tutup map terlebih dahulu.
 *
 * Struktur tiga lapis tetap dipertahankan seperti folder fisik:
 *   1. punggung map bertab (belakang)
 *   2. tiga lembar berkas yang mengipas rapi (tengah)
 *   3. tutup depan berlabel + tombol buka kelas (depan)
 */
const ikonBerkas = {
  Materi: FileText,
  Tugas: ClipboardCheck,
  Jadwal: CalendarDays,
} as const;

export type JenisBerkas = keyof typeof ikonBerkas;

export type BerkasKelas = {
  jenis: JenisBerkas;
  judul: string;
  meta: string;
  href: string;
};

export type KelasPilihan = {
  nomor: string;
  kode: string;
  anggota: number;
  judul: string;
  deskripsi: string;
  warna: "manila" | "lilac" | "green";
  href?: string;
  berkas: BerkasKelas[];
};

export function FolderKelas({
  kelas,
  tujuanDefault = "/classes",
}: {
  kelas: KelasPilihan;
  tujuanDefault?: string;
}) {
  const { kode, anggota, judul, deskripsi, warna, berkas, href } = kelas;
  const tujuanKelas = href ?? tujuanDefault;

  return (
    <li className="folder-kelas">
      <article
        className={cn("folder-kelas__map", warna !== "manila" && `folder-kelas__map--${warna}`)}
      >
        <span className="folder-kelas__punggung" aria-hidden="true" />

        <div className="folder-kelas__panel">
          {berkas.map((item, urutan) => {
            const Ikon = ikonBerkas[item.jenis];
            const tujuanBerkas = item.href || tujuanKelas;

            return (
              <Link
                key={`${item.jenis}-${item.judul}`}
                href={tujuanBerkas}
                className={cn("berkas-kelas", `berkas-kelas--${item.jenis.toLowerCase()}`)}
                style={{ "--berkas-urutan": urutan } as React.CSSProperties}
                aria-label={`${item.jenis}: ${item.judul} — buka kelas`}
              >
                <span className="berkas-kelas__kepala">
                  <span className="berkas-kelas__judul">{item.judul}</span>
                  <span className="berkas-kelas__meta">{item.meta}</span>
                </span>

                <span className="berkas-kelas__badan">
                  <span className="berkas-kelas__jenis">
                    <Ikon size={11} strokeWidth={2.4} aria-hidden="true" />
                    {item.jenis}
                  </span>

                  <span className="berkas-kelas__garis" aria-hidden="true">
                    <span />
                    <span />
                  </span>
                </span>

                <ArrowUpRight
                  className="berkas-kelas__panah"
                  size={14}
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </Link>
            );
          })}
        </div>

        <div className="folder-kelas__depan">
          <div className="folder-kelas__label">
            <h3 className="folder-kelas__judul">{judul}</h3>
            <p className="folder-kelas__meta">
              {kode} · {anggota} anggota
            </p>
          </div>

          <Link
            href={tujuanKelas}
            className="folder-kelas__kendali"
            aria-label={`Buka kelas ${judul}`}
          >
            <ArrowUpRight size={17} strokeWidth={2.4} aria-hidden="true" />
          </Link>
        </div>
      </article>

      <p className="sr-only">{deskripsi}</p>
    </li>
  );
}
