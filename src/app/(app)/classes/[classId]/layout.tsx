import { Suspense } from "react";

import { GabungKelasTerdaftar } from "@/components/features/kelas/gabung-kelas-terdaftar";
import { RangkaKelasMemuat } from "@/components/features/kelas/rangka-kelas-memuat";

import { muatKonteksKelas } from "./muat-kelas";
import { RangkaKelasSesi } from "./rangka-sesi";

/**
 * Layout bersama ruang kelas — `/classes/[classId]/*`.
 *
 * Mempertahankan navbar, hero kelas, dan bilah tab tetap terpasang saat
 * pengguna berpindah antar tab (Ringkasan, Jadwal, Materi, Progress, Anggota,
 * Pengaturan), sehingga hanya isi badan tab yang menampilkan animasi memuat.
 */
export default function LayoutKelas({
  params,
  children,
}: {
  params: Promise<{ classId: string }>;
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<RangkaKelasMemuat />}>
      <IsiLayoutKelas params={params}>{children}</IsiLayoutKelas>
    </Suspense>
  );
}

async function IsiLayoutKelas({
  params,
  children,
}: {
  params: Promise<{ classId: string }>;
  children: React.ReactNode;
}) {
  const { classId } = await params;
  const konteks = await muatKonteksKelas(classId);

  if (konteks.status === "perlu-gabung") {
    return (
      <GabungKelasTerdaftar
        classId={classId}
        namaKelas={konteks.namaKelas}
        terkunci={konteks.akses.readOnly}
      />
    );
  }

  return (
    <RangkaKelasSesi kelas={konteks.kelas} pengguna={konteks.pengguna} akses={konteks.akses}>
      {children}
    </RangkaKelasSesi>
  );
}
