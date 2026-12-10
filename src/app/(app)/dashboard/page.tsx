import type { Metadata } from "next";
import { Suspense } from "react";

import { Loket } from "@/components/features/meja/loket";
import { Meja } from "@/components/features/meja/meja";
import { MemuatKlass } from "@/components/shared/memuat-klass";
import { requirePageLogin } from "@/server/permissions";

import { muatDataLoket, muatDataMeja } from "./muat-dashboard";

export const metadata: Metadata = {
  title: "Meja",
  description: "Agenda hari ini, tenggat terdekat, pengajuan kelas, dan loket superadmin.",
};

/**
 * Meja / Loket — `/dashboard`.
 *
 * Satu rute, dua tampilan menurut `pengguna.isSuperadmin`:
 * - superadmin -> Loket (antrean pengajuan, moderasi kelas, undangan admin, poster, kondisi)
 * - pengguna   -> Meja (agenda lintas kelas, tenggat, undangan admin, pengajuan & gabung kelas)
 */
export default function HalamanMeja() {
  return (
    <Suspense fallback={<MejaMemuat />}>
      <IsiMeja />
    </Suspense>
  );
}

async function IsiMeja() {
  const pengguna = await requirePageLogin();

  const isi = pengguna.isSuperadmin ? (
    <Loket data={await muatDataLoket()} />
  ) : (
    <Meja data={await muatDataMeja()} nama={pengguna.name} />
  );

  return (
    <main className="meja-halaman">
      <div className="container">{isi}</div>
    </main>
  );
}

function MejaMemuat() {
  return (
    <main className="meja-halaman">
      <div className="container">
        <MemuatKlass
          label="Memuat meja kerja…"
          catatan="Mengumpulkan agenda, tenggat tugas, dan kabar kelasmu."
          penuh
        />
      </div>
    </main>
  );
}
