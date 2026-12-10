import type { Metadata } from "next";
import { Suspense } from "react";

import { JadwalKelas } from "@/components/features/kelas/jadwal-kelas";
import { MemuatKlass } from "@/components/shared/memuat-klass";

import { muatKonteksKelas } from "../muat-kelas";

export const metadata: Metadata = {
  title: "Jadwal kelas",
  description: "Jadwal mingguan kelas beserta waktu dan PJ subkelas.",
};

/**
 * Jadwal kelas — `/classes/[classId]/schedule`.
 */
export default function HalamanJadwal({ params }: { params: Promise<{ classId: string }> }) {
  return (
    <Suspense
      fallback={
        <MemuatKlass
          padat
          label="Membuka kalender & jadwal…"
          catatan="Menyiapkan jadwal mingguan, sesi harian, dan tenggat."
        />
      }
    >
      <IsiJadwal params={params} />
    </Suspense>
  );
}

async function IsiJadwal({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  const konteks = await muatKonteksKelas(classId);

  if (konteks.status === "perlu-gabung") return null;

  return (
    <>
      <header className="kelas-halaman__kepala">
        <p className="kelas-eyebrow">Jadwal</p>
        <h2 className="kelas-halaman__judul">Kalender &amp; jadwal mingguan</h2>
        <p className="kelas-halaman__deskripsi">
          Pilih tanggal di kalender untuk melihat sesi dan tenggat hari itu, atau beralih ke
          tampilan seminggu penuh. PJ dan admin kelas bisa langsung menambah, menggandakan, atau
          mengubah status sesi.
        </p>
      </header>

      <JadwalKelas
        classId={konteks.kelas.id}
        pertemuanAwal={konteks.pertemuanAwal}
        rentangKalenderAwal={konteks.rentangKalenderAwal}
        subkelas={konteks.subkelas}
        tugas={konteks.tugas}
        akses={konteks.akses}
        sekarangMs={konteks.sekarangMs}
      />
    </>
  );
}
