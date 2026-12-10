import type { Metadata } from "next";
import { Suspense } from "react";

import { GabungKelasTerdaftar } from "@/components/features/kelas/gabung-kelas-terdaftar";
import { RangkaKelasMemuat } from "@/components/features/kelas/rangka-kelas-memuat";
import { RingkasanKelas } from "@/components/features/kelas/ringkasan-kelas";

import { muatKonteksKelas } from "./muat-kelas";
import { RangkaKelasSesi } from "./rangka-sesi";

export const metadata: Metadata = {
  title: "Ringkasan kelas",
  description:
    "Kalender jadwal minggu ini, tugas minggu ini beserta tenggat, subkelas, dan materi terbaru.",
};

/**
 * Beranda kelas — `/classes/[classId]`.
 *
 * Pembacaan `params` dan controller berada di balik `<Suspense>` karena Cache
 * Components aktif.
 */
export default function HalamanKelas({ params }: { params: Promise<{ classId: string }> }) {
  return (
    <Suspense fallback={<RangkaKelasMemuat />}>
      <IsiKelas params={params} />
    </Suspense>
  );
}

async function IsiKelas({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  const konteks = await muatKonteksKelas(classId);

  if (konteks.status === "perlu-gabung") {
    return (
      <GabungKelasTerdaftar
        classId={classId}
        namaKelas={konteks.namaKelas}
        terkunci={konteks.akses.readOnly}
        pengguna={{ name: konteks.pengguna.name, image: konteks.pengguna.image }}
      />
    );
  }

  return (
    <RangkaKelasSesi
      kelas={konteks.kelas}
      pengguna={konteks.pengguna}
      akses={konteks.akses}
      aktif="ringkasan"
    >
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
    </RangkaKelasSesi>
  );
}
