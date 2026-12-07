import Link from "next/link";
import { ArrowRight, CheckCircle2, Database, Layers, ShieldCheck } from "lucide-react";

import { cn } from "@/lib/utils";

import { AntreanPengajuan } from "./antrean-pengajuan";
import { KelolaPosterLoket } from "./kelola-poster-loket";
import { KelolaUndanganLoket } from "./kelola-undangan-loket";
import type { LoketData } from "./tipe";

/**
 * Loket superadmin: seluruh pekerjaan tingkat website di satu tempat:
 * - Antrean pengajuan kelas (`pending`), plus tab `active`, `rejected`, `archived` untuk moderasi
 * - Undangan admin kelas (`POST/DELETE /classes/{id}/admin-invites`)
 * - Poster papan informasi halaman utama (`POST/PATCH/DELETE/reorder /posters`)
 * - Kondisi situs (`checkHealth`)
 */
export function Loket({ data }: { data: LoketData }) {
  return (
    <div className="meja loket">
      <AntreanPengajuan
        pending={data.pending}
        aktif={data.aktif}
        ditolak={data.ditolak}
        diarsipkan={data.diarsipkan}
      />

      <div className="loket-bawah">
        <KelolaUndanganLoket undangan={data.undangan} kelasAktif={data.aktif} />

        <section className="loket-panel" aria-labelledby="loket-kondisi">
          <div className="meja-panel__kepala">
            <h2 className="meja-panel__judul" id="loket-kondisi">
              <ShieldCheck size={16} strokeWidth={2.2} aria-hidden="true" />
              Kondisi situs
            </h2>
          </div>

          <ul className="loket-kondisi">
            <li
              className={cn(
                "loket-kondisi__baris",
                !data.kondisi.databaseSehat && "is-gagal",
              )}
            >
              <Database size={14} strokeWidth={2.2} aria-hidden="true" />
              <span className="loket-kondisi__teks">
                Database {data.kondisi.databaseSehat ? "terhubung" : "terputus"}
                <span className="loket-kondisi__sub">pemeriksaan langsung dari server</span>
              </span>
            </li>
            <li className="loket-kondisi__baris">
              <Layers size={14} strokeWidth={2.2} aria-hidden="true" />
              <span className="loket-kondisi__teks">
                {data.kondisi.kelasAktif} kelas aktif
                <span className="loket-kondisi__sub">
                  {data.kondisi.undanganMenunggu} undangan admin menunggu
                </span>
              </span>
            </li>
            <li className="loket-kondisi__baris">
              <CheckCircle2 size={14} strokeWidth={2.2} aria-hidden="true" />
              <span className="loket-kondisi__teks">
                {data.kondisi.posterAktif} poster aktif di halaman utama
                <span className="loket-kondisi__sub">tampil di bagian Papan Pengumuman (`/`)</span>
              </span>
            </li>
          </ul>
        </section>

        <KelolaPosterLoket poster={data.poster} />
      </div>

      <nav className="loket-pintu" aria-label="Alat website">
        <Link className="loket-pintu__tautan" href="/profile">
          Profil &amp; catatan
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
        <Link className="loket-pintu__tautan" href="/classes">
          Semua kelas yang diikuti
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
        <Link className="loket-pintu__tautan" href="/">
          Pratinjau halaman utama
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </nav>

      <p className="meja-isi-kelas__kaki">
        Persetujuan menjadikan pengaju admin kelas. Penerima undangan admin bisa menerima undangan
        langsung dari halaman Meja setelah login.
      </p>
    </div>
  );
}
