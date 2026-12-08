import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { GabungKelasTerdaftar } from "@/components/features/kelas/gabung-kelas-terdaftar";
import { PengaturanKelas } from "@/components/features/kelas/pengaturan-kelas";
import { RangkaKelasMemuat } from "@/components/features/kelas/rangka-kelas-memuat";

import { muatKonteksKelas } from "../muat-kelas";
import { RangkaKelasSesi } from "../rangka-sesi";

export const metadata: Metadata = {
  title: "Pengaturan kelas",
  description:
    "Pusat pengaturan admin kelas: identitas kelas, kode undangan, mata kuliah/subkelas, penugasan PJ, tema, daftar blokir, dan arsip.",
};

/**
 * Pengaturan kelas (khusus admin kelas / superadmin) — `/classes/[classId]/settings`.
 */
export default function HalamanPengaturanKelas({
  params,
}: {
  params: Promise<{ classId: string }>;
}) {
  return (
    <Suspense fallback={<RangkaKelasMemuat />}>
      <IsiPengaturanKelas params={params} />
    </Suspense>
  );
}

async function IsiPengaturanKelas({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  const konteks = await muatKonteksKelas(classId, { muatBlokir: true });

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

  if (konteks.akses.role !== "admin" && !konteks.pengguna.isSuperadmin) {
    redirect(`/classes/${classId}`);
  }

  return (
    <RangkaKelasSesi
      kelas={konteks.kelas}
      pengguna={konteks.pengguna}
      akses={konteks.akses}
      aktif="pengaturan"
    >
      <header className="kelas-halaman__kepala">
        <p className="kelas-eyebrow">Admin kelas</p>
        <h2 className="kelas-halaman__judul">Pengaturan kelas</h2>
        <p className="kelas-halaman__deskripsi">
          Semua pengaturan kelas dikumpulkan di sini — mulai dari informasi kelas, mata kuliah /
          subkelas, penunjukan PJ, tema tampilan, hingga daftar blokir dan arsip.
        </p>
      </header>

      <PengaturanKelas
        kelas={konteks.kelas}
        subkelas={konteks.subkelas}
        anggota={konteks.anggota}
        blokir={konteks.blokir}
        akses={konteks.akses}
        isSuperadmin={konteks.pengguna.isSuperadmin}
      />
    </RangkaKelasSesi>
  );
}
