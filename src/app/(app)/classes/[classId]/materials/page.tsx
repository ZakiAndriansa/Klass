import type { Metadata } from "next";
import { Suspense } from "react";

import { DaftarMateri } from "@/components/features/kelas/daftar-materi";
import { MemuatKlass } from "@/components/shared/memuat-klass";

import { muatKonteksKelas } from "../muat-kelas";

export const metadata: Metadata = {
  title: "Materi kelas",
  description:
    "Kumpulan materi tautan dan foto kelas, bisa dicari dan disaring berdasarkan subkelas.",
};

/**
 * Kumpulan materi — `/classes/[classId]/materials`.
 */
export default function HalamanMateri({
  params,
  searchParams,
}: {
  params: Promise<{ classId: string }>;
  searchParams: Promise<{ subkelas?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <MemuatKlass
          padat
          label="Menyiapkan tumpukan materi…"
          catatan="Mengelompokkan catatan, foto, dan tautan per subkelas."
        />
      }
    >
      <IsiMateri params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function IsiMateri({
  params,
  searchParams,
}: {
  params: Promise<{ classId: string }>;
  searchParams: Promise<{ subkelas?: string }>;
}) {
  const [{ classId }, { subkelas: subkelasQuery }] = await Promise.all([params, searchParams]);
  const konteks = await muatKonteksKelas(classId);

  if (konteks.status === "perlu-gabung") return null;

  const subkelasAwalId =
    subkelasQuery && konteks.subkelas.some((item) => item.id === subkelasQuery)
      ? subkelasQuery
      : null;

  return (
    <>
      <header className="kelas-halaman__kepala">
        <p className="kelas-eyebrow">Materi</p>
        <h2 className="kelas-halaman__judul">Materi per subkelas</h2>
        <p className="kelas-halaman__deskripsi">
          Pilih subkelas terlebih dahulu untuk membuka materi di dalamnya agar catatan dan tautan
          tiap mata kuliah tetap rapi.
        </p>
      </header>

      <DaftarMateri
        kelasId={konteks.kelas.id}
        materi={konteks.materi}
        subkelas={konteks.subkelas}
        akses={konteks.akses}
        subkelasAwalId={subkelasAwalId}
      />
    </>
  );
}
