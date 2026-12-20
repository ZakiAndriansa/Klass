"use client";

import { useEffect, useState } from "react";

import { Alert } from "@/components/shared/alert";
import { Dialog } from "@/components/shared/dialog";
import { TombolKertas } from "@/components/shared/tombol-kertas";
import { ApiError } from "@/lib/api-client";
import {
  aktifkanNotifikasi,
  bacaStatusPush,
  kabarkanStatusPush,
  type StatusPush,
} from "@/lib/push";

/**
 * Popup ajakan mengaktifkan notifikasi pengingat tugas dan jadwal. Pemilik: Aqil.
 *
 * Dipasang sekali di layout area login (`src/app/(app)/layout.tsx`), jadi muncul saat
 * pengguna pertama kali membuka dasbor, kelas, atau profil setelah login.
 *
 * Hanya muncul bila perangkat ini belum berlangganan ("belum-aktif") atau iPhone yang
 * belum memasang Klass di Home Screen ("perlu-home-screen"). Bila ditutup dengan
 * "Nanti saja", popup tidak muncul lagi di perangkat ini selama `JEDA_TUNDA_MS`.
 * Pengaturan permanennya tetap ada di halaman Profil.
 */

const KUNCI_TUNDA = "klass:ajakan-notifikasi-ditunda";
const JEDA_TUNDA_MS = 3 * 24 * 60 * 60 * 1000;
// Beri waktu halaman tampil dulu supaya popup tidak menutupi isi saat baru dibuka.
const JEDA_MUNCUL_MS = 1_200;

function sedangDitunda(): boolean {
  try {
    const waktu = Number(window.localStorage.getItem(KUNCI_TUNDA));
    return Number.isFinite(waktu) && Date.now() - waktu < JEDA_TUNDA_MS;
  } catch {
    return false;
  }
}

function tunda() {
  try {
    window.localStorage.setItem(KUNCI_TUNDA, String(Date.now()));
  } catch {
    // Mode privat bisa menolak localStorage; popup cukup muncul lagi lain kali.
  }
}

export function AjakanNotifikasi() {
  const [status, setStatus] = useState<StatusPush | null>(null);
  const [terbuka, setTerbuka] = useState(false);
  const [sedangProses, setSedangProses] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);

  useEffect(() => {
    if (sedangDitunda()) return;

    let aktif = true;
    const pengatur = window.setTimeout(() => {
      bacaStatusPush()
        .then((hasil) => {
          if (!aktif) return;
          if (hasil === "belum-aktif" || hasil === "perlu-home-screen") {
            setStatus(hasil);
            setTerbuka(true);
          }
        })
        .catch(() => {
          // Server tidak bisa dihubungi: jangan ganggu pengguna, coba lagi saat halaman dimuat ulang.
        });
    }, JEDA_MUNCUL_MS);

    return () => {
      aktif = false;
      window.clearTimeout(pengatur);
    };
  }, []);

  function nantiSaja() {
    tunda();
    setTerbuka(false);
  }

  async function aktifkan() {
    setSedangProses(true);
    setGalat(null);
    try {
      const hasil = await aktifkanNotifikasi();
      kabarkanStatusPush(hasil);
      if (hasil === "aktif") {
        setTerbuka(false);
        return;
      }
      setStatus(hasil);
      if (hasil === "diblokir") {
        setGalat(
          "Izin notifikasi ditolak. Izinkan lewat pengaturan situs di browser atau pengaturan iPhone, lalu aktifkan dari halaman Profil.",
        );
      } else if (hasil === "belum-aktif") {
        setGalat("Izin belum diberikan. Ketuk Aktifkan lagi lalu pilih Izinkan.");
      } else {
        setGalat("Notifikasi belum bisa diaktifkan di perangkat ini.");
      }
    } catch (e) {
      setGalat(
        e instanceof ApiError && e.code === "CONFLICT"
          ? "Perangkat ini masih terdaftar di akun lain. Matikan notifikasi di akun itu, lalu coba lagi."
          : e instanceof Error
            ? e.message
            : "Notifikasi gagal diaktifkan. Coba lagi dari halaman Profil.",
      );
    } finally {
      setSedangProses(false);
    }
  }

  const perluHomeScreen = status === "perlu-home-screen";
  const bisaDiaktifkan = status === "belum-aktif";

  return (
    <Dialog
      terbuka={terbuka}
      saatTutup={nantiSaja}
      judul={perluHomeScreen ? "Pasang Klass untuk menerima pengingat" : "Aktifkan notifikasi"}
      konfirmasiSaatTutup={false}
      footer={
        perluHomeScreen ? (
          <TombolKertas variant="primary" size="sm" onClick={nantiSaja}>
            Mengerti
          </TombolKertas>
        ) : (
          <>
            <TombolKertas variant="ghost" size="sm" onClick={nantiSaja} disabled={sedangProses}>
              Nanti saja
            </TombolKertas>
            {bisaDiaktifkan ? (
              <TombolKertas
                variant="primary"
                size="sm"
                sedangMemproses={sedangProses}
                onClick={aktifkan}
              >
                Aktifkan notifikasi
              </TombolKertas>
            ) : null}
          </>
        )
      }
    >
      {perluHomeScreen ? (
        <p>
          Di iPhone, notifikasi hanya bisa diterima bila Klass dibuka dari Home Screen. Ketuk tombol
          Bagikan di Safari, pilih <strong>Add to Home Screen</strong>, lalu buka Klass dari ikon
          itu.
        </p>
      ) : (
        <p>
          Dapatkan pengingat tenggat tugas dan jadwal kelas, langsung di perangkat ini. Pengingat
          tugas berhenti setelah kamu tandai selesai, dan pengingat jadwal datang 30 menit sebelum
          kelas mulai.
        </p>
      )}
      {galat ? <Alert varian="error" judul="Belum aktif" pesan={galat} /> : null}
    </Dialog>
  );
}
