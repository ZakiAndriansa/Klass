import type { Metadata } from "next";
import { Suspense } from "react";

import { GabungKelasTerdaftar } from "@/components/features/kelas/gabung-kelas-terdaftar";
import { PapanProgress } from "@/components/features/kelas/papan-progress";
import { RangkaKelasMemuat } from "@/components/features/kelas/rangka-kelas-memuat";
import type { StatusTugas } from "@/components/features/kelas/tipe";
import { getClassProgress, getMyClassProgress } from "@/server/controllers/assignment";
import { forPage } from "@/server/permissions";

import { muatKonteksKelas } from "../muat-kelas";
import { RangkaKelasSesi } from "../rangka-sesi";

export const metadata: Metadata = {
  title: "Papan progress",
  description:
    "Daftar tugas kelas, progres pengerjaan pribadi yang tersimpan, serta tracking progres anggota untuk admin dan PJ.",
};

/**
 * Papan progress — `/classes/[classId]/progress`.
 *
 * Anggota menyimpan status pengerjaan pribadinya (`todo` / `doing` / `done`) ke database,
 * sementara Admin kelas dan PJ subkelas dapat memantau rekap progres seluruh anggota aktif.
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

  const bolehLihatProgresAnggota =
    konteks.akses.role === "admin" || konteks.akses.pjSubclassIds.length > 0;

  const [progresSaya, progresKelas] = await forPage(() =>
    Promise.all([
      getMyClassProgress(classId),
      bolehLihatProgresAnggota ? getClassProgress(classId) : Promise.resolve(null),
    ]),
  );

  const statusAwal: Record<string, StatusTugas> = Object.fromEntries(
    progresSaya.items.map((item) => [item.assignmentId, item.status]),
  );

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
          {bolehLihatProgresAnggota
            ? "Perbarui progres pribadimu dan pantau status pengerjaan anggota kelas pada tab Progres anggota."
            : "Perbarui status tugasmu (Belum mulai, Sedang dikerjakan, Selesai). Progresmu tersimpan otomatis."}
        </p>
      </header>

      <PapanProgress
        tugasAwal={konteks.tugas}
        subkelas={konteks.subkelas}
        akses={konteks.akses}
        penggunaId={konteks.pengguna.id}
        namaSaya={konteks.pengguna.name}
        statusAwal={statusAwal}
        progresKelasAwal={progresKelas}
      />
    </RangkaKelasSesi>
  );
}
