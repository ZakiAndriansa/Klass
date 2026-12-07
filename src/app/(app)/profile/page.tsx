import type { Metadata } from "next";
import { Suspense } from "react";

import {
  formatTanggal,
  namaHari,
  warnaDariId,
  weekdayHariIni,
} from "@/components/features/kelas/bantuan";
import { BukuProfil } from "@/components/features/profil/buku-profil";
import type {
  CatatanProfil,
  JadwalProfil,
  KelasProfil,
  PeranProfil,
} from "@/components/features/profil/tipe";
import { Navbar } from "@/components/shared/navbar";
import { listMyClassRequests, listMyClasses } from "@/server/controllers/class";
import { getMyClassAccess } from "@/server/controllers/class-access";
import { listClassMembers } from "@/server/controllers/class-member";
import { listMaterialsByClass } from "@/server/controllers/material";
import { getProfile } from "@/server/controllers/profile";
import { listSchedulesByClass } from "@/server/controllers/schedule";
import { getMySession } from "@/server/controllers/session";
import { listSubclasses } from "@/server/controllers/subclass";
import { forPage } from "@/server/permissions";

export const metadata: Metadata = {
  title: "Profil",
  description: "Identitas, peran kelas, riwayat pengajuan, dan jadwal terdekatmu di Klass.",
};

/**
 * Profil — `/profile`.
 *
 * Memuat identitas dari `getProfile()`, daftar kelas dan peran nyata dari
 * `listMyClasses()` + `getMyClassAccess()`, riwayat pengajuan dari
 * `listMyClassRequests()`, serta materi & jadwal terdekat lintas kelas.
 *
 * TODO(api): NIM belum ada di kolom `users`; isi `nim` setelah kolomnya dibuat.
 */
export default function HalamanProfil() {
  return (
    <div className="ds-kolom">
      <Suspense fallback={<NavbarFallback />}>
        <NavbarProfil />
      </Suspense>

      <main className="profil-halaman-luar">
        <div className="container">
          <Suspense fallback={<ProfilMemuat />}>
            <IsiProfil />
          </Suspense>
        </div>
      </main>
    </div>
  );
}

async function NavbarProfil() {
  const pengguna = await getMySession();

  return (
    <Navbar
      merek="Klass"
      merekHref="/dashboard"
      profilAktif
      aksi={{ label: "Meja", href: "/dashboard" }}
      pengguna={pengguna ? { name: pengguna.name, image: pengguna.image } : null}
    />
  );
}

function NavbarFallback() {
  return <Navbar merek="Klass" merekHref="/dashboard" profilAktif />;
}

async function IsiProfil() {
  const [profil, hasilKelas, hasilPengajuan] = await forPage(() =>
    Promise.all([
      getProfile(),
      listMyClasses(new URLSearchParams({ limit: "100" })),
      listMyClassRequests(new URLSearchParams({ limit: "20" })),
    ]),
  );

  // Muat rincian peran PJ, jumlah anggota, materi terbaru, dan jadwal untuk maks 8 kelas.
  const kelasDetail = await forPage(() =>
    Promise.all(
      hasilKelas.items.slice(0, 8).map(async (item) => {
        const [akses, subkelas, anggota, materi, jadwal] = await Promise.all([
          getMyClassAccess(item.id),
          listSubclasses(item.id, { limit: 100 }),
          listClassMembers(item.id, new URLSearchParams({ limit: "1" })),
          listMaterialsByClass(item.id, { limit: 3 }),
          listSchedulesByClass(item.id, { limit: 20 }),
        ]);

        return {
          kelas: item,
          akses,
          subkelas: subkelas.data,
          totalAnggota: anggota.meta.total,
          materi: materi.data,
          jadwal: jadwal.data,
        };
      }),
    ),
  );

  const kelasProfil: KelasProfil[] = hasilKelas.items.map((item) => {
    const detail = kelasDetail.find((d) => d.kelas.id === item.id);
    const pjIds = new Set(detail?.akses.pjSubclassIds ?? []);
    const pjSubkelas = (detail?.subkelas ?? [])
      .filter((sub) => pjIds.has(sub.id))
      .map((sub) => sub.name);

    const peran: PeranProfil =
      item.role === "admin" ? "Admin kelas" : pjSubkelas.length > 0 ? "PJ" : "Anggota";

    return {
      id: item.id,
      nama: item.name,
      peran,
      pjSubkelas: pjSubkelas.length > 0 ? pjSubkelas : undefined,
      anggota: detail?.totalAnggota ?? 0,
      aktivitas:
        item.status === "archived"
          ? "Diarsipkan"
          : `${detail?.subkelas.length ?? 0} subkelas aktif`,
      waktu: formatTanggal(item.updatedAt),
      warna: warnaDariId(item.id),
    };
  });

  const catatanMentah: (CatatanProfil & { waktuMs: number })[] = [];

  // Riwayat pengajuan kelas milik sendiri
  for (const ajuan of hasilPengajuan.items.slice(0, 4)) {
    const labelStatus =
      ajuan.status === "pending"
        ? "Menunggu tinjauan superadmin"
        : ajuan.status === "active"
          ? "Disetujui — kamu menjadi admin kelas"
          : ajuan.status === "rejected"
            ? `Ditolak${ajuan.rejectionReason ? `: ${ajuan.rejectionReason}` : ""}`
            : "Diarsipkan";

    catatanMentah.push({
      id: `ajuan-${ajuan.id}`,
      judul: `Pengajuan kelas: ${ajuan.name}`,
      isi: labelStatus,
      waktu: formatTanggal(ajuan.updatedAt),
      jenis: "anggota",
      waktuMs: Date.parse(ajuan.updatedAt) || 0,
    });
  }

  // Materi terbaru dari kelas yang diikuti
  for (const { kelas, subkelas, materi } of kelasDetail) {
    const petaSub = new Map(subkelas.map((s) => [s.id, s.name]));
    for (const m of materi.slice(0, 2)) {
      catatanMentah.push({
        id: `materi-${m.id}`,
        judul: `Materi baru di ${kelas.name}`,
        isi: `${m.title} (${petaSub.get(m.subclassId) ?? "Subkelas"})`,
        waktu: formatTanggal(m.createdAt),
        jenis: "materi",
        waktuMs: Date.parse(m.createdAt) || 0,
      });
    }
  }

  const catatan: CatatanProfil[] = catatanMentah
    .sort((a, b) => b.waktuMs - a.waktuMs)
    .slice(0, 4)
    .map(({ waktuMs: _ignored, ...rest }) => {
      void _ignored;
      return rest;
    });

  // Jadwal terdekat lintas kelas
  const hariIni = weekdayHariIni();
  const jadwalMentah: (JadwalProfil & { jarak: number })[] = [];

  for (const { kelas, subkelas, jadwal } of kelasDetail) {
    const petaSub = new Map(subkelas.map((s) => [s.id, s.name]));
    for (const sesi of jadwal) {
      const jarak = (sesi.weekday - hariIni + 7) % 7;
      jadwalMentah.push({
        id: sesi.id,
        hari: jarak === 0 ? "Hari ini" : jarak === 1 ? "Besok" : namaHari(sesi.weekday),
        jam: sesi.startTime,
        kelas: kelas.name,
        subkelas: petaSub.get(sesi.subclassId) ?? "Subkelas",
        jarak,
      });
    }
  }

  const jadwalProfil: JadwalProfil[] = jadwalMentah
    .sort((a, b) => (a.jarak !== b.jarak ? a.jarak - b.jarak : a.jam.localeCompare(b.jam)))
    .slice(0, 4)
    .map(({ jarak: _ignored, ...rest }, idx) => {
      void _ignored;
      return {
        ...rest,
        terdekat: idx === 0,
      };
    });

  return (
    <BukuProfil
      nama={profil.name}
      email={profil.email}
      image={profil.image}
      nim={null}
      deskripsi="Anggota Klass. Kelas yang kamu ikuti, peranmu di dalamnya, dan catatan terbaru ada di buku ini."
      isSuperadmin={profil.isSuperadmin}
      kelas={kelasProfil}
      catatan={catatan}
      jadwal={jadwalProfil}
    />
  );
}

function ProfilMemuat() {
  return (
    <div className="profil-buku" aria-hidden="true">
      <div className="profil-buku__panggung">
        <div className="profil-buku__badan profil-buku__badan--memuat" />
      </div>
    </div>
  );
}
