"use client";

import Link, { useLinkStatus } from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import { BookOpen, CalendarDays, LayoutDashboard, ListChecks, Settings, Users } from "lucide-react";

import { GeserHorizontal } from "@/components/shared/geser-horizontal";
import { cn } from "@/lib/utils";

import type { TabKelas } from "./rangka-kelas";

const tabKelas: {
  id: Exclude<TabKelas, "pengaturan">;
  label: string;
  segmen: string;
  ikon: typeof LayoutDashboard;
}[] = [
  { id: "ringkasan", label: "Ringkasan", segmen: "", ikon: LayoutDashboard },
  { id: "jadwal", label: "Jadwal", segmen: "schedule", ikon: CalendarDays },
  { id: "materi", label: "Materi", segmen: "materials", ikon: BookOpen },
  { id: "progress", label: "Progress", segmen: "progress", ikon: ListChecks },
  { id: "anggota", label: "Anggota", segmen: "members", ikon: Users },
];

function tabDariSegmen(segmen: string | null): TabKelas {
  switch (segmen) {
    case "schedule":
      return "jadwal";
    case "materials":
      return "materi";
    case "progress":
      return "progress";
    case "members":
      return "anggota";
    case "settings":
      return "pengaturan";
    default:
      return "ringkasan";
  }
}

/**
 * Titik kecil berdenyut di dalam tautan tab ketika navigasi masih berjalan
 * di jaringan lambat (memanfaatkan `useLinkStatus()` dari Next.js 16).
 */
function PenandaPendingTab() {
  const { pending } = useLinkStatus();
  return (
    <span aria-hidden="true" className={cn("kelas-nav__titik-pending", pending && "is-pending")} />
  );
}

/**
 * Bilah tab navigasi ruang kelas.
 *
 * Berjalan sebagai Client Component ringan supaya `RangkaKelas` bisa hidup di
 * `classes/[classId]/layout.tsx` dan tetap terpasang saat pengguna berpindah
 * antar tab tanpa me-mount ulang hero maupun navbar kelas.
 */
export function TabNavigasiKelas({
  kelasId,
  aktif,
  tampilPengaturan,
  jumlahJadwal,
  jumlahMateri,
  jumlahTugas,
  jumlahAnggota,
}: {
  kelasId: string;
  aktif?: TabKelas;
  tampilPengaturan: boolean;
  jumlahJadwal: number;
  jumlahMateri: number;
  jumlahTugas: number;
  jumlahAnggota: number;
}) {
  const segmen = useSelectedLayoutSegment();
  const tabAktif = aktif ?? tabDariSegmen(segmen);

  return (
    <GeserHorizontal kelasIsi="kelas-nav" ariaLabel="Navigasi kelas" kunciAktif={tabAktif}>
      {tabKelas.map((tab) => {
        const Ikon = tab.ikon;
        const tujuan = tab.segmen ? `/classes/${kelasId}/${tab.segmen}` : `/classes/${kelasId}`;
        const dipilih = tab.id === tabAktif;

        return (
          <Link
            key={tab.id}
            href={tujuan}
            className={cn("kelas-nav__tautan", dipilih && "is-active")}
            aria-current={dipilih ? "page" : undefined}
          >
            <Ikon size={16} aria-hidden="true" />
            {tab.label}
            {tab.id === "jadwal" ? <span className="kelas-nav__jumlah">{jumlahJadwal}</span> : null}
            {tab.id === "materi" ? <span className="kelas-nav__jumlah">{jumlahMateri}</span> : null}
            {tab.id === "progress" ? (
              <span className="kelas-nav__jumlah">{jumlahTugas}</span>
            ) : null}
            {tab.id === "anggota" ? (
              <span className="kelas-nav__jumlah">{jumlahAnggota}</span>
            ) : null}
            <PenandaPendingTab />
          </Link>
        );
      })}

      {tampilPengaturan ? (
        <Link
          href={`/classes/${kelasId}/settings`}
          className={cn(
            "kelas-nav__tautan kelas-nav__tautan--kanan",
            tabAktif === "pengaturan" && "is-active",
          )}
          aria-current={tabAktif === "pengaturan" ? "page" : undefined}
        >
          <Settings size={16} aria-hidden="true" />
          Pengaturan
          <PenandaPendingTab />
        </Link>
      ) : null}
    </GeserHorizontal>
  );
}
