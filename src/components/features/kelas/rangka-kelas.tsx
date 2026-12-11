import Link from "next/link";
import { Archive, ArrowLeft, CalendarDays, Globe, Layers, Lock, Users } from "lucide-react";

import { hakKelas, labelPeran, type AksesKelas } from "@/lib/akses-kelas";
import { cn } from "@/lib/utils";

import { AksiKelas, AksiKodeUndangan } from "./aksi-kelas";
import { formatTanggal, gayaTemaKelas } from "./bantuan";
import { TabNavigasiKelas } from "./tab-navigasi-kelas";
import type { KelasInfo } from "./tipe";

export type TabKelas = "ringkasan" | "jadwal" | "materi" | "progress" | "anggota" | "pengaturan";

/**
 * Rangka halaman kelas: hero map kelas (dengan dukungan tema F6),
 * penanda arsip, tab navigasi, dan isi. Navbar global dipasang sekali di
 * `(app)/layout.tsx`.
 */
export function RangkaKelas({
  kelas,
  aktif,
  akses,
  isSuperadmin = false,
  children,
}: {
  kelas: KelasInfo;
  aktif?: TabKelas;
  akses?: AksesKelas | null;
  isSuperadmin?: boolean;
  children: React.ReactNode;
}) {
  const hak = hakKelas(akses ?? null);
  const tampilPengaturan = akses?.role === "admin" || isSuperadmin;
  const teksPeran = !hak.sudahAnggota && isSuperadmin ? "Superadmin" : labelPeran(akses ?? null);
  const punyaLatar = Boolean(kelas.style?.backgroundUrl);

  return (
    <div
      className={cn(
        "kelas-page",
        `kelas-aksen--${kelas.warna}`,
        kelas.style && "kelas-page--bertema",
        punyaLatar && "kelas-page--berlatar",
      )}
      style={gayaTemaKelas(kelas.style)}
    >
      <header className="kelas-hero">
        {kelas.style?.bannerUrl ? (
          <div className="kelas-hero__banner">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={kelas.style.bannerUrl} alt={`Banner ${kelas.name}`} />
          </div>
        ) : null}

        <div className="kelas-hero__inner container">
          <div className="kelas-hero__utama">
            <Link className="kelas-crumb" href="/classes">
              <ArrowLeft size={15} aria-hidden="true" />
              Semua kelas
            </Link>

            <div className="kelas-hero__labelbaris">
              <span className={cn("kelas-tab", kelas.style && "kelas-tab--tema")}>
                {kelas.isListed ? (
                  <>
                    <Globe size={13} aria-hidden="true" />
                    Kelas terdaftar
                  </>
                ) : (
                  <>
                    <Lock size={13} aria-hidden="true" />
                    Kelas privat
                  </>
                )}
              </span>
              <span className="kelas-peran">{teksPeran}</span>
              {hak.terkunci ? (
                <span className="kelas-lencana kelas-lencana--netral">
                  <Archive size={12} aria-hidden="true" />
                  Diarsipkan
                </span>
              ) : null}
            </div>

            <div className="kelas-hero__identitas">
              {kelas.style?.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={kelas.style.logoUrl}
                  alt={`Logo ${kelas.name}`}
                  className="kelas-hero__logo"
                />
              ) : null}
              <h1 className="kelas-hero__judul">{kelas.name}</h1>
            </div>

            <p className="kelas-hero__deskripsi">
              {hak.terkunci
                ? "Kelas ini sudah diarsipkan. Seluruh materi, jadwal, tugas, dan anggota tetap bisa dibaca, tetapi tidak dapat diubah lagi."
                : kelas.isListed
                  ? "Kelas terbuka yang bisa ditemukan lewat pencarian kelas terdaftar, atau dimasuki memakai kode undangan."
                  : "Kelas privat. Hanya orang yang memiliki kode undangan yang bisa bergabung ke kelas ini."}
            </p>

            <ul className="kelas-hero__meta">
              <li>
                <Users size={15} aria-hidden="true" />
                {kelas.jumlahAnggota}
                {kelas.memberLimit !== null ? ` / ${kelas.memberLimit}` : ""} anggota
              </li>
              <li>
                <Layers size={15} aria-hidden="true" />
                {kelas.jumlahSubkelas} subkelas
              </li>
              <li>
                <CalendarDays size={15} aria-hidden="true" />
                {kelas.jadwalBerikutnya
                  ? `Berikutnya ${kelas.jadwalBerikutnya}`
                  : `Dibuat ${formatTanggal(kelas.createdAt)}`}
              </li>
            </ul>

            {akses ? (
              <div className="kelas-hero__aksi">
                <AksiKelas kelas={kelas} akses={akses} />
              </div>
            ) : null}
          </div>

          <div className="kelas-hero__sisi">
            {hak.sudahAnggota || isSuperadmin ? (
              <div className="kelas-kode">
                <span className="kelas-kode__label">Kode undangan</span>
                {kelas.inviteCode ? (
                  <code className="kelas-kode__nilai">{kelas.inviteCode}</code>
                ) : (
                  <span className="kelas-kode__catatan">Belum ada kode undangan.</span>
                )}
                <span className="kelas-kode__catatan">
                  {hak.terkunci
                    ? "Kelas diarsipkan — kode tidak menerima pendaftar baru."
                    : "Bagikan ke teman satu kelas untuk bergabung."}
                </span>
                <AksiKodeUndangan kodeUndangan={kelas.inviteCode} />
              </div>
            ) : (
              <div className="kelas-kode kelas-kode--privat">
                <span className="kelas-kode__label">Kode undangan</span>
                <span className="kelas-kode__catatan">
                  Hanya anggota kelas yang bisa melihat kode ini.
                </span>
              </div>
            )}

            <div className="kelas-progres-mini">
              <div className="kelas-progres-mini__atas">
                <span>Isi kelas</span>
                <strong>{kelas.jumlahMateri} materi</strong>
              </div>
              <p className="kelas-kode__catatan">
                {kelas.jumlahJadwal} jadwal mingguan · {kelas.jumlahTugas} tugas tercatat
              </p>
              <Link className="kelas-progres-mini__tautan" href={`/classes/${kelas.id}/progress`}>
                Buka papan progress
              </Link>
            </div>
          </div>
        </div>
      </header>

      <div className="kelas-navbar">
        <div className="container">
          <TabNavigasiKelas
            kelasId={kelas.id}
            aktif={aktif}
            tampilPengaturan={tampilPengaturan}
            jumlahJadwal={kelas.jumlahJadwal}
            jumlahMateri={kelas.jumlahMateri}
            jumlahTugas={kelas.jumlahTugas}
            jumlahAnggota={kelas.jumlahAnggota}
          />
        </div>
      </div>

      <main className="kelas-main">
        <div className="kelas-main__inner container">{children}</div>
      </main>
    </div>
  );
}
