import type { Metadata } from "next";
import { Suspense } from "react";

import { DaftarAnggota } from "@/components/features/kelas/daftar-anggota";
import { GabungKelasTerdaftar } from "@/components/features/kelas/gabung-kelas-terdaftar";
import { RangkaKelasMemuat } from "@/components/features/kelas/rangka-kelas-memuat";

import { muatKonteksKelas } from "../muat-kelas";
import { RangkaKelasSesi } from "../rangka-sesi";

export const metadata: Metadata = {
  title: "Anggota kelas",
  description: "Daftar anggota kelas, peran PJ tiap subkelas, serta pengelolaan anggota untuk admin.",
};

/**
 * Anggota kelas — `/classes/[classId]/members`.
 */
export default function HalamanAnggota({ params }: { params: Promise<{ classId: string }> }) {
  return (
    <Suspense fallback={<RangkaKelasMemuat />}>
      <IsiAnggota params={params} />
    </Suspense>
  );
}

async function IsiAnggota({ params }: { params: Promise<{ classId: string }> }) {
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

  return (
    <RangkaKelasSesi
      kelas={konteks.kelas}
      pengguna={konteks.pengguna}
      akses={konteks.akses}
      aktif="anggota"
    >
      <header className="kelas-halaman__kepala">
        <p className="kelas-eyebrow">Anggota</p>
        <h2 className="kelas-halaman__judul">Orang-orang di kelas</h2>
        <p className="kelas-halaman__deskripsi">
          PJ menjaga materi, jadwal, dan tugas di tiap subkelas. Bagikan kode undangan kelas untuk
          mengajak teman bergabung.
        </p>
      </header>

      <DaftarAnggota
        classId={konteks.kelas.id}
        anggota={konteks.anggota}
        subkelas={konteks.subkelas}
        blokir={konteks.blokir}
        kodeUndangan={konteks.kelas.inviteCode}
        memberLimit={konteks.kelas.memberLimit}
        akses={konteks.akses}
        penggunaId={konteks.pengguna.id}
      />
    </RangkaKelasSesi>
  );
}
