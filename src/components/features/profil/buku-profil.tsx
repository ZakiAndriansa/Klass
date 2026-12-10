"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarDays, ClipboardCheck, Clock, FileText, Layers, Users } from "lucide-react";

import { labelStatusJadwal } from "@/components/features/kelas/bantuan";
import { AvatarPengguna } from "@/components/shared/avatar-pengguna";
import { Lencana } from "@/components/shared/lencana";
import { TombolKeluar } from "@/components/shared/tombol-keluar";
import { cn } from "@/lib/utils";

import type { CatatanProfil, JadwalProfil, KelasProfil, TugasProfil } from "./tipe";
import { UbahProfil } from "./ubah-profil";

/* Nilai ini harus seirama dengan durasi transisi di profil.css. */
const DURASI_BALIK = 760;

/** Dua bentangan buku. */
type Bentangan = "identitas" | "catatan";

const ikonCatatan = {
  materi: FileText,
  jadwal: CalendarDays,
  tugas: ClipboardCheck,
  anggota: Users,
} as const;

const nadaPeran: Record<KelasProfil["peran"], "primary" | "info" | "default"> = {
  "Admin kelas": "primary",
  PJ: "info",
  Anggota: "default",
};

type BukuProfilProps = {
  nama: string;
  email: string;
  image: string | null;
  nim?: string | null;
  bio?: string | null;
  deskripsi: string;
  isSuperadmin: boolean;
  kelas: KelasProfil[];
  catatan: CatatanProfil[];
  tugas: TugasProfil[];
  jadwal: JadwalProfil[];
};

/**
 * Profil berbentuk buku terbuka dengan empat halaman dalam dua bentangan.
 */
export function BukuProfil({
  nama,
  email,
  image,
  nim,
  bio,
  deskripsi,
  isSuperadmin,
  kelas,
  catatan,
  tugas,
  jadwal,
}: BukuProfilProps) {
  const [bentangan, setBentangan] = useState<Bentangan>("identitas");
  const [berbalik, setBerbalik] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  const ganti = useCallback(
    (tujuan: Bentangan) => {
      if (berbalik || tujuan === bentangan) return;

      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        setBentangan(tujuan);
        return;
      }

      setBerbalik(true);
      setBentangan(tujuan);
      timer.current = window.setTimeout(() => setBerbalik(false), DURASI_BALIK);
    },
    [berbalik, bentangan],
  );

  const diIdentitas = bentangan === "identitas";
  const tugasTerdekat = tugas.find((item) => item.terdekat) ?? tugas[0];
  const catatanTerdekat = jadwal.find((item) => item.terdekat) ?? jadwal[0];

  return (
    <div className="profil-buku">
      <div className="profil-buku__panggung">
        <article className={cn("profil-buku__badan", diIdentitas ? "is-identitas" : "is-catatan")}>
          {/* Halaman 1 — dasar kiri: data diri. */}
          <section
            className="profil-halaman profil-halaman--kiri"
            aria-labelledby="profil-data-diri"
            inert={!diIdentitas}
            aria-hidden={!diIdentitas}
          >
            <header className="profil-halaman__kepala">
              <span className="profil-eyebrow">Halaman 1 · Data diri</span>
              <h1 className="profil-halaman__judul" id="profil-data-diri">
                Tentang kamu
              </h1>
            </header>

            <div className="profil-identitas">
              <AvatarPengguna nama={nama} image={image} ukuran={76} className="profil-avatar" />

              <div className="profil-identitas__teks">
                <p className="profil-nama">{nama}</p>
                <p className="profil-email">{email}</p>
                {isSuperadmin ? (
                  <div className="profil-lencana">
                    <Lencana variant="primary">Superadmin</Lencana>
                  </div>
                ) : null}
              </div>
            </div>

            <p className="profil-deskripsi">{bio || deskripsi}</p>

            <dl className="profil-data">
              <div>
                <dt>NIM</dt>
                <dd>{nim ?? <span className="profil-data__kosong">Belum diisi</span>}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd className="profil-data__email">{email}</dd>
              </div>
            </dl>

            <div className="profil-identitas__aksi">
              <UbahProfil
                nama={nama}
                email={email}
                image={image}
                nim={nim ?? null}
                bio={bio ?? null}
              />
            </div>

            <div className="profil-keluar">
              <p className="profil-keluar__catatan">
                Keluar hanya bisa dari halaman ini. Di halaman lain, tombol kanan atas membawamu
                kembali ke Meja.
              </p>
              <TombolKeluar label="Keluar dari akun" />
            </div>
          </section>

          {/* Halaman 4 — dasar kanan: shortcut kelas. */}
          <section
            className="profil-halaman profil-halaman--kanan"
            aria-labelledby="profil-shortcut"
            inert={diIdentitas}
            aria-hidden={diIdentitas}
          >
            <header className="profil-halaman__kepala">
              <span className="profil-eyebrow">Halaman 4 · Pintasan</span>
              <h2 className="profil-halaman__judul" id="profil-shortcut">
                Langsung ke kelas
              </h2>
            </header>

            {kelas.length > 0 ? (
              <ul className="profil-shortcut__daftar">
                {kelas.map((item) => (
                  <li key={item.id}>
                    <a
                      className={cn(
                        "profil-shortcut__tautan",
                        `profil-shortcut__tautan--${item.warna}`,
                      )}
                      href={`/classes/${item.id}`}
                    >
                      <span className="profil-shortcut__baris">
                        <span className="profil-shortcut__nama">{item.nama}</span>
                        <Lencana variant={nadaPeran[item.peran]}>{item.peran}</Lencana>
                      </span>
                      <span className="profil-shortcut__meta">
                        {item.anggota} anggota · {item.aktivitas}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="profil-peran__catatan">
                Kamu belum tergabung di kelas mana pun. Gabung lewat kode undangan atau jelajahi
                kelas terdaftar di halaman Kelas.
              </p>
            )}

            <p className="profil-shortcut__kaki">
              Kelas baru muncul di sini setelah kamu bergabung atau pengajuanmu disetujui.
            </p>
          </section>

          {/* Lembar: halaman 2 di depan, halaman 3 di belakang. */}
          <div className="profil-lembar">
            {/* Halaman 2 — sisi depan: tugas terdekat + jadwal terdekat. */}
            <section
              className="profil-muka profil-muka--depan"
              aria-labelledby="profil-agenda"
              inert={!diIdentitas}
              aria-hidden={!diIdentitas}
            >
              <header className="profil-halaman__kepala">
                <span className="profil-eyebrow">Halaman 2 · Agenda</span>
                <h2 className="profil-halaman__judul" id="profil-agenda">
                  Tugas &amp; jadwal
                </h2>
              </header>

              <div className="profil-tugas">
                <h3 className="profil-subjudul">Tugas terdekat</h3>
                {tugas.length > 0 ? (
                  <ul className="profil-tugas__daftar">
                    {tugas.map((item) => (
                      <li key={item.id}>
                        <Link
                          href={`/classes/${item.classId}/progress`}
                          className={cn(
                            "profil-tugas__tautan",
                            item.terdekat && "profil-tugas__tautan--terdekat",
                          )}
                        >
                          <span className="profil-jadwal__waktu">
                            <Clock size={11} strokeWidth={2.4} aria-hidden="true" />
                            Tenggat {item.deadline}
                          </span>
                          <span className="profil-jadwal__kelas">{item.judul}</span>
                          <span className="profil-jadwal__ruang">
                            <Layers size={10} strokeWidth={2.4} aria-hidden="true" />
                            {item.kelas} · {item.subkelas}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="profil-peran__catatan">
                    Belum ada tugas dengan tenggat mendatang di kelasmu.
                  </p>
                )}
              </div>

              <div className="profil-jadwal">
                <h3 className="profil-subjudul">Jadwal terdekat</h3>
                {jadwal.length > 0 ? (
                  <ul className="profil-jadwal__daftar">
                    {jadwal.map((item) => (
                      <li
                        key={item.id}
                        className={cn(
                          "profil-jadwal__baris",
                          item.terdekat && "profil-jadwal__baris--terdekat",
                        )}
                      >
                        <span className="profil-jadwal__waktu">
                          <Clock size={11} strokeWidth={2.4} aria-hidden="true" />
                          {item.hari} · {item.jam}
                        </span>
                        <span className="profil-jadwal__kelas">{item.kelas}</span>
                        <span className="profil-jadwal__ruang">
                          <Layers size={10} strokeWidth={2.4} aria-hidden="true" />
                          {[item.subkelas, labelStatusJadwal[item.status], item.catatan]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="profil-peran__catatan">Belum ada jadwal mingguan tercatat.</p>
                )}
              </div>

              {tugasTerdekat ? (
                <p className="profil-catatan__kaki">
                  Tenggat terdekat: {tugasTerdekat.judul} ({tugasTerdekat.kelas}),{" "}
                  {tugasTerdekat.deadline}.
                </p>
              ) : catatanTerdekat ? (
                <p className="profil-catatan__kaki">
                  Berikutnya: {catatanTerdekat.subkelas} ({catatanTerdekat.kelas}),{" "}
                  {catatanTerdekat.hari.toLowerCase()} pukul {catatanTerdekat.jam}.
                </p>
              ) : null}
            </section>

            {/* Halaman 3 — sisi belakang: kabar & riwayat. */}
            <section
              className="profil-muka profil-muka--belakang"
              aria-labelledby="profil-catatan"
              inert={diIdentitas}
              aria-hidden={diIdentitas}
            >
              <header className="profil-halaman__kepala">
                <span className="profil-eyebrow">Halaman 3 · Kabar</span>
                <h2 className="profil-halaman__judul" id="profil-catatan">
                  Kabar &amp; riwayat
                </h2>
              </header>

              {catatan.length > 0 ? (
                <ol className="profil-catatan__daftar">
                  {catatan.map((item) => {
                    const Ikon = ikonCatatan[item.jenis];
                    return (
                      <li key={item.id} className="profil-catatan__baris">
                        <span className="profil-catatan__ikon" aria-hidden="true">
                          <Ikon size={13} strokeWidth={2.2} />
                        </span>
                        <div>
                          <p className="profil-catatan__judul">{item.judul}</p>
                          <p className="profil-catatan__isi">{item.isi}</p>
                          <span className="profil-catatan__waktu">{item.waktu}</span>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className="profil-peran__catatan">
                  Belum ada riwayat pengajuan atau kabar terbaru dari kelasmu.
                </p>
              )}

              <p className="profil-peran__catatan">
                Riwayat pengajuan kelas, materi baru, dan tugas terbaru dari kelasmu otomatis
                tercatat di sini.
              </p>
            </section>
          </div>

          <span className="profil-buku__punggung" aria-hidden="true" />
        </article>

        <nav
          className={cn("profil-postit", diIdentitas ? "is-identitas" : "is-catatan")}
          aria-label="Halaman profil"
        >
          <span className="profil-postit__bekas profil-postit__bekas--kanan" aria-hidden="true" />
          <span className="profil-postit__bekas profil-postit__bekas--kiri" aria-hidden="true" />

          <button
            type="button"
            className={cn("profil-postit__catatan is-kiri", diIdentitas && "is-aktif")}
            aria-current={diIdentitas ? "page" : undefined}
            onClick={() => ganti("identitas")}
          >
            <span className="profil-postit__nomor">01</span>
            <span className="profil-postit__label">Identitas</span>
          </button>
          <button
            type="button"
            className={cn("profil-postit__catatan is-kanan", !diIdentitas && "is-aktif")}
            aria-current={!diIdentitas ? "page" : undefined}
            onClick={() => ganti("catatan")}
          >
            <span className="profil-postit__nomor">02</span>
            <span className="profil-postit__label">Catatan</span>
          </button>
        </nav>
      </div>

      <p className="profil-buku__penanda" aria-hidden="true">
        {diIdentitas ? "Halaman 1–2 dari 4" : "Halaman 3–4 dari 4"}
      </p>
    </div>
  );
}
