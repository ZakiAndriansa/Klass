import type { Metadata } from "next";
import { Suspense } from "react";

import { RingkasanKelas } from "@/components/features/kelas/ringkasan-kelas";
import { MemuatKlass } from "@/components/shared/memuat-klass";

import { muatKonteksKelas } from "./muat-kelas";

export const metadata: Metadata = {
  title: "Ringkasan kelas",
  description:
    "Kalender jadwal minggu ini, tugas minggu ini beserta tenggat, subkelas, dan materi terbaru.",
};

/**
 * Beranda kelas — `/classes/[classId]`.
 *
 * Rangka kelas (navbar, hero, tab) berada di `layout.tsx`, sehingga halaman
 * ini hanya merender badan tab ringkasan di balik `<Suspense>`.
 */
export default function HalamanKelas({ params }: { params: Promise<{ classId: string }> }) {
  return (
    <Suspense
      fallback={
        <MemuatKlass
          padat
          label="Memuat ringkasan kelas…"
          catatan="Menyiapkan jadwal terdekat, tugas aktif, dan materi terbaru."
        />
      }
    >
      <IsiKelas params={params} />
    </Suspense>
  );
}

async function IsiKelas({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  const konteks = await muatKonteksKelas(classId);

  if (konteks.status === "perlu-gabung") return null;

  return (
    <RingkasanKelas
      kelas={konteks.kelas}
      akses={konteks.akses}
      subkelas={konteks.subkelas}
      materi={konteks.materi}
      pertemuanAwal={konteks.pertemuanAwal}
      rentangKalenderAwal={konteks.rentangKalenderAwal}
      anggota={konteks.anggota}
      tugas={konteks.tugas}
      sekarangMs={konteks.sekarangMs}
    />
  );
}
