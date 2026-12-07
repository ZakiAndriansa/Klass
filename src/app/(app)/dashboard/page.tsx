import type { Metadata } from "next";
import { Suspense } from "react";

import { Loket } from "@/components/features/meja/loket";
import { Meja } from "@/components/features/meja/meja";
import { Navbar } from "@/components/shared/navbar";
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
    <>
      <Navbar
        merek="Klass"
        merekHref="/dashboard"
        item={[
          { label: pengguna.isSuperadmin ? "Loket" : "Meja", href: "/dashboard", aktif: true },
          { label: "Kelas", href: "/classes" },
          { label: "Profil", href: "/profile" },
        ]}
        aksi={{ label: "Beranda", href: "/" }}
        pengguna={{ name: pengguna.name, image: pengguna.image ?? null }}
      />

      <main className="meja-halaman">
        <div className="container">{isi}</div>
      </main>
    </>
  );
}

function MejaMemuat() {
  return (
    <>
      <Navbar merek="Klass" merekHref="/dashboard" />
      <main className="meja-halaman">
        <div className="container">
          <div className="meja meja--memuat" aria-hidden="true">
            <div className="meja-memuat__bar meja-memuat__bar--eyebrow" />
            <div className="meja-memuat__bar meja-memuat__bar--judul" />
            <div className="meja-memuat__bar" />
          </div>
        </div>
      </main>
    </>
  );
}
