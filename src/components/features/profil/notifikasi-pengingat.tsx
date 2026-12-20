"use client";

import { useEffect, useState } from "react";

import { Alert } from "@/components/shared/alert";
import { TombolKertas } from "@/components/shared/tombol-kertas";
import { ApiError } from "@/lib/api-client";
import {
  aktifkanNotifikasi,
  bacaStatusPush,
  dengarStatusPush,
  matikanNotifikasi,
  type StatusPush,
} from "@/lib/push";

/**
 * Pengaturan notifikasi pengingat tugas dan jadwal (web push) di buku profil. Pemilik: Aqil.
 *
 * Keadaan yang ditampilkan mengikuti tabel di `docs/panduan-frontend-notifikasi.md`.
 * Izin hanya diminta dari klik tombol, karena iOS menolak permintaan tanpa klik.
 */
export function NotifikasiPengingat() {
  const [status, setStatus] = useState<StatusPush | "memuat">("memuat");
  const [sedangProses, setSedangProses] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);

  useEffect(() => {
    let aktif = true;
    const berhenti = dengarStatusPush(setStatus);
    bacaStatusPush()
      .then((hasil) => {
        if (aktif) setStatus(hasil);
      })
      .catch(() => {
        // Gagal membaca status (misalnya server mati): anggap belum aktif, tombol tetap bisa dicoba.
        if (aktif) setStatus("belum-aktif");
      });
    return () => {
      aktif = false;
      berhenti();
    };
  }, []);

  async function jalankan(aksi: () => Promise<StatusPush>) {
    setSedangProses(true);
    setGalat(null);
    try {
      setStatus(await aksi());
    } catch (e) {
      if (e instanceof ApiError && e.code === "CONFLICT") {
        setGalat(
          "Perangkat ini masih terdaftar di akun lain. Matikan notifikasi di akun itu, lalu coba lagi.",
        );
      } else {
        setGalat(e instanceof Error ? e.message : "Notifikasi gagal diatur. Coba lagi.");
      }
    } finally {
      setSedangProses(false);
    }
  }

  if (status === "memuat" || status === "server-belum-siap") return null;

  return (
    <div className="profil-notifikasi">
      <p className="profil-notifikasi__judul">Notifikasi tugas dan jadwal</p>

      {status === "perlu-home-screen" ? (
        <Alert
          varian="info"
          judul="Pasang Klass di Home Screen"
          pesan="Di iPhone, ketuk tombol Bagikan di Safari, pilih Add to Home Screen, lalu buka Klass dari ikon itu untuk mengaktifkan notifikasi."
        />
      ) : null}

      {status === "tidak-didukung" ? (
        <Alert
          varian="peringatan"
          judul="Browser tidak mendukung"
          pesan="Browser ini belum bisa menerima notifikasi. Coba Chrome, Edge, Firefox, atau Safari terbaru."
        />
      ) : null}

      {status === "diblokir" ? (
        <Alert
          varian="peringatan"
          judul="Notifikasi diblokir"
          pesan="Izinkan notifikasi untuk Klass lewat pengaturan situs di browser atau pengaturan iPhone."
        />
      ) : null}

      {status === "aktif" ? (
        <div className="profil-notifikasi__baris">
          <p className="profil-notifikasi__catatan">
            Notifikasi aktif di perangkat ini. Pengingat tugas mengikuti pengaturan PJ, pengingat
            jadwal dikirim 30 menit sebelum kelas mulai.
          </p>
          <TombolKertas
            variant="secondary"
            size="sm"
            sedangMemproses={sedangProses}
            onClick={() =>
              jalankan(async () => {
                await matikanNotifikasi();
                return "belum-aktif";
              })
            }
          >
            Matikan
          </TombolKertas>
        </div>
      ) : null}

      {status === "belum-aktif" ? (
        <div className="profil-notifikasi__baris">
          <p className="profil-notifikasi__catatan">
            Terima pengingat tenggat tugas dan jadwal kelas di perangkat ini.
          </p>
          <TombolKertas
            variant="primary"
            size="sm"
            sedangMemproses={sedangProses}
            onClick={() => jalankan(aktifkanNotifikasi)}
          >
            Aktifkan notifikasi
          </TombolKertas>
        </div>
      ) : null}

      {galat ? <Alert varian="error" judul="Gagal" pesan={galat} /> : null}
    </div>
  );
}
