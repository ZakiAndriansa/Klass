import type { ScheduleStatus } from "@/types/api/schedule";

export type PeranProfil = "Admin kelas" | "PJ" | "Anggota";

export type KelasProfil = {
  id: string;
  nama: string;
  peran: PeranProfil;
  /** Subkelas yang dipegang, hanya untuk PJ. */
  pjSubkelas?: string[];
  anggota: number;
  aktivitas: string;
  waktu: string;
  warna: "kuning" | "biru" | "lila" | "hijau";
};

export type CatatanProfil = {
  id: string;
  judul: string;
  isi: string;
  waktu: string;
  jenis: "materi" | "jadwal" | "tugas" | "anggota";
};

export type JadwalProfil = {
  id: string;
  hari: string;
  jam: string;
  kelas: string;
  subkelas: string;
  status: ScheduleStatus;
  catatan: string | null;
  terdekat?: boolean;
};

export type TugasProfil = {
  id: string;
  classId: string;
  judul: string;
  kelas: string;
  subkelas: string;
  deadline: string;
  terdekat?: boolean;
};
