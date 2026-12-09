"use client";

import { useMemo } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";

import { gayaWarnaSubkelas, namaHari } from "./bantuan";
import {
  bangunSelBulan,
  keUtcMs,
  kunciYmd,
  LABEL_HARI_SINGKAT,
  NAMA_BULAN,
  rentangMinggu,
  weekdayDariYmd,
  type TanggalYmd,
} from "./kalender-util";

/**
 * Mini kalender bulanan pemilih tanggal dengan sorotan baris minggu ini,
 * titik warna subkelas pada tanggal nyata yang memiliki pertemuan, serta titik
 * merah tenggat tugas. Dipakai bersama oleh Ringkasan Kelas dan Tab Jadwal.
 */
export function MiniKalenderBulan({
  hariIni,
  bulanTampil,
  dipilih,
  warnaSesiPerTanggal,
  jumlahTugasPerTanggal,
  sedangMemuat = false,
  saatPilihTanggal,
  saatGeserBulan,
  saatKembaliHariIni,
}: {
  hariIni: TanggalYmd;
  bulanTampil: { tahun: number; bulan: number };
  dipilih: TanggalYmd;
  /** Peta `YYYY-MM-DD` -> daftar warna hex subkelas untuk pertemuan aktif pada tanggal itu. */
  warnaSesiPerTanggal: Map<string, string[]>;
  jumlahTugasPerTanggal: Map<string, number>;
  sedangMemuat?: boolean;
  saatPilihTanggal: (t: TanggalYmd) => void;
  saatGeserBulan: (delta: number) => void;
  saatKembaliHariIni: () => void;
}) {
  const hariIniKunci = kunciYmd(hariIni);
  const dipilihKunci = kunciYmd(dipilih);
  const mingguIni = useMemo(() => rentangMinggu(hariIni), [hariIni]);
  const selBulan = useMemo(
    () => bangunSelBulan(bulanTampil.tahun, bulanTampil.bulan),
    [bulanTampil.bulan, bulanTampil.tahun],
  );

  const sedangHariIni = dipilihKunci === hariIniKunci;
  const diBulanIni =
    bulanTampil.tahun === hariIni.tahun && bulanTampil.bulan === hariIni.bulan;

  return (
    <div
      className={cn("kelas-kal-mini", sedangMemuat && "is-memuat")}
      aria-label="Pemilih tanggal kalender"
      aria-busy={sedangMemuat || undefined}
    >
      <div className="kelas-kal-mini__kepala">
        <strong className="kelas-kal-mini__bulan">
          {NAMA_BULAN[bulanTampil.bulan]} {bulanTampil.tahun}
        </strong>
        <div className="kelas-kal-mini__nav">
          {!sedangHariIni || !diBulanIni ? (
            <button
              type="button"
              className="kelas-kal-mini__hari-ini"
              onClick={saatKembaliHariIni}
            >
              Hari ini
            </button>
          ) : null}
          <button
            type="button"
            className="kelas-ikon-tombol"
            aria-label="Bulan sebelumnya"
            onClick={() => saatGeserBulan(-1)}
          >
            <ChevronLeft size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="kelas-ikon-tombol"
            aria-label="Bulan berikutnya"
            onClick={() => saatGeserBulan(1)}
          >
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="kelas-kal-mini__hari" aria-hidden="true">
        {LABEL_HARI_SINGKAT.map((h) => (
          <span key={h}>{h}</span>
        ))}
      </div>

      <div className="kelas-kal-mini__grid" role="grid" aria-label="Tanggal dalam bulan">
        {selBulan.map((sel) => {
          const k = kunciYmd(sel);
          const ms = keUtcMs(sel);
          const wd = weekdayDariYmd(sel);
          const adalahMingguIni = ms >= mingguIni.mulaiMs && ms <= mingguIni.akhirMs;
          const adalahHariIni = k === hariIniKunci;
          const adalahDipilih = k === dipilihKunci;
          const warnaSesi = warnaSesiPerTanggal.get(k) ?? [];
          const jmlTugas = jumlahTugasPerTanggal.get(k) ?? 0;

          return (
            <button
              key={k}
              type="button"
              className={cn(
                "kelas-kal-mini__sel",
                !sel.bulanIni && "is-luar",
                adalahMingguIni && "is-minggu-ini",
                adalahHariIni && "is-hari-ini",
                adalahDipilih && "is-dipilih",
              )}
              aria-pressed={adalahDipilih}
              aria-current={adalahHariIni ? "date" : undefined}
              aria-label={`${namaHari(wd)}, ${sel.tanggal} ${NAMA_BULAN[sel.bulan]} ${sel.tahun}${
                warnaSesi.length > 0 ? `, ${warnaSesi.length} pertemuan` : ""
              }${jmlTugas > 0 ? `, ${jmlTugas} tenggat` : ""}`}
              onClick={() => saatPilihTanggal(sel)}
            >
              <span className="kelas-kal-mini__angka">{sel.tanggal}</span>
              {warnaSesi.length > 0 || jmlTugas > 0 ? (
                <span className="kelas-kal-mini__titik" aria-hidden="true">
                  {warnaSesi.slice(0, 3).map((hex, idx) => (
                    <i
                      key={`${hex}-${idx}`}
                      className="is-subkelas"
                      style={gayaWarnaSubkelas(hex)}
                    />
                  ))}
                  {jmlTugas > 0 ? <i className="is-tugas" /> : null}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="kelas-kal-mini__legenda" aria-hidden="true">
        <span>
          <i className="kelas-kal-mini__sampel is-minggu" />
          Minggu ini
        </span>
        <span>
          <i className="kelas-kal-mini__sampel is-sesi" />
          Ada jadwal
        </span>
        <span>
          <i className="kelas-kal-mini__sampel is-tugas" />
          Tenggat
        </span>
      </div>
    </div>
  );
}
