import type { Metadata } from "next";
import { Suspense } from "react";

import { PapanProgress } from "@/components/features/kelas/papan-progress";
import type { StatusTugas } from "@/components/features/kelas/tipe";
import { MemuatKlass } from "@/components/shared/memuat-klass";
import { getClassProgress, getMyClassProgress } from "@/server/controllers/assignment";
import { forPage } from "@/server/permissions";

import { muatKonteksKelas } from "../muat-kelas";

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
    <Suspense
      fallback={
        <MemuatKlass
          padat
          label="Memeriksa papan progress…"
          catatan="Menyiapkan daftar tugas dan status pengerjaanmu."
        />
      }
    >
      <IsiProgress params={params} />
    </Suspense>
  );
}

async function IsiProgress({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  const konteks = await muatKonteksKelas(classId);

  if (konteks.status === "perlu-gabung") return null;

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
    <>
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
    </>
  );
}
