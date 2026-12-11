import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { PengaturanKelas } from "@/components/features/kelas/pengaturan-kelas";
import type { BlokirItem } from "@/components/features/kelas/tipe";
import { MemuatKlass } from "@/components/shared/memuat-klass";
import { listClassBans } from "@/server/controllers/class-member";
import { forPage } from "@/server/permissions";

import { muatKonteksKelas } from "../muat-kelas";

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
    <Suspense
      fallback={
        <MemuatKlass
          padat
          label="Membuka pengaturan kelas…"
          catatan="Menyiapkan konfigurasi subkelas, tema, dan daftar blokir."
        />
      }
    >
      <IsiPengaturanKelas params={params} />
    </Suspense>
  );
}

async function IsiPengaturanKelas({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  const konteks = await muatKonteksKelas(classId);

  if (konteks.status === "perlu-gabung") return null;

  if (konteks.akses.role !== "admin" && !konteks.pengguna.isSuperadmin) {
    redirect(`/classes/${classId}`);
  }

  const hasilBlokir =
    konteks.akses.role === "admin"
      ? await forPage(() => listClassBans(classId, new URLSearchParams({ limit: "100" })))
      : { items: [] as BlokirItem[] };

  return (
    <>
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
        blokir={hasilBlokir.items}
        akses={konteks.akses}
        isSuperadmin={konteks.pengguna.isSuperadmin}
      />
    </>
  );
}
