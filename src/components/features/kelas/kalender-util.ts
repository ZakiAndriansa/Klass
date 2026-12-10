/**
 * Helper kalender murni (aman dipakai di Server Component maupun Client Component).
 *
 * Dipisah dari `mini-kalender.tsx` ("use client") agar Server Component seperti
 * `muat-kelas.ts` dan `profile/page.tsx` bisa memanggilnya langsung tanpa
 * menyentuh batas modul klien Next.js.
 */

export const LABEL_HARI_SINGKAT = ["Sn", "Sl", "Rb", "Km", "Jm", "Sb", "Mg"] as const;

export const NAMA_BULAN = [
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

export type TanggalYmd = {
  tahun: number;
  bulan: number; // 0..11
  tanggal: number; // 1..31
};

export function kunciYmd(t: TanggalYmd): string {
  const mm = String(t.bulan + 1).padStart(2, "0");
  const dd = String(t.tanggal).padStart(2, "0");
  return `${t.tahun}-${mm}-${dd}`;
}

export function parseYmd(ymd: string): TanggalYmd {
  const [y, m, d] = ymd.split("-").map(Number);
  return { tahun: y ?? 2026, bulan: (m ?? 1) - 1, tanggal: d ?? 1 };
}

export function keUtcMs(t: TanggalYmd): number {
  return Date.UTC(t.tahun, t.bulan, t.tanggal);
}

export function dariUtcMs(ms: number): TanggalYmd {
  const d = new Date(ms);
  return {
    tahun: d.getUTCFullYear(),
    bulan: d.getUTCMonth(),
    tanggal: d.getUTCDate(),
  };
}

/** Menggeser tanggal sebanyak `deltaHari` hari (positif/negatif). */
export function geserTanggal(t: TanggalYmd, deltaHari: number): TanggalYmd {
  return dariUtcMs(keUtcMs(t) + deltaHari * 24 * 60 * 60 * 1000);
}

/** Mengembalikan 1 (Senin) .. 7 (Minggu) untuk tanggal kalender tertentu. */
export function weekdayDariYmd(t: TanggalYmd): number {
  const jsDay = new Date(keUtcMs(t)).getUTCDay(); // 0 = Min .. 6 = Sab
  return jsDay === 0 ? 7 : jsDay;
}

/** Mengambil tanggal lokal Asia/Jakarta dalam bentuk `TanggalYmd` dari epoch ms. */
export function tanggalJakarta(ms: number): TanggalYmd {
  const teks = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(ms));
  return parseYmd(teks);
}

/** Mengembalikan tanggal hari ini di Asia/Jakarta (`YYYY-MM-DD`). */
export function kunciHariIniJakarta(sekarang = new Date()): string {
  return kunciYmd(tanggalJakarta(sekarang.getTime()));
}

/** Rentang [Senin 00:00 UTC, Minggu 00:00 UTC] dari minggu yang memuat `acuan`. */
export function rentangMinggu(acuan: TanggalYmd): { mulaiMs: number; akhirMs: number } {
  const wd = weekdayDariYmd(acuan);
  const acuanMs = keUtcMs(acuan);
  const satuHari = 24 * 60 * 60 * 1000;
  const mulaiMs = acuanMs - (wd - 1) * satuHari;
  const akhirMs = mulaiMs + 6 * satuHari;
  return { mulaiMs, akhirMs };
}

/** Daftar 7 tanggal (`TanggalYmd`) Senin sampai Minggu yang memuat `acuan`. */
export function daftarHariMinggu(acuan: TanggalYmd): TanggalYmd[] {
  const { mulaiMs } = rentangMinggu(acuan);
  const satuHari = 24 * 60 * 60 * 1000;
  return Array.from({ length: 7 }, (_, i) => dariUtcMs(mulaiMs + i * satuHari));
}

/** Membangun sel kalender bulanan (mulai Senin, kelipatan 7 hari). */
export function bangunSelBulan(
  tahun: number,
  bulan: number,
): (TanggalYmd & { bulanIni: boolean })[] {
  const awalBulan: TanggalYmd = { tahun, bulan, tanggal: 1 };
  const offsetMulai = weekdayDariYmd(awalBulan) - 1; // 0..6
  const hariDiBulan = new Date(Date.UTC(tahun, bulan + 1, 0)).getUTCDate();
  const totalSel = Math.ceil((offsetMulai + hariDiBulan) / 7) * 7;
  const awalGridMs = keUtcMs(awalBulan) - offsetMulai * 24 * 60 * 60 * 1000;
  const satuHari = 24 * 60 * 60 * 1000;

  const sel: (TanggalYmd & { bulanIni: boolean })[] = [];
  for (let i = 0; i < totalSel; i += 1) {
    const t = dariUtcMs(awalGridMs + i * satuHari);
    sel.push({
      ...t,
      bulanIni: t.tahun === tahun && t.bulan === bulan,
    });
  }
  return sel;
}

/** Rentang `from`..`to` (YYYY-MM-DD) seluruh sel yang terlihat di grid bulan (28–42 hari, <= 62 hari). */
export function rentangGridBulan(tahun: number, bulan: number): { from: string; to: string } {
  const sel = bangunSelBulan(tahun, bulan);
  return {
    from: kunciYmd(sel[0]),
    to: kunciYmd(sel[sel.length - 1]),
  };
}
