import type { Metadata } from "next";
import { Suspense } from "react";

import { DaftarMateri } from "@/components/features/kelas/daftar-materi";
import { GabungKelasTerdaftar } from "@/components/features/kelas/gabung-kelas-terdaftar";
import { RangkaKelasMemuat } from "@/components/features/kelas/rangka-kelas-memuat";

import { muatKonteksKelas } from "../muat-kelas";
import { RangkaKelasSesi } from "../rangka-sesi";

export const metadata: Metadata = {
  title: "Materi kelas",
  description: "Kumpulan materi tautan dan foto kelas, bisa dicari dan disaring berdasarkan subkelas.",
};

/**
 * Kumpulan materi — `/classes/[classId]/materials`.
 */
export default function HalamanMateri({ params }: { params: Promise<{ classId: string }> }) {
  return (
    <Suspense fallback={<RangkaKelasMemuat />}>
      <IsiMateri params={params} />
    </Suspense>
  );
}

async function IsiMateri({ params }: { params: Promise<{ classId: string }> }) {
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
      aktif="materi"
    >
      <header className="kelas-halaman__kepala">
        <p className="kelas-eyebrow">Materi</p>
        <h2 className="kelas-halaman__judul">Kumpulan materi</h2>
        <p className="kelas-halaman__deskripsi">
          {konteks.kelas.jumlahMateri} materi dari {konteks.kelas.jumlahSubkelas} subkelas. Cari
          berdasarkan judul, atau saring berdasarkan subkelas dan jenis lampiran.
        </p>
      </header>

      <DaftarMateri
        kelasId={konteks.kelas.id}
        materi={konteks.materi}
        subkelas={konteks.subkelas}
        akses={konteks.akses}
      />
    </RangkaKelasSesi>
  );
}
