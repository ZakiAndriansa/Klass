import type { AdminInviteDto } from "@/types/api/admin-invite";
import type { ClassRequestDto } from "@/types/api/class";
import type { PosterDto } from "@/types/api/poster";

/**
 * Tipe tampilan untuk Meja (`/dashboard` pengguna) dan Loket (`/dashboard` superadmin),
 * diturunkan langsung dari DTO API v1.
 */

export type WarnaMeja = "kuning" | "biru" | "lila" | "hijau";

export type ItemAgenda = {
  id: string;
  jam: string;
  judul: string;
  keterangan: string;
  jenis: "sesi" | "tugas";
  warna: WarnaMeja;
  href: string;
  mendesak?: boolean;
};

export type HariMeja = {
  id: string;
  label: string;
  jumlah: number;
  warna: WarnaMeja[];
  ini?: boolean;
};

export type Perhatian = {
  id: string;
  judul: string;
  kelas: string;
  tenggat: string;
  lewat?: boolean;
  warna: WarnaMeja;
  href: string;
};

export type KelasMeja = {
  id: string;
  nama: string;
  peran: string;
  warna: WarnaMeja;
  baru: number;
  href: string;
};

export type KabarMeja = {
  id: string;
  jenis: "materi" | "jadwal" | "tugas" | "pengumuman";
  judul: string;
  kelas: string;
  waktu: string;
  warna: WarnaMeja;
  href: string;
};

export type MejaData = {
  tanggal: string;
  agenda: ItemAgenda[];
  minggu: HariMeja[];
  perhatian: Perhatian[];
  kelas: KelasMeja[];
  kabar: KabarMeja[];
  pengajuan: ClassRequestDto[];
  undangan: AdminInviteDto[];
};

export type AntreanLoketItem = ClassRequestDto & {
  umurJam: number;
  diajukan: string;
};

export type KondisiLoket = {
  databaseSehat: boolean;
  kelasAktif: number;
  posterAktif: number;
  undanganMenunggu: number;
};

export type LoketData = {
  pending: AntreanLoketItem[];
  aktif: AntreanLoketItem[];
  ditolak: AntreanLoketItem[];
  diarsipkan: AntreanLoketItem[];
  undangan: AdminInviteDto[];
  poster: PosterDto[];
  kondisi: KondisiLoket;
};
