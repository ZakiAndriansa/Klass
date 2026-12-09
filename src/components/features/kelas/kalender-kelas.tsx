"use client";

import Link from "next/link";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  Building2,
  Calendar,
  CalendarDays,
  CalendarOff,
  Clock,
  Laptop,
  ListChecks,
  MapPin,
  Repeat,
  Users,
  Video,
} from "lucide-react";

import { FieldError } from "@/components/shared/form";
import { TeksDenganTautan } from "@/components/shared/tautan-ringkas";
import { api, ApiError } from "@/lib/api-client";
import { adaTautan } from "@/lib/tautan-ringkas";
import { cn } from "@/lib/utils";
import type { ScheduleOccurrenceDto, ScheduleStatus } from "@/types/api/schedule";

import {
  formatTanggalSingkatYmd,
  gayaWarnaSubkelas,
  kelasLencanaStatusJadwal,
  labelStatusJadwal,
  namaHari,
} from "./bantuan";
import {
  keUtcMs,
  kunciYmd,
  NAMA_BULAN,
  rentangGridBulan,
  rentangMinggu,
  tanggalJakarta,
  weekdayDariYmd,
  type TanggalYmd,
} from "./kalender-util";
import { MiniKalenderBulan } from "./mini-kalender";
import type { SubkelasItem, TugasItem } from "./tipe";

function IkonStatus({ status }: { status: ScheduleStatus }) {
  if (status === "online") return <Video size={12} aria-hidden="true" />;
  if (status === "hybrid") return <Laptop size={12} aria-hidden="true" />;
  return <Building2 size={12} aria-hidden="true" />;
}

/**
 * Kalender interaktif di Ringkasan Kelas (berbasis endpoint kalender nyata):
 * - Kiri (1/4): mini kalender bulanan dengan sorotan minggu ini + titik warna subkelas per tanggal nyata.
 * - Kanan (3/4): pertemuan nyata pada tanggal yang dipilih (termasuk tanda dipindah/ditiadakan) + tenggat tugas.
 */
export function KalenderKelas({
  classId,
  pertemuanAwal,
  rentangKalenderAwal,
  subkelas,
  tugas,
  sekarangMs,
}: {
  classId: string;
  pertemuanAwal: ScheduleOccurrenceDto[];
  rentangKalenderAwal: { from: string; to: string };
  subkelas: SubkelasItem[];
  tugas: TugasItem[];
  sekarangMs: number;
}) {
  const hariIniYmd = useMemo(() => tanggalJakarta(sekarangMs), [sekarangMs]);
  const hariIniKunci = kunciYmd(hariIniYmd);
  const mingguIni = useMemo(() => rentangMinggu(hariIniYmd), [hariIniYmd]);

  const [bulanTampil, setBulanTampil] = useState<{ tahun: number; bulan: number }>({
    tahun: hariIniYmd.tahun,
    bulan: hariIniYmd.bulan,
  });
  const [dipilih, setDipilih] = useState<TanggalYmd>(hariIniYmd);
  const [pertemuan, setPertemuan] = useState<ScheduleOccurrenceDto[]>(pertemuanAwal);
  const [rentangDimuat, setRentangDimuat] = useState(rentangKalenderAwal);
  const [memuat, setMemuat] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const reqIdRef = useRef(0);

  const petaPj = useMemo(
    () => new Map(subkelas.map((s) => [s.id, s.pj.map((p) => p.name)])),
    [subkelas],
  );

  const muatRentang = useCallback(
    async (from: string, to: string) => {
      const id = ++reqIdRef.current;
      setMemuat(true);
      setGalat(null);
      try {
        const qs = new URLSearchParams({ from, to });
        const { data } = await api<ScheduleOccurrenceDto[]>(
          `/classes/${classId}/schedules/calendar?${qs.toString()}`,
        );
        if (id !== reqIdRef.current) return;
        setPertemuan(data);
        setRentangDimuat({ from, to });
      } catch (kesalahan) {
        if (id !== reqIdRef.current) return;
        setGalat(
          kesalahan instanceof ApiError ? kesalahan.message : "Gagal memuat kalender jadwal.",
        );
      } finally {
        if (id === reqIdRef.current) setMemuat(false);
      }
    },
    [classId],
  );

  const pertemuanPerTanggal = useMemo(() => {
    const peta = new Map<string, ScheduleOccurrenceDto[]>();
    for (const occ of pertemuan) {
      const daftar = peta.get(occ.date) ?? [];
      daftar.push(occ);
      peta.set(occ.date, daftar);
    }
    return peta;
  }, [pertemuan]);

  const warnaSesiPerTanggal = useMemo(() => {
    const peta = new Map<string, string[]>();
    for (const [tgl, daftar] of pertemuanPerTanggal) {
      const warnaUnik: string[] = [];
      for (const occ of daftar) {
        if (occ.cancelled) continue;
        if (!warnaUnik.includes(occ.subclassColor)) {
          warnaUnik.push(occ.subclassColor);
        }
      }
      if (warnaUnik.length > 0) peta.set(tgl, warnaUnik);
    }
    return peta;
  }, [pertemuanPerTanggal]);

  const tugasPerTanggal = useMemo(() => {
    const peta = new Map<string, TugasItem[]>();
    for (const item of tugas) {
      const ms = Date.parse(item.dueAt);
      if (Number.isNaN(ms)) continue;
      const k = kunciYmd(tanggalJakarta(ms));
      const daftar = peta.get(k) ?? [];
      daftar.push(item);
      peta.set(k, daftar);
    }
    return peta;
  }, [tugas]);

  const jumlahTugasPerTanggal = useMemo(() => {
    const peta = new Map<string, number>();
    for (const [k, daftar] of tugasPerTanggal) peta.set(k, daftar.length);
    return peta;
  }, [tugasPerTanggal]);

  const dipilihKunci = kunciYmd(dipilih);
  const dipilihMs = keUtcMs(dipilih);
  const dipilihWeekday = weekdayDariYmd(dipilih);
  const namaHariDipilih = namaHari(dipilihWeekday);
  const sesiDipilih = pertemuanPerTanggal.get(dipilihKunci) ?? [];
  const sesiAktifDipilih = sesiDipilih.filter((item) => !item.cancelled);
  const tugasDipilih = tugasPerTanggal.get(dipilihKunci) ?? [];

  const sedangHariIni = dipilihKunci === hariIniKunci;
  const dalamMingguIni = dipilihMs >= mingguIni.mulaiMs && dipilihMs <= mingguIni.akhirMs;

  function pindahBulan(tahun: number, bulan: number) {
    setBulanTampil({ tahun, bulan });
    const target = rentangGridBulan(tahun, bulan);
    if (target.from < rentangDimuat.from || target.to > rentangDimuat.to) {
      void muatRentang(target.from, target.to);
    }
  }

  function geserBulan(delta: number) {
    const d = new Date(Date.UTC(bulanTampil.tahun, bulanTampil.bulan + delta, 1));
    pindahBulan(d.getUTCFullYear(), d.getUTCMonth());
  }

  function pilihTanggal(t: TanggalYmd) {
    setDipilih(t);
    if (t.tahun !== bulanTampil.tahun || t.bulan !== bulanTampil.bulan) {
      pindahBulan(t.tahun, t.bulan);
    }
  }

  function kembaliKeHariIni() {
    setDipilih(hariIniYmd);
    if (bulanTampil.tahun !== hariIniYmd.tahun || bulanTampil.bulan !== hariIniYmd.bulan) {
      pindahBulan(hariIniYmd.tahun, hariIniYmd.bulan);
    }
  }

  return (
    <section className="kelas-panel kelas-span-12" aria-labelledby="judul-kalender-minggu">
      <div className="kelas-panel__kepala">
        <div className="kelas-panel__judul-grup">
          <h2 id="judul-kalender-minggu" className="kelas-panel__judul">
            <CalendarDays size={18} aria-hidden="true" />
            Kalender &amp; jadwal
          </h2>
        </div>
        <Link className="kelas-tautan-kecil" href={`/classes/${classId}/schedule`}>
          Kelola jadwal
        </Link>
      </div>

      {galat ? <FieldError>{galat}</FieldError> : null}

      <div className="kelas-kal-split">
        <MiniKalenderBulan
          hariIni={hariIniYmd}
          bulanTampil={bulanTampil}
          dipilih={dipilih}
          warnaSesiPerTanggal={warnaSesiPerTanggal}
          jumlahTugasPerTanggal={jumlahTugasPerTanggal}
          sedangMemuat={memuat}
          saatPilihTanggal={pilihTanggal}
          saatGeserBulan={geserBulan}
          saatKembaliHariIni={kembaliKeHariIni}
        />

        <div className="kelas-kal-detail" aria-live="polite">
          <div className="kelas-kal-detail__kepala">
            <div className="kelas-kal-detail__judul-grup">
              <h3 className="kelas-kal-detail__tanggal">
                {namaHariDipilih}, {dipilih.tanggal} {NAMA_BULAN[dipilih.bulan]} {dipilih.tahun}
              </h3>
              {sedangHariIni ? (
                <span className="kelas-lencana kelas-lencana--kuning">Hari ini</span>
              ) : dalamMingguIni ? (
                <span className="kelas-lencana kelas-lencana--biru">Minggu ini</span>
              ) : null}
            </div>
            <span className="kelas-kal-detail__hitung">
              {memuat
                ? "Memuat…"
                : sesiAktifDipilih.length > 0
                  ? `${sesiAktifDipilih.length} sesi`
                  : "Kosong"}
            </span>
          </div>

          {sesiDipilih.length > 0 ? (
            <ul className="kelas-kal-detail__daftar">
              {sesiDipilih.map((item) => {
                const berisiTautan = item.note ? adaTautan(item.note) : false;
                const pjNames = petaPj.get(item.subclassId) ?? [];
                const dipindah = !item.cancelled && item.date !== item.originalDate;

                return (
                  <li
                    key={`${item.scheduleId}-${item.originalDate}`}
                    className={cn("kelas-jadwal-baris", item.cancelled && "is-dibatalkan")}
                  >
                    <div className="kelas-jadwal-baris__jam">
                      <strong>{item.startTime}</strong>
                      <span>{item.endTime}</span>
                    </div>

                    <span
                      className="kelas-jadwal-baris__aksen kelas-pita--subkelas"
                      style={gayaWarnaSubkelas(item.subclassColor)}
                      aria-hidden="true"
                    />

                    <div className="kelas-jadwal-baris__utama">
                      <div className="kelas-jadwal-baris__atas">
                        <span
                          className={cn(
                            "kelas-jadwal-baris__mapel",
                            item.cancelled && "is-dicoret",
                          )}
                        >
                          {item.subclassName}
                        </span>

                        {item.cancelled ? (
                          <span className="kelas-lencana kelas-lencana--bahaya">
                            <CalendarOff size={11} aria-hidden="true" />
                            Tidak ada kelas
                          </span>
                        ) : (
                          <span
                            className={cn(
                              "kelas-lencana",
                              kelasLencanaStatusJadwal[item.status],
                            )}
                          >
                            <IkonStatus status={item.status} />
                            {labelStatusJadwal[item.status]}
                          </span>
                        )}

                        <span className="kelas-lencana kelas-lencana--netral">
                          {item.repeat === "weekly" ? (
                            <>
                              <Repeat size={11} aria-hidden="true" />
                              Rutin
                            </>
                          ) : (
                            <>
                              <Calendar size={11} aria-hidden="true" />
                              Sekali
                            </>
                          )}
                        </span>

                        {dipindah ? (
                          <span className="kelas-lencana kelas-lencana--kuning">
                            Dipindah dari {formatTanggalSingkatYmd(item.originalDate)}
                          </span>
                        ) : item.isException && !item.cancelled ? (
                          <span className="kelas-lencana kelas-lencana--biru">
                            Diubah khusus hari ini
                          </span>
                        ) : null}
                      </div>

                      {!item.cancelled && item.note ? (
                        <p
                          className={cn(
                            "kelas-jadwal-baris__catatan",
                            berisiTautan && "kelas-jadwal-baris__catatan--tautan",
                          )}
                        >
                          <MapPin
                            size={berisiTautan ? 20 : 14}
                            strokeWidth={berisiTautan ? 2 : 2.1}
                            aria-hidden="true"
                          />
                          <span className="kelas-jadwal-baris__catatan-isi">
                            <TeksDenganTautan teks={item.note} />
                          </span>
                        </p>
                      ) : null}

                      <p className="kelas-jadwal-baris__meta">
                        <Clock size={14} aria-hidden="true" />
                        {item.startTime}–{item.endTime} WIB
                        {pjNames.length > 0 ? (
                          <>
                            <span>·</span>
                            <Users size={14} aria-hidden="true" />
                            PJ {pjNames.join(", ")}
                          </>
                        ) : null}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="kelas-kosong kelas-kosong--kecil kelas-kal-detail__kosong">
              <CalendarDays size={20} aria-hidden="true" />
              <p>
                Tidak ada jadwal kelas pada {namaHariDipilih}, {dipilih.tanggal}{" "}
                {NAMA_BULAN[dipilih.bulan]}. Pilih tanggal bertitik warna di kalender atau buka
                halaman jadwal.
              </p>
              <Link className="btn btn--secondary btn--sm" href={`/classes/${classId}/schedule`}>
                Buka halaman jadwal
              </Link>
            </div>
          )}

          {tugasDipilih.length > 0 ? (
            <div className="kelas-kal-detail__tugas">
              <span className="kelas-kal-detail__tugas-label">
                <ListChecks size={13} aria-hidden="true" />
                Tenggat tugas pada tanggal ini
              </span>
              <ul>
                {tugasDipilih.map((t) => (
                  <li key={t.id}>
                    <Link href={`/classes/${classId}/progress`}>
                      <strong>{t.title}</strong>
                      <span>
                        {t.subclassName} · {t.deadline}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
