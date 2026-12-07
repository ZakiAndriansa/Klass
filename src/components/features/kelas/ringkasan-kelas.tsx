import Link from "next/link";
import {
  Archive,
  CalendarDays,
  ChevronRight,
  Clock,
  Info,
  ListChecks,
  Users,
} from "lucide-react";

import type { AksesKelas } from "@/lib/akses-kelas";

import { AksiKelas } from "./aksi-kelas";
import { sesiBerikutnya } from "./bantuan";
import { IkonMateri, labelJenisMateri } from "./ikon-materi";
import { KelolaSubkelas } from "./kelola-subkelas";
import type {
  AnggotaItem,
  HariKelas,
  JadwalItem,
  KelasInfo,
  MateriItem,
  SubkelasItem,
  TugasItem,
} from "./tipe";

/**
 * Ringkasan kelas berbasis data nyata dari controller kelas, subkelas, jadwal,
 * materi, tugas, dan anggota.
 */
export function RingkasanKelas({
  kelas,
  akses,
  isSuperadmin = false,
  subkelas,
  materi,
  jadwal,
  anggota,
  tugas,
  hariIni,
}: {
  kelas: KelasInfo;
  akses: AksesKelas;
  isSuperadmin?: boolean;
  subkelas: SubkelasItem[];
  materi: MateriItem[];
  jadwal: JadwalItem[];
  anggota: AnggotaItem[];
  tugas: TugasItem[];
  hariIni: HariKelas;
}) {
  const sesi = sesiBerikutnya(jadwal, hariIni, 3);
  const materiBaru = materi.slice(0, 4);
  const tugasAktif = [...tugas]
    .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))
    .slice(0, 4);
  const anggotaTampil = anggota.slice(0, 5);
  const sisaAnggota = Math.max(0, kelas.jumlahAnggota - anggotaTampil.length);
  const jumlahPj = anggota.filter((item) => item.pjSubkelas.length > 0).length;

  return (
    <div className="kelas-ringkasan">
      <section
        className="kelas-panel kelas-span-12 kelas-panel--pengumuman"
        aria-labelledby="judul-status-kelas"
      >
        <div className="kelas-panel__kepala">
          <h2 id="judul-status-kelas" className="kelas-panel__judul">
            {kelas.status === "archived" ? (
              <Archive size={18} aria-hidden="true" />
            ) : (
              <Info size={18} aria-hidden="true" />
            )}
            Status & pengaturan kelas
          </h2>
          <span
            className={`kelas-lencana ${
              kelas.status === "archived" ? "kelas-lencana--netral" : "kelas-lencana--kuning"
            }`}
          >
            {kelas.status === "archived" ? "Diarsipkan" : "Aktif"}
          </span>
        </div>

        <div className="kelas-status-baris">
          <p className="kelas-pengumuman__isi">
            {kelas.status === "archived"
              ? "Kelas ini sudah diarsipkan. Semua arsip materi, jadwal, tugas, dan anggota tetap bisa dibuka sebagai referensi."
              : `${kelas.isListed ? "Kelas terdaftar (terbuka dicari)" : "Kelas privat (masuk pakai kode)"}${
                  kelas.memberLimit !== null ? ` · batas ${kelas.memberLimit} anggota` : ""
                } · ${kelas.jumlahSubkelas} subkelas aktif.`}
          </p>
          <AksiKelas kelas={kelas} akses={akses} isSuperadmin={isSuperadmin} />
        </div>
      </section>

      <section className="kelas-panel kelas-span-6" aria-labelledby="judul-jadwal-dekat">
        <div className="kelas-panel__kepala">
          <h2 id="judul-jadwal-dekat" className="kelas-panel__judul">
            <Clock size={18} aria-hidden="true" />
            Jadwal terdekat
          </h2>
          <Link className="kelas-tautan-kecil" href={`/classes/${kelas.id}/schedule`}>
            Semua jadwal
          </Link>
        </div>

        {sesi.length > 0 ? (
          <ul className="kelas-sesi-dekat">
            {sesi.map((item) => (
              <li key={item.id} className="kelas-sesi-dekat__item">
                <span className={`kelas-titik kelas-titik--${item.warna}`} aria-hidden="true" />
                <div>
                  <p className="kelas-sesi-dekat__waktu">
                    {item.hari} · {item.startTime}–{item.endTime}
                  </p>
                  <p className="kelas-sesi-dekat__judul">{item.subclassName}</p>
                  {item.pjNames.length > 0 ? (
                    <p className="kelas-sesi-dekat__tempat">PJ · {item.pjNames.join(", ")}</p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="kelas-kosong kelas-kosong--kecil">
            <CalendarDays size={20} aria-hidden="true" />
            <p>Belum ada jadwal mingguan yang tercatat.</p>
          </div>
        )}
      </section>

      <section className="kelas-panel kelas-span-6" aria-labelledby="judul-anggota-singkat">
        <div className="kelas-panel__kepala">
          <h2 id="judul-anggota-singkat" className="kelas-panel__judul">
            <Users size={18} aria-hidden="true" />
            Anggota
          </h2>
          <Link className="kelas-tautan-kecil" href={`/classes/${kelas.id}/members`}>
            Lihat semua
          </Link>
        </div>

        <div className="kelas-anggota-singkat">
          <div className="kelas-avatar-tumpuk" aria-hidden="true">
            {anggotaTampil.map((item) => (
              <span key={item.userId} className="kelas-avatar">
                {item.inisial}
              </span>
            ))}
            {sisaAnggota > 0 ? (
              <span className="kelas-avatar kelas-avatar--sisa">+{sisaAnggota}</span>
            ) : null}
          </div>
          <p>
            <strong>{kelas.jumlahAnggota} orang</strong> tergabung di kelas ini. {jumlahPj} orang
            memegang peran PJ subkelas.
          </p>
        </div>

        {anggota.length > 0 ? (
          <ul className="kelas-anggota-daftar-singkat">
            {anggota.slice(0, 3).map((item) => (
              <li key={item.userId}>
                <span className="kelas-avatar kelas-avatar--kecil">{item.inisial}</span>
                <span className="kelas-anggota-daftar-singkat__nama">{item.name}</span>
                <span className="kelas-lencana kelas-lencana--netral">{item.peran}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="kelas-panel kelas-span-7" aria-labelledby="judul-materi-baru">
        <div className="kelas-panel__kepala">
          <h2 id="judul-materi-baru" className="kelas-panel__judul">
            <IkonMateri jenis="tautan" size={18} />
            Materi terbaru
          </h2>
          <Link className="kelas-tautan-kecil" href={`/classes/${kelas.id}/materials`}>
            Semua materi
          </Link>
        </div>

        {materiBaru.length > 0 ? (
          <ul className="kelas-materi-daftar">
            {materiBaru.map((item) => (
              <li key={item.id}>
                <Link
                  className="kelas-materi-baris"
                  href={`/classes/${kelas.id}/materials/${item.id}`}
                >
                  <span className={`kelas-materi-ikon kelas-titik--${item.warna}`}>
                    <IkonMateri jenis={item.jenis} size={18} />
                  </span>
                  <span className="kelas-materi-baris__teks">
                    <span className="kelas-materi-baris__judul">
                      {item.title}
                      {item.baru ? (
                        <span className="kelas-lencana kelas-lencana--baru">Baru</span>
                      ) : null}
                    </span>
                    <span className="kelas-materi-baris__meta">
                      {item.subclassName} · {labelJenisMateri[item.jenis]} · {item.tanggal}
                    </span>
                  </span>
                  <ChevronRight size={16} aria-hidden="true" className="kelas-materi-baris__panah" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="kelas-kosong kelas-kosong--kecil">
            <p>Belum ada materi yang diunggah di kelas ini.</p>
          </div>
        )}
      </section>

      <section className="kelas-panel kelas-span-5" aria-labelledby="judul-tugas-dekat">
        <div className="kelas-panel__kepala">
          <h2 id="judul-tugas-dekat" className="kelas-panel__judul">
            <ListChecks size={18} aria-hidden="true" />
            Tugas tercatat
          </h2>
          <Link className="kelas-tautan-kecil" href={`/classes/${kelas.id}/progress`}>
            Papan progress
          </Link>
        </div>

        {tugasAktif.length > 0 ? (
          <ul className="kelas-tugas-daftar">
            {tugasAktif.map((item) => (
              <li key={item.id} className="kelas-tugas-baris">
                <span className="kelas-tugas-baris__teks">
                  <span className="kelas-tugas-baris__judul">{item.title}</span>
                  <span className="kelas-tugas-baris__meta">
                    {item.subclassName} · Tenggat {item.deadline}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="kelas-kosong kelas-kosong--kecil">
            <p>Belum ada tugas yang dibuat di kelas ini.</p>
          </div>
        )}
      </section>

      <KelolaSubkelas classId={kelas.id} subkelas={subkelas} anggota={anggota} akses={akses} />
    </div>
  );
}
