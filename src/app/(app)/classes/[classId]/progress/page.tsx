import type { Metadata } from "next";
import { Suspense } from "react";

import { GabungKelasTerdaftar } from "@/components/features/kelas/gabung-kelas-terdaftar";
import { PapanProgress } from "@/components/features/kelas/papan-progress";
import { RangkaKelasMemuat } from "@/components/features/kelas/rangka-kelas-memuat";

import { muatKonteksKelas } from "../muat-kelas";
import { RangkaKelasSesi } from "../rangka-sesi";

export const metadata: Metadata = {
  title: "Papan progress",
  description: "Daftar tugas kelas dari API dan papan progres pribadi.",
};

/**
 * Papan progress — `/classes/[classId]/progress`.
 *
 * Daftar tugas dan tambah/hapus tugas sudah tersambung ke API assignments;
 * status progres pribadi per anggota masih state lokal menunggu endpoint khusus.
 */
export default function HalamanProgress({ params }: { params: Promise<{ classId: string }> }) {
  return (
    <Suspense fallback={<RangkaKelasMemuat />}>
      <IsiProgress params={params} />
    </Suspense>
  );
}

async function IsiProgress({ params }: { params: Promise<{ classId: string }> }) {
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
      aktif="progress"
    >
      <header className="kelas-halaman__kepala">
        <p className="kelas-eyebrow">Progress</p>
        <h2 className="kelas-halaman__judul">Papan progress</h2>
        <p className="kelas-halaman__deskripsi">
          Daftar tugas dari tiap subkelas beserta tenggatnya. Admin kelas dan PJ subkelas dapat
          menambah atau menghapus tugas.
        </p>
      </header>

      <PapanProgress
        tugasAwal={konteks.tugas}
        subkelas={konteks.subkelas}
        akses={konteks.akses}
        namaSaya={konteks.pengguna.name}
      />
    </RangkaKelasSesi>
  );
}
