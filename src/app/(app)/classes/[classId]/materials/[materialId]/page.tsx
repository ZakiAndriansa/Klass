import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { GabungKelasTerdaftar } from "@/components/features/kelas/gabung-kelas-terdaftar";
import { IsiMateri } from "@/components/features/kelas/isi-materi";
import { RangkaKelasMemuat } from "@/components/features/kelas/rangka-kelas-memuat";
import { getMaterial } from "@/server/controllers/material";
import { forPage } from "@/server/permissions";

import { muatKonteksKelas } from "../../muat-kelas";
import { RangkaKelasSesi } from "../../rangka-sesi";

export const metadata: Metadata = {
  title: "Detail materi",
  description:
    "Pratinjau foto atau tautan materi kelas beserta materi terkait di subkelas yang sama.",
};

/**
 * Isi materi — `/classes/[classId]/materials/[materialId]`.
 *
 * Materi yang tidak ada di kelas ini langsung memicu `notFound()`.
 */
export default function HalamanIsiMateri({
  params,
}: {
  params: Promise<{ classId: string; materialId: string }>;
}) {
  return (
    <Suspense fallback={<RangkaKelasMemuat />}>
      <Isi params={params} />
    </Suspense>
  );
}

async function Isi({ params }: { params: Promise<{ classId: string; materialId: string }> }) {
  const { classId, materialId } = await params;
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

  const indeks = konteks.materi.findIndex((item) => item.id === materialId);
  if (indeks === -1) notFound();

  const materi = konteks.materi[indeks];

  // Verifikasi ulang keberadaan & hak akses satu materi langsung lewat controller.
  await forPage(() => getMaterial(materi.subclassId, materi.id));

  const sebelumnya = indeks > 0 ? konteks.materi[indeks - 1] : undefined;
  const berikutnya = indeks < konteks.materi.length - 1 ? konteks.materi[indeks + 1] : undefined;
  const terkait = konteks.materi
    .filter((item) => item.subclassId === materi.subclassId && item.id !== materi.id)
    .slice(0, 4);

  return (
    <RangkaKelasSesi
      kelas={konteks.kelas}
      pengguna={konteks.pengguna}
      akses={konteks.akses}
      aktif="materi"
    >
      <IsiMateri
        kelas={konteks.kelas}
        materi={materi}
        akses={konteks.akses}
        sebelumnya={sebelumnya}
        berikutnya={berikutnya}
        terkait={terkait}
      />
    </RangkaKelasSesi>
  );
}
