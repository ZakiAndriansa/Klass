import Link from "next/link";
import { Archive, CalendarDays, ChevronRight, Globe, Lock, Users } from "lucide-react";

import { formatTanggal, gayaTemaKelas } from "./bantuan";
import type { KelasSayaItem } from "./tipe";

/**
 * Kartu folder kelas di halaman `/classes`.
 *
 * Jika kelas memiliki tema F6 (`kelas.style`), pita warna, aksen, dan logo
 * memakai tema tersebut; jika belum diatur, kembali ke 4 aksen bawaan Klass.
 */
export function KartuKelas({ kelas }: { kelas: KelasSayaItem }) {
  const diarsipkan = kelas.status === "archived";
  const labelPeran =
    kelas.role === "admin" ? "Admin kelas" : kelas.role === "member" ? "Anggota" : "Superadmin";

  return (
    <Link
      href={`/classes/${kelas.id}`}
      className={`kelas-kartu kelas-aksen--${kelas.warna}`}
      style={gayaTemaKelas(kelas.style)}
    >
      <span className="kelas-kartu__pita" aria-hidden="true" />

      <div className="kelas-kartu__atas">
        <span className="kelas-kartu__jenis">
          {kelas.isListed ? (
            <>
              <Globe size={15} aria-hidden="true" />
              Kelas terdaftar
            </>
          ) : (
            <>
              <Lock size={15} aria-hidden="true" />
              Kelas privat
            </>
          )}
        </span>
        <span className="kelas-kartu__peran">{labelPeran}</span>
      </div>

      <div className="kelas-kartu__identitas">
        {kelas.style?.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={kelas.style.logoUrl}
            alt=""
            className="kelas-kartu__logo"
          />
        ) : null}
        <h2 className="kelas-kartu__judul">{kelas.name}</h2>
      </div>

      <ul className="kelas-kartu__meta">
        <li>
          <CalendarDays size={14} aria-hidden="true" />
          Dibuat {formatTanggal(kelas.createdAt)}
        </li>
        {kelas.memberLimit !== null ? (
          <li>
            <Users size={14} aria-hidden="true" />
            Batas {kelas.memberLimit} anggota
          </li>
        ) : null}
        {diarsipkan ? (
          <li>
            <Archive size={14} aria-hidden="true" />
            Diarsipkan (hanya baca)
          </li>
        ) : null}
      </ul>

      <div className="kelas-kartu__kaki">
        <span
          className={`kelas-lencana ${
            diarsipkan
              ? "kelas-lencana--netral"
              : kelas.style
                ? "kelas-lencana--tema"
                : "kelas-lencana--kuning"
          }`}
        >
          {diarsipkan ? "Diarsipkan" : "Aktif"}
        </span>
        <span className="kelas-kartu__buka">
          Buka
          <ChevronRight size={15} aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}
