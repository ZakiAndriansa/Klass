import Link from "next/link";
import { AlertTriangle, ArrowRight, FileText, FolderOpen, Megaphone } from "lucide-react";

import { cn } from "@/lib/utils";

import type { KabarMeja, KelasMeja, Perhatian } from "./tipe";

/**
 * "Perlu perhatian": tugas yang tenggatnya dekat atau sudah lewat.
 */
export function PerluPerhatian({ item }: { item: Perhatian[] }) {
  if (item.length === 0) return null;

  const lewat = item.filter((baris) => baris.lewat).length;

  return (
    <aside className="meja-note" aria-labelledby="meja-perhatian">
      <span className="meja-note__selotip" aria-hidden="true" />

      <h2 className="meja-note__judul" id="meja-perhatian">
        <AlertTriangle size={14} strokeWidth={2.4} aria-hidden="true" />
        Perlu perhatian
      </h2>

      <p className="meja-note__rekap">
        <strong>{item.length}</strong> tenggat dekat
        {lewat > 0 ? (
          <>
            , <strong>{lewat}</strong> sudah lewat
          </>
        ) : null}
      </p>

      <ul className="meja-note__daftar">
        {item.map((baris) => (
          <li key={baris.id}>
            <Link className="meja-note__baris" href={baris.href}>
              <span className={`meja-titik meja-warna--${baris.warna}`} aria-hidden="true" />
              <span className="meja-note__teks">
                <span className="meja-note__nama">{baris.judul}</span>
                <span className="meja-note__meta">
                  {baris.kelas} · {baris.tenggat}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </aside>
  );
}

/**
 * Tab map kelas yang diikuti.
 */
export function TabMapKelas({ kelas, total }: { kelas: KelasMeja[]; total: number }) {
  if (kelas.length === 0) return null;

  return (
    <section className="meja-panel" aria-labelledby="meja-kelas">
      <div className="meja-panel__kepala">
        <h2 className="meja-panel__judul" id="meja-kelas">
          <FolderOpen size={16} strokeWidth={2.2} aria-hidden="true" />
          Kelasmu
        </h2>
        {total > kelas.length ? (
          <Link className="meja-panel__tautan" href="/classes">
            Lihat semua
            <ArrowRight size={13} aria-hidden="true" />
          </Link>
        ) : null}
      </div>

      <ul className="meja-map">
        {kelas.map((item) => (
          <li key={item.id}>
            <Link className={cn("meja-map__tab", `meja-warna--${item.warna}`)} href={item.href}>
              <span className="meja-map__nama">{item.nama}</span>
              <span className="meja-map__peran">{item.peran}</span>
              {item.baru > 0 ? (
                <span className="meja-map__baru">
                  {item.baru}
                  <span className="sr-only"> item baru</span>
                </span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Kabar lintas kelas: materi terbaru lintas kelas yang diikuti.
 */
export function KabarKelas({ item }: { item: KabarMeja[] }) {
  if (item.length === 0) return null;

  return (
    <section className="meja-panel" aria-labelledby="meja-kabar">
      <div className="meja-panel__kepala">
        <h2 className="meja-panel__judul" id="meja-kabar">
          <Megaphone size={16} strokeWidth={2.2} aria-hidden="true" />
          Kabar kelas
        </h2>
      </div>

      <ul className="meja-kabar">
        {item.map((baris) => (
          <li key={baris.id}>
            <Link className="meja-kabar__baris" href={baris.href}>
              <FileText
                size={13}
                strokeWidth={2.2}
                aria-hidden="true"
                className={`meja-kabar__ikon meja-warna--${baris.warna}`}
              />
              <span className="meja-kabar__teks">
                <span className="meja-kabar__judul">{baris.judul}</span>
                <span className="meja-kabar__meta">
                  {baris.kelas} · {baris.waktu}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
