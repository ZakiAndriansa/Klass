import type { Metadata } from "next";
import { Suspense } from "react";

import { DaftarAnggota } from "@/components/features/kelas/daftar-anggota";
import { MemuatKlass } from "@/components/shared/memuat-klass";

import { muatKonteksKelas } from "../muat-kelas";

export const metadata: Metadata = {
  title: "Anggota kelas",
  description:
    "Daftar anggota kelas, peran PJ tiap subkelas, serta pengelolaan anggota untuk admin.",
};

/**
 * Anggota kelas — `/classes/[classId]/members`.
 */
export default function HalamanAnggota({ params }: { params: Promise<{ classId: string }> }) {
  return (
    <Suspense
      fallback={
        <MemuatKlass
          padat
          label="Memuat daftar anggota…"
          catatan="Menyiapkan anggota kelas dan penugasan PJ subkelas."
        />
      }
    >
      <IsiAnggota params={params} />
    </Suspense>
  );
}

async function IsiAnggota({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  const konteks = await muatKonteksKelas(classId);

  if (konteks.status === "perlu-gabung") return null;

  return (
    <>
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
        kodeUndangan={konteks.kelas.inviteCode}
        memberLimit={konteks.kelas.memberLimit}
        akses={konteks.akses}
        penggunaId={konteks.pengguna.id}
      />
    </>
  );
}
