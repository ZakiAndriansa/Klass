import type { CSSProperties } from "react";
import type { ClassStyle } from "@/types/api/class";
import type { MaterialDto } from "@/types/api/material";
import { weekdayOf, type ScheduleStatus } from "@/types/api/schedule";
import { SUBCLASS_COLOR_PALETTE } from "@/types/api/subclass";

import type { HariKelas, JadwalItem, JenisMateri, StatusTugas, WarnaKelas } from "./tipe";

/**
 * 30 pilihan warna unik subkelas (8 warna bawaan backend + 22 warna tambahan
 * yang kontras dan mudah dibedakan satu sama lain di kalender & kartu).
 */
export const PALET_WARNA_SUBKELAS: readonly string[] = [
  ...SUBCLASS_COLOR_PALETTE,
  "#2563EB",
  "#DC2626",
  "#16A34A",
  "#EA580C",
  "#7C3AED",
  "#0D9488",
  "#DB2777",
  "#CA8A04",
  "#0EA5E9",
  "#E11D48",
  "#65A30D",
  "#D97706",
  "#6366F1",
  "#06B6D4",
  "#A855F7",
  "#10B981",
  "#F43F5E",
  "#0284C7",
  "#84CC16",
  "#9333EA",
  "#C026D3",
  "#64748B",
];

/** Memasang warna hex subkelas ke variabel CSS lokal `--warna-subkelas`. */
export function gayaWarnaSubkelas(color: string | null | undefined): CSSProperties | undefined {
  if (!color) return undefined;
  return { "--warna-subkelas": color } as CSSProperties;
}

const NAMA_BULAN_SINGKAT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

const NAMA_BULAN_PANJANG = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

/** Memformat tanggal kalender `YYYY-MM-DD` menjadi `Senin, 7 Des` tanpa geser zona waktu. */
export function formatTanggalSingkatYmd(ymd: string): string {
  const [, m, d] = ymd.split("-").map(Number);
  const hari = namaHari(weekdayOf(ymd));
  return `${hari}, ${d} ${NAMA_BULAN_SINGKAT[(m ?? 1) - 1] ?? ""}`;
}

/** Memformat tanggal kalender `YYYY-MM-DD` menjadi `Senin, 7 Desember 2026` tanpa geser zona waktu. */
export function formatTanggalLengkapYmd(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const hari = namaHari(weekdayOf(ymd));
  return `${hari}, ${d} ${NAMA_BULAN_PANJANG[(m ?? 1) - 1] ?? ""} ${y}`;
}

/**
 * Memetakan 5 field tema kelas (`ClassStyle`, PRD F6) ke variabel CSS lokal
 * `.kelas-*` agar tetap harmonis dengan token `--ds-*` design system Klass.
 *
 * - `color` -> `--kelas-aksen`, `--kelas-aksen-lembut`, `--kelas-aksen-garis`
 * - `textColor` -> `--kelas-aksen-teks` (sudah divalidasi WCAG >= 4,5:1)
 * - `backgroundUrl` -> `--kelas-latar-gambar` (ditimpa lapisan kertas semi-transparan)
 * - `logoUrl` & `bannerUrl` dirender sebagai elemen `<img>` di hero/kartu.
 */
export function gayaTemaKelas(style: ClassStyle | null | undefined): CSSProperties | undefined {
  if (!style) return undefined;

  const vars: Record<string, string> = {
    "--kelas-aksen": style.color,
    "--kelas-aksen-teks": style.textColor,
    "--kelas-aksen-lembut": `color-mix(in srgb, ${style.color} 22%, var(--ds-color-paper-surface))`,
    "--kelas-aksen-garis": `color-mix(in srgb, ${style.color} 72%, var(--ds-color-border-ink))`,
  };

  if (style.backgroundUrl) {
    vars["--kelas-latar-gambar"] = `url("${style.backgroundUrl.replace(/"/g, '\\"')}")`;
  }

  return vars as CSSProperties;
}

export const URUTAN_HARI: HariKelas[] = [
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
  "Minggu",
];

const DAFTAR_WARNA: WarnaKelas[] = ["kuning", "biru", "lila", "hijau"];

export const labelStatus: Record<StatusTugas, string> = {
  todo: "Belum mulai",
  doing: "Sedang dikerjakan",
  done: "Selesai",
};

export const URUTAN_STATUS_JADWAL: ScheduleStatus[] = ["offline", "online", "hybrid"];

export const labelStatusJadwal: Record<ScheduleStatus, string> = {
  offline: "Offline",
  online: "Online",
  hybrid: "Hybrid",
};

export const kelasLencanaStatusJadwal: Record<ScheduleStatus, string> = {
  offline: "kelas-lencana--netral",
  online: "kelas-lencana--biru",
  hybrid: "kelas-lencana--kuning",
};

/** Memetakan ID (kelas atau subkelas) secara deterministik ke salah satu aksen Klass. */
export function warnaDariId(id: string): WarnaKelas {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return DAFTAR_WARNA[hash % DAFTAR_WARNA.length] ?? "kuning";
}

/** Mengubah angka `weekday` (1 = Senin .. 7 = Minggu) menjadi nama hari. */
export function namaHari(weekday: number): HariKelas {
  return URUTAN_HARI[weekday - 1] ?? "Senin";
}

/** Mengubah nama hari kembali ke angka `weekday` (1..7). */
export function weekdayDariHari(hari: HariKelas): number {
  const idx = URUTAN_HARI.indexOf(hari);
  return idx >= 0 ? idx + 1 : 1;
}

/** Mengembalikan angka `weekday` (1..7) hari ini pada zona waktu Asia/Jakarta. */
export function weekdayHariIni(sekarang = new Date()): number {
  const kode = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    timeZone: "Asia/Jakarta",
  }).format(sekarang);

  const peta: Record<string, number> = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7,
  };

  return peta[kode] ?? 1;
}

/**
 * Sesi terdekat dari `hariIni`, dihitung dalam satu minggu berulang.
 *
 * Jadwal kelas adalah jadwal mingguan tetap, jadi hari yang sudah lewat
 * dianggap minggu depan. Sesi di hari yang sama tetap ditampilkan lebih dulu.
 */
export function sesiBerikutnya(
  jadwal: JadwalItem[],
  hariIni: HariKelas,
  batas = 2,
): JadwalItem[] {
  const indeksHariIni = URUTAN_HARI.indexOf(hariIni);

  return [...jadwal]
    .sort((a, b) => {
      const jarakA = (URUTAN_HARI.indexOf(a.hari) - indeksHariIni + 7) % 7;
      const jarakB = (URUTAN_HARI.indexOf(b.hari) - indeksHariIni + 7) % 7;
      if (jarakA !== jarakB) return jarakA - jarakB;
      return a.startTime.localeCompare(b.startTime);
    })
    .slice(0, batas);
}

/** Menghitung total durasi (dalam jam, 1 angka di belakang koma) dari daftar jadwal. */
export function totalJamJadwal(jadwal: Pick<JadwalItem, "startTime" | "endTime">[]): string {
  const totalMenit = jadwal.reduce((jumlah, item) => {
    const [jamMulai, menitMulai] = item.startTime.split(":").map(Number);
    const [jamSelesai, menitSelesai] = item.endTime.split(":").map(Number);
    const durasi = jamSelesai * 60 + menitSelesai - (jamMulai * 60 + menitMulai);
    return jumlah + (Number.isFinite(durasi) && durasi > 0 ? durasi : 0);
  }, 0);

  if (totalMenit === 0) return "0 jam";
  const jam = totalMenit / 60;
  return Number.isInteger(jam) ? `${jam} jam` : `${jam.toFixed(1).replace(".", ",")} jam`;
}

/** Menentukan jenis tampilan materi dari `fileType` foto atau pola URL tautan. */
export function jenisDariMateri(
  materi: Pick<MaterialDto, "fileType" | "linkUrl" | "fileUrl">,
): JenisMateri {
  if (materi.fileType?.startsWith("image/")) return "foto";

  const url = (materi.linkUrl ?? materi.fileUrl ?? "").toLowerCase();
  if (/\.(pdf)(\?|$|#)/.test(url) || url.includes("drive.google.com/file")) return "pdf";
  if (
    url.includes("youtube.com") ||
    url.includes("youtu.be") ||
    url.includes("vimeo.com") ||
    url.includes("loom.com")
  ) {
    return "video";
  }
  if (
    url.includes("docs.google.com/presentation") ||
    url.includes("slides.") ||
    url.includes("canva.com/design") ||
    /\.(ppt|pptx)(\?|$|#)/.test(url)
  ) {
    return "slide";
  }

  return "tautan";
}

/**
 * Alamat foto materi yang aman dipakai di `<img src>` agar selalu same-origin
 * dengan cookie sesi Better Auth (tidak terhalang perbedaan port/host `NEXT_PUBLIC_APP_URL`).
 */
export function urlFotoMateri(
  materi: Pick<MaterialDto, "id" | "subclassId" | "fileType" | "fileUrl">,
): string | null {
  if (materi.fileType?.startsWith("image/")) {
    return `/api/v1/subclasses/${materi.subclassId}/materials/${materi.id}/photo`;
  }
  return null;
}

/** Format tanggal singkat bahasa Indonesia (mis. "7 Des 2026"). */
export function formatTanggal(iso: string): string {
  const tanggal = new Date(iso);
  if (Number.isNaN(tanggal.getTime())) return iso;

  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(tanggal);
}

/** Format tanggal + jam WIB (mis. "7 Des 2026, 23.59 WIB"). */
export function formatTanggalJam(iso: string): string {
  const tanggal = new Date(iso);
  if (Number.isNaN(tanggal.getTime())) return iso;

  const teks = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(tanggal);

  return `${teks} WIB`;
}

/** Format ukuran berkas agar mudah dibaca manusia. */
export function formatUkuranBerkas(bytes: number | null): string {
  if (bytes === null || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

/** Mengambil pesan galat validasi zod pertama untuk suatu field. */
export function pesanField(details: unknown, field: string): string | null {
  if (!details || typeof details !== "object") return null;
  const nilai = (details as Record<string, unknown>)[field];
  if (!Array.isArray(nilai) || nilai.length === 0) return null;
  return typeof nilai[0] === "string" ? nilai[0] : null;
}

/** Cek apakah materi tergolong baru (diunggah dalam 7 hari terakhir). */
export function apakahBaru(iso: string, sekarang = Date.now()): boolean {
  const waktu = Date.parse(iso);
  if (Number.isNaN(waktu)) return false;
  return sekarang - waktu <= 7 * 24 * 60 * 60 * 1000;
}

/** Persentase tugas selesai dari daftar tugas dan peta status pribadi. */
export function hitungProgres(
  tugas: { id: string }[],
  status: Record<string, StatusTugas>,
): number {
  if (tugas.length === 0) return 0;
  const selesai = tugas.filter((item) => (status[item.id] ?? "todo") === "done").length;
  return Math.round((selesai / tugas.length) * 100);
}

export function inisial(nama: string): string {
  return nama
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((bagian) => bagian[0]?.toUpperCase() ?? "")
    .join("");
}
