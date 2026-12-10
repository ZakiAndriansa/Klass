"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Building2,
  Calendar,
  CalendarDays,
  CalendarOff,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Filter,
  Laptop,
  ListChecks,
  MapPin,
  Pencil,
  Plus,
  Repeat,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Users,
  Video,
} from "lucide-react";

import { Dialog } from "@/components/shared/dialog";
import {
  Field,
  FieldError,
  FieldHint,
  FieldInput,
  FieldLabel,
  FieldSelect,
} from "@/components/shared/form";
import { TeksDenganTautan } from "@/components/shared/tautan-ringkas";
import { ToastRegion, useToast } from "@/components/shared/toast";
import { TombolKertas } from "@/components/shared/tombol-kertas";
import { api, ApiError } from "@/lib/api-client";
import { bolehKelolaSubkelas, type AksesKelas } from "@/lib/akses-kelas";
import { adaTautan } from "@/lib/tautan-ringkas";
import { cn } from "@/lib/utils";
import {
  addDays,
  weekdayOf,
  type ScheduleDto,
  type ScheduleExceptionDto,
  type ScheduleOccurrenceDto,
  type ScheduleStatus,
} from "@/types/api/schedule";

import {
  formatTanggalLengkapYmd,
  formatTanggalSingkatYmd,
  gayaWarnaSubkelas,
  kelasLencanaStatusJadwal,
  labelStatusJadwal,
  namaHari,
  pesanField,
  totalJamJadwal,
  URUTAN_HARI,
  URUTAN_STATUS_JADWAL,
} from "./bantuan";
import {
  daftarHariMinggu,
  geserTanggal,
  keUtcMs,
  kunciYmd,
  NAMA_BULAN,
  parseYmd,
  rentangGridBulan,
  rentangMinggu,
  tanggalJakarta,
  weekdayDariYmd,
  type TanggalYmd,
} from "./kalender-util";
import { MiniKalenderBulan } from "./mini-kalender";
import type { SubkelasItem, TugasItem } from "./tipe";

type ModeTampilan = "harian" | "seminggu";

const PRESET_SLOT = [
  { label: "07:30–09:10", mulai: "07:30", selesai: "09:10" },
  { label: "08:00–09:40", mulai: "08:00", selesai: "09:40" },
  { label: "10:00–11:40", mulai: "10:00", selesai: "11:40" },
  { label: "13:00–14:40", mulai: "13:00", selesai: "14:40" },
  { label: "15:30–17:10", mulai: "15:30", selesai: "17:10" },
] as const;

const PRESET_DURASI = [
  { label: "+1 SKS (50m)", menit: 50 },
  { label: "+2 SKS (100m)", menit: 100 },
  { label: "+3 SKS (150m)", menit: 150 },
] as const;

function keMenit(jam: string): number {
  const [h, m] = jam.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

function tambahMenit(jamMulai: string, durasiMenit: number): string {
  const total = Math.min(23 * 60 + 59, keMenit(jamMulai) + durasiMenit);
  const h = String(Math.floor(total / 60)).padStart(2, "0");
  const m = String(total % 60).padStart(2, "0");
  return `${h}:${m}`;
}

function IkonStatusJadwal({ status, size = 12 }: { status: ScheduleStatus; size?: number }) {
  if (status === "online") return <Video size={size} aria-hidden="true" />;
  if (status === "hybrid") return <Laptop size={size} aria-hidden="true" />;
  return <Building2 size={size} aria-hidden="true" />;
}

/**
 * Halaman Jadwal lengkap berbasis kalender nyata (`GET /classes/{id}/schedules/calendar`):
 * - Kiri (1/4): mini kalender bulanan (sorotan minggu ini + titik warna asli subkelas per tanggal) + filter + info PJ.
 * - Kanan (3/4): mode Per tanggal & Seminggu (Sen–Min) dengan navigasi minggu.
 * - Tambah jadwal: default **Sekali saja** (tanggal terpilih) + opsi **Rutin tiap minggu**.
 * - Ubah jadwal mingguan: pilihan gaya Google Calendar (**Pertemuan ini saja** vs **Semua minggu**),
 *   plus aksi tiadakan pertemuan & kembalikan ke jadwal biasa.
 */
export function JadwalKelas({
  classId,
  pertemuanAwal,
  rentangKalenderAwal,
  subkelas,
  tugas,
  akses,
  sekarangMs,
}: {
  classId: string;
  pertemuanAwal: ScheduleOccurrenceDto[];
  rentangKalenderAwal: { from: string; to: string };
  subkelas: SubkelasItem[];
  tugas: TugasItem[];
  akses: AksesKelas;
  sekarangMs: number;
}) {
  const router = useRouter();
  const { daftar: daftarToast, tampilkan, tutup } = useToast();

  const hariIniYmd = useMemo(() => tanggalJakarta(sekarangMs), [sekarangMs]);
  const hariIniKunci = kunciYmd(hariIniYmd);
  const mingguIni = useMemo(() => rentangMinggu(hariIniYmd), [hariIniYmd]);

  const [mode, setMode] = useState<ModeTampilan>("harian");
  const [bulanTampil, setBulanTampil] = useState<{ tahun: number; bulan: number }>({
    tahun: hariIniYmd.tahun,
    bulan: hariIniYmd.bulan,
  });
  const [dipilih, setDipilih] = useState<TanggalYmd>(hariIniYmd);
  const [filterSubkelas, setFilterSubkelas] = useState<string>("semua");
  const [filterStatus, setFilterStatus] = useState<ScheduleStatus | "semua">("semua");

  const [pertemuan, setPertemuan] = useState<ScheduleOccurrenceDto[]>(pertemuanAwal);
  const [rentangDimuat, setRentangDimuat] = useState(rentangKalenderAwal);
  const [memuatKalender, setMemuatKalender] = useState(false);
  const [galatKalender, setGalatKalender] = useState<string | null>(null);
  const reqIdRef = useRef(0);

  const [tambahKonteks, setTambahKonteks] = useState<{
    tanggal: string;
    subkelasId?: string;
    salinan?: ScheduleOccurrenceDto;
  } | null>(null);
  const [ubahTarget, setUbahTarget] = useState<ScheduleOccurrenceDto | null>(null);
  const [tiadakanTarget, setTiadakanTarget] = useState<ScheduleOccurrenceDto | null>(null);
  const [hapusTarget, setHapusTarget] = useState<ScheduleOccurrenceDto | null>(null);
  const [memprosesModal, setMemprosesModal] = useState(false);
  const [galatModal, setGalatModal] = useState<string | null>(null);
  const [memprosesKartuKey, setMemprosesKartuKey] = useState<string | null>(null);

  const petaPj = useMemo(
    () => new Map(subkelas.map((s) => [s.id, s.pj.map((p) => p.name)])),
    [subkelas],
  );

  const subkelasDikelola = useMemo(
    () => subkelas.filter((item) => bolehKelolaSubkelas(akses, item.id)),
    [akses, subkelas],
  );
  const bolehTambah = subkelasDikelola.length > 0;

  const muatRentang = useCallback(
    async (from: string, to: string) => {
      const id = ++reqIdRef.current;
      setMemuatKalender(true);
      setGalatKalender(null);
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
        setGalatKalender(
          kesalahan instanceof ApiError ? kesalahan.message : "Gagal memuat kalender jadwal.",
        );
      } finally {
        if (id === reqIdRef.current) setMemuatKalender(false);
      }
    },
    [classId],
  );

  const segarkanKalender = useCallback(async () => {
    await muatRentang(rentangDimuat.from, rentangDimuat.to);
    router.refresh();
  }, [muatRentang, rentangDimuat.from, rentangDimuat.to, router]);

  function pastikanRentangTermuat(tahun: number, bulan: number) {
    const target = rentangGridBulan(tahun, bulan);
    if (target.from < rentangDimuat.from || target.to > rentangDimuat.to) {
      void muatRentang(target.from, target.to);
    }
  }

  // Filter pertemuan berdasarkan subkelas & status
  const pertemuanTersaring = useMemo(
    () =>
      pertemuan.filter((occ) => {
        if (filterSubkelas !== "semua" && occ.subclassId !== filterSubkelas) return false;
        if (filterStatus !== "semua" && occ.status !== filterStatus) return false;
        return true;
      }),
    [filterStatus, filterSubkelas, pertemuan],
  );

  const adaFilter = filterSubkelas !== "semua" || filterStatus !== "semua";

  const pertemuanPerTanggal = useMemo(() => {
    const peta = new Map<string, ScheduleOccurrenceDto[]>();
    for (const occ of pertemuanTersaring) {
      const daftar = peta.get(occ.date) ?? [];
      daftar.push(occ);
      peta.set(occ.date, daftar);
    }
    return peta;
  }, [pertemuanTersaring]);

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
      if (filterSubkelas !== "semua" && item.subclassId !== filterSubkelas) continue;
      const ms = Date.parse(item.dueAt);
      if (Number.isNaN(ms)) continue;
      const k = kunciYmd(tanggalJakarta(ms));
      const daftar = peta.get(k) ?? [];
      daftar.push(item);
      peta.set(k, daftar);
    }
    return peta;
  }, [filterSubkelas, tugas]);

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
  const sesiAktifDipilih = sesiDipilih.filter((occ) => !occ.cancelled);
  const tugasDipilih = tugasPerTanggal.get(dipilihKunci) ?? [];

  const sedangHariIni = dipilihKunci === hariIniKunci;
  const dalamMingguIni = dipilihMs >= mingguIni.mulaiMs && dipilihMs <= mingguIni.akhirMs;

  // 7 tanggal pada minggu yang sedang dilihat (untuk mode Seminggu & ringkasan minggu)
  const hariMingguDipilih = useMemo(() => daftarHariMinggu(dipilih), [dipilih]);
  const awalMingguKunci = kunciYmd(hariMingguDipilih[0]);
  const akhirMingguKunci = kunciYmd(hariMingguDipilih[6]);

  const sesiAktifMinggu = useMemo(
    () =>
      pertemuanTersaring.filter(
        (occ) => !occ.cancelled && occ.date >= awalMingguKunci && occ.date <= akhirMingguKunci,
      ),
    [akhirMingguKunci, awalMingguKunci, pertemuanTersaring],
  );
  const jumlahMapelMinggu = new Set(sesiAktifMinggu.map((occ) => occ.subclassId)).size;
  const totalJamMinggu = totalJamJadwal(sesiAktifMinggu);

  function geserBulan(delta: number) {
    const d = new Date(Date.UTC(bulanTampil.tahun, bulanTampil.bulan + delta, 1));
    const tahun = d.getUTCFullYear();
    const bulan = d.getUTCMonth();
    setBulanTampil({ tahun, bulan });
    pastikanRentangTermuat(tahun, bulan);
  }

  function pilihTanggal(t: TanggalYmd, ubahKeHarian = true) {
    setDipilih(t);
    if (ubahKeHarian) setMode("harian");
    if (t.tahun !== bulanTampil.tahun || t.bulan !== bulanTampil.bulan) {
      setBulanTampil({ tahun: t.tahun, bulan: t.bulan });
    }
    pastikanRentangTermuat(t.tahun, t.bulan);
  }

  function geserHari(delta: number) {
    pilihTanggal(geserTanggal(dipilih, delta), true);
  }

  function geserMinggu(deltaMinggu: number) {
    const target = geserTanggal(dipilih, deltaMinggu * 7);
    pilihTanggal(target, false);
  }

  function kembaliKeHariIni() {
    setDipilih(hariIniYmd);
    if (bulanTampil.tahun !== hariIniYmd.tahun || bulanTampil.bulan !== hariIniYmd.bulan) {
      setBulanTampil({ tahun: hariIniYmd.tahun, bulan: hariIniYmd.bulan });
    }
    pastikanRentangTermuat(hariIniYmd.tahun, hariIniYmd.bulan);
  }

  function bukaTambah(tanggal: string, salinan?: ScheduleOccurrenceDto) {
    const subDefault =
      salinan?.subclassId ??
      (filterSubkelas !== "semua" && subkelasDikelola.some((s) => s.id === filterSubkelas)
        ? filterSubkelas
        : subkelasDikelola[0]?.id);
    setTambahKonteks({ tanggal, subkelasId: subDefault, salinan });
  }

  async function gantiStatusCepat(item: ScheduleOccurrenceDto, statusBaru: ScheduleStatus) {
    const key = `${item.scheduleId}-${item.originalDate}`;
    if (item.status === statusBaru || item.cancelled || memprosesKartuKey === key) return;

    setMemprosesKartuKey(key);
    try {
      if (item.repeat === "once") {
        await api<ScheduleDto>(`/subclasses/${item.subclassId}/schedules/${item.scheduleId}`, {
          method: "PATCH",
          body: JSON.stringify({ status: statusBaru }),
        });
      } else {
        // Jadwal rutin mingguan: ganti status 1-klik hanya berlaku untuk pertemuan tanggal ini!
        await api<ScheduleExceptionDto>(
          `/subclasses/${item.subclassId}/schedules/${item.scheduleId}/exceptions/${item.originalDate}`,
          {
            method: "PUT",
            body: JSON.stringify({
              cancelled: false,
              date: item.date,
              startTime: item.startTime,
              endTime: item.endTime,
              status: statusBaru,
              note: item.note,
            }),
          },
        );
      }
      await segarkanKalender();
      tampilkan(
        item.repeat === "weekly"
          ? `Status ${item.subclassName} khusus ${formatTanggalSingkatYmd(item.date)} diubah ke ${labelStatusJadwal[statusBaru]}.`
          : `Status ${item.subclassName} diubah ke ${labelStatusJadwal[statusBaru]}.`,
        "sukses",
      );
    } catch (kesalahan) {
      tampilkan(
        kesalahan instanceof ApiError ? kesalahan.message : "Gagal memperbarui status jadwal.",
        "error",
      );
    } finally {
      setMemprosesKartuKey(null);
    }
  }

  async function kembalikanPertemuan(item: ScheduleOccurrenceDto) {
    const key = `${item.scheduleId}-${item.originalDate}`;
    if (memprosesKartuKey === key) return;
    setMemprosesKartuKey(key);
    try {
      await api<null>(
        `/subclasses/${item.subclassId}/schedules/${item.scheduleId}/exceptions/${item.originalDate}`,
        { method: "DELETE" },
      );
      await segarkanKalender();
      tampilkan(`${item.subclassName} dikembalikan ke jadwal mingguan biasa.`, "sukses");
    } catch (kesalahan) {
      tampilkan(
        kesalahan instanceof ApiError
          ? kesalahan.message
          : "Gagal mengembalikan pertemuan ke jadwal biasa.",
        "error",
      );
    } finally {
      setMemprosesKartuKey(null);
    }
  }

  async function konfirmasiTiadakan() {
    if (!tiadakanTarget) return;
    setMemprosesModal(true);
    setGalatModal(null);
    try {
      await api<ScheduleExceptionDto>(
        `/subclasses/${tiadakanTarget.subclassId}/schedules/${tiadakanTarget.scheduleId}/exceptions/${tiadakanTarget.originalDate}`,
        {
          method: "PUT",
          body: JSON.stringify({ cancelled: true }),
        },
      );
      const label = `${tiadakanTarget.subclassName} (${formatTanggalSingkatYmd(tiadakanTarget.originalDate)})`;
      setTiadakanTarget(null);
      await segarkanKalender();
      tampilkan(`Pertemuan ${label} ditiadakan. Minggu lain tetap berjalan.`, "info");
    } catch (kesalahan) {
      setGalatModal(
        kesalahan instanceof ApiError ? kesalahan.message : "Gagal meniadakan pertemuan.",
      );
    } finally {
      setMemprosesModal(false);
    }
  }

  async function konfirmasiHapus() {
    if (!hapusTarget) return;
    setMemprosesModal(true);
    setGalatModal(null);
    try {
      await api<null>(`/subclasses/${hapusTarget.subclassId}/schedules/${hapusTarget.scheduleId}`, {
        method: "DELETE",
      });
      const label = hapusTarget.subclassName;
      const jenis = hapusTarget.repeat === "weekly" ? "jadwal rutin" : "jadwal";
      setHapusTarget(null);
      await segarkanKalender();
      tampilkan(`Hapus ${jenis} ${label} berhasil.`, "sukses");
    } catch (kesalahan) {
      setGalatModal(kesalahan instanceof ApiError ? kesalahan.message : "Gagal menghapus jadwal.");
    } finally {
      setMemprosesModal(false);
    }
  }

  function renderKartuPertemuan(item: ScheduleOccurrenceDto) {
    const key = `${item.scheduleId}-${item.originalDate}`;
    const bolehKelola = bolehKelolaSubkelas(akses, item.subclassId);
    const berisiTautan = item.note ? adaTautan(item.note) : false;
    const pjNames = petaPj.get(item.subclassId) ?? [];
    const sedangProses = memprosesKartuKey === key;
    const dipindah = !item.cancelled && item.date !== item.originalDate;

    return (
      <li key={key} className={cn("kelas-jadwal-baris", item.cancelled && "is-dibatalkan")}>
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
            <span className={cn("kelas-jadwal-baris__mapel", item.cancelled && "is-dicoret")}>
              {item.subclassName}
            </span>

            {item.cancelled ? (
              <span className="kelas-lencana kelas-lencana--bahaya">
                <CalendarOff size={11} aria-hidden="true" />
                Tidak ada kelas
              </span>
            ) : bolehKelola ? (
              <div
                className="kelas-jadwal-status-cepat"
                role="group"
                aria-label={`Ubah cepat status ${item.subclassName}`}
              >
                {URUTAN_STATUS_JADWAL.map((st) => (
                  <button
                    key={st}
                    type="button"
                    className={cn(
                      "kelas-jadwal-status-cepat__btn",
                      item.status === st && "is-active",
                      item.status === st && `is-${st}`,
                    )}
                    aria-pressed={item.status === st}
                    disabled={sedangProses}
                    onClick={() => void gantiStatusCepat(item, st)}
                  >
                    <IkonStatusJadwal status={st} size={11} />
                    {labelStatusJadwal[st]}
                  </button>
                ))}
              </div>
            ) : (
              <span className={cn("kelas-lencana", kelasLencanaStatusJadwal[item.status])}>
                <IkonStatusJadwal status={item.status} />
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
              <span className="kelas-lencana kelas-lencana--biru">Khusus tanggal ini</span>
            ) : null}

            {bolehKelola ? (
              <div className="kelas-mapel__aksi">
                {item.isException ? (
                  <button
                    type="button"
                    className="kelas-ikon-tombol"
                    title="Kembalikan ke jadwal mingguan biasa"
                    aria-label={`Kembalikan ${item.subclassName} ke jadwal biasa`}
                    disabled={sedangProses}
                    onClick={() => void kembalikanPertemuan(item)}
                  >
                    <RotateCcw size={14} aria-hidden="true" />
                  </button>
                ) : null}

                {!item.cancelled ? (
                  <>
                    <button
                      type="button"
                      className="kelas-ikon-tombol"
                      title="Duplikat ke tanggal lain"
                      aria-label={`Duplikat jadwal ${item.subclassName}`}
                      onClick={() => bukaTambah(addDays(item.date, 1), item)}
                    >
                      <Copy size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="kelas-ikon-tombol"
                      title="Ubah jadwal"
                      aria-label={`Ubah jadwal ${item.subclassName}`}
                      onClick={() => setUbahTarget(item)}
                    >
                      <Pencil size={14} aria-hidden="true" />
                    </button>
                    {item.repeat === "weekly" ? (
                      <button
                        type="button"
                        className="kelas-ikon-tombol"
                        title="Tiadakan pertemuan tanggal ini saja"
                        aria-label={`Tiadakan pertemuan ${item.subclassName} tanggal ${item.date}`}
                        onClick={() => {
                          setGalatModal(null);
                          setTiadakanTarget(item);
                        }}
                      >
                        <CalendarOff size={14} aria-hidden="true" />
                      </button>
                    ) : null}
                  </>
                ) : null}

                <button
                  type="button"
                  className="kelas-ikon-tombol kelas-ikon-tombol--bahaya"
                  title={
                    item.repeat === "weekly" ? "Hapus jadwal rutin (semua minggu)" : "Hapus jadwal"
                  }
                  aria-label={`Hapus jadwal ${item.subclassName}`}
                  onClick={() => {
                    setGalatModal(null);
                    setHapusTarget(item);
                  }}
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </div>
            ) : null}
          </div>

          {item.cancelled && bolehKelola ? (
            <div className="kelas-jadwal-baris__pulih">
              <button
                type="button"
                className="kelas-tombol-teks"
                disabled={sedangProses}
                onClick={() => void kembalikanPertemuan(item)}
              >
                <RotateCcw size={12} aria-hidden="true" />
                Kembalikan ke jadwal biasa
              </button>
            </div>
          ) : null}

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
  }

  return (
    <div className="kelas-jadwal">
      {galatKalender ? <FieldError>{galatKalender}</FieldError> : null}

      <div className="kelas-kal-split kelas-kal-split--halaman">
        {/* Kiri (1/4): Mini Kalender + Filter + Info PJ */}
        <aside className="kelas-jadwal-sisi" aria-label="Kalender dan filter jadwal">
          <MiniKalenderBulan
            hariIni={hariIniYmd}
            bulanTampil={bulanTampil}
            dipilih={dipilih}
            warnaSesiPerTanggal={warnaSesiPerTanggal}
            jumlahTugasPerTanggal={jumlahTugasPerTanggal}
            sedangMemuat={memuatKalender}
            saatPilihTanggal={(t) => pilihTanggal(t, true)}
            saatGeserBulan={geserBulan}
            saatKembaliHariIni={kembaliKeHariIni}
          />

          <section className="kelas-jadwal-sisi__kotak" aria-label="Filter dan ringkasan minggu">
            <div className="kelas-jadwal-sisi__kepala">
              <span className="kelas-jadwal-sisi__judul">
                <Filter size={13} aria-hidden="true" />
                Saring jadwal
              </span>
              {adaFilter ? (
                <button
                  type="button"
                  className="kelas-tombol-teks"
                  onClick={() => {
                    setFilterSubkelas("semua");
                    setFilterStatus("semua");
                  }}
                >
                  Reset
                </button>
              ) : null}
            </div>

            {subkelas.length > 0 ? (
              <div className="kelas-jadwal-sisi__grup">
                <label className="kelas-jadwal-sisi__label" htmlFor="filter-jadwal-subkelas">
                  Subkelas
                </label>
                <select
                  id="filter-jadwal-subkelas"
                  className="kelas-pilih"
                  value={filterSubkelas}
                  onChange={(e) => setFilterSubkelas(e.target.value)}
                >
                  <option value="semua">Semua subkelas</option>
                  {subkelas.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div className="kelas-jadwal-sisi__grup">
              <span className="kelas-jadwal-sisi__label">Status pelaksanaan</span>
              <div className="kelas-jadwal-sisi__chips" role="group" aria-label="Filter status">
                <button
                  type="button"
                  className={cn(
                    "kelas-filter__chip kelas-filter__chip--padat",
                    filterStatus === "semua" && "is-active",
                  )}
                  aria-pressed={filterStatus === "semua"}
                  onClick={() => setFilterStatus("semua")}
                >
                  Semua
                </button>
                {URUTAN_STATUS_JADWAL.map((st) => (
                  <button
                    key={st}
                    type="button"
                    className={cn(
                      "kelas-filter__chip kelas-filter__chip--padat",
                      filterStatus === st && "is-active",
                    )}
                    aria-pressed={filterStatus === st}
                    onClick={() => setFilterStatus(st)}
                  >
                    {labelStatusJadwal[st]}
                  </button>
                ))}
              </div>
            </div>

            <dl className="kelas-jadwal-sisi__stat">
              <div>
                <dt>Minggu ini</dt>
                <dd>{sesiAktifMinggu.length} sesi</dd>
              </div>
              <div>
                <dt>Durasi</dt>
                <dd>{totalJamMinggu}</dd>
              </div>
              <div>
                <dt>Subkelas</dt>
                <dd>{jumlahMapelMinggu}</dd>
              </div>
            </dl>
          </section>

          {bolehTambah ? (
            <section className="kelas-jadwal-sisi__kotak kelas-jadwal-sisi__kotak--pj">
              <div className="kelas-jadwal-sisi__kepala">
                <span className="kelas-jadwal-sisi__judul">
                  <ShieldCheck size={14} aria-hidden="true" />
                  {akses.role === "admin" ? "Pengelola kelas" : "Subkelas yang kamu pegang"}
                </span>
              </div>
              <p className="kelas-jadwal-sisi__teks">
                {akses.role === "admin"
                  ? `Kamu bisa mengelola jadwal untuk semua ${subkelasDikelola.length} subkelas.`
                  : `PJ untuk: ${subkelasDikelola.map((s) => s.name).join(", ")}.`}
              </p>
              <p className="kelas-jadwal-sisi__tip">
                Default jadwal baru hanya berlaku untuk <strong>tanggal yang dipilih</strong>.
                Aktifkan <strong>Rutin tiap minggu</strong> jika ingin berulang, dan pertemuan
                tertentu tetap bisa dipindah atau ditiadakan sendiri.
              </p>
            </section>
          ) : null}
        </aside>

        {/* Kanan (3/4): Ruang Jadwal Utama */}
        <div className="kelas-jadwal-utama">
          <div className="kelas-jadwal-bar">
            <div className="kelas-jadwal-mode" role="tablist" aria-label="Mode tampilan jadwal">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "harian"}
                className={cn("kelas-jadwal-mode__btn", mode === "harian" && "is-active")}
                onClick={() => setMode("harian")}
              >
                Per tanggal
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "seminggu"}
                className={cn("kelas-jadwal-mode__btn", mode === "seminggu" && "is-active")}
                onClick={() => setMode("seminggu")}
              >
                Seminggu (Sen–Min)
              </button>
            </div>

            {bolehTambah ? (
              <TombolKertas variant="primary" size="sm" onClick={() => bukaTambah(dipilihKunci)}>
                <Plus size={15} aria-hidden="true" />
                {mode === "harian"
                  ? `Tambah · ${dipilih.tanggal} ${NAMA_BULAN[dipilih.bulan].slice(0, 3)}`
                  : "Tambah jadwal"}
              </TombolKertas>
            ) : null}
          </div>

          {subkelas.length === 0 ? (
            <div className="kelas-kosong">
              <CalendarDays size={22} aria-hidden="true" />
              <h3>Buat subkelas dulu sebelum mengisi jadwal</h3>
              <p>
                Jadwal dikelompokkan per subkelas / mata kuliah. Tambahkan subkelas pertama di
                halaman Ringkasan kelas, lalu kembali ke sini untuk mengisi jadwalnya.
              </p>
              <Link className="btn btn--primary btn--sm" href={`/classes/${classId}`}>
                Buka Ringkasan kelas
              </Link>
            </div>
          ) : mode === "harian" ? (
            <section className="kelas-panel kelas-jadwal-panel" aria-live="polite">
              <div className="kelas-kal-detail__kepala">
                <div className="kelas-kal-detail__judul-grup">
                  <div className="kelas-jadwal-nav-hari">
                    <button
                      type="button"
                      className="kelas-ikon-tombol"
                      aria-label="Hari sebelumnya"
                      onClick={() => geserHari(-1)}
                    >
                      <ChevronLeft size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="kelas-ikon-tombol"
                      aria-label="Hari berikutnya"
                      onClick={() => geserHari(1)}
                    >
                      <ChevronRight size={14} aria-hidden="true" />
                    </button>
                  </div>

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
                  {memuatKalender
                    ? "Memuat…"
                    : sesiAktifDipilih.length > 0
                      ? `${sesiAktifDipilih.length} sesi`
                      : "Kosong"}
                </span>
              </div>

              {sesiDipilih.length > 0 ? (
                <ul className="kelas-kal-detail__daftar">
                  {sesiDipilih.map(renderKartuPertemuan)}
                </ul>
              ) : (
                <div className="kelas-kosong kelas-kosong--kecil">
                  <CalendarDays size={20} aria-hidden="true" />
                  <h3>
                    Tidak ada jadwal pada {namaHariDipilih}, {dipilih.tanggal}{" "}
                    {NAMA_BULAN[dipilih.bulan]}
                  </h3>
                  <p>
                    {adaFilter
                      ? "Coba reset filter subkelas/status atau pilih tanggal bertitik warna di kalender."
                      : bolehTambah
                        ? "Tambahkan jadwal khusus tanggal ini atau buat jadwal rutin mingguan."
                        : "Pilih tanggal yang bertitik warna di kalender sebelah kiri."}
                  </p>
                  {bolehTambah && !adaFilter ? (
                    <TombolKertas
                      variant="primary"
                      size="sm"
                      onClick={() => bukaTambah(dipilihKunci)}
                    >
                      <Plus size={15} aria-hidden="true" />
                      Tambah jadwal tanggal ini
                    </TombolKertas>
                  ) : null}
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
            </section>
          ) : (
            <div className="kelas-hari-daftar">
              <div className="kelas-jadwal-minggu-bar">
                <div className="kelas-jadwal-nav-hari">
                  <button
                    type="button"
                    className="kelas-ikon-tombol"
                    aria-label="Minggu sebelumnya"
                    onClick={() => geserMinggu(-1)}
                  >
                    <ChevronLeft size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="kelas-ikon-tombol"
                    aria-label="Minggu berikutnya"
                    onClick={() => geserMinggu(1)}
                  >
                    <ChevronRight size={14} aria-hidden="true" />
                  </button>
                </div>
                <strong className="kelas-jadwal-minggu-bar__judul">
                  {formatTanggalSingkatYmd(awalMingguKunci)} –{" "}
                  {formatTanggalSingkatYmd(akhirMingguKunci)}
                </strong>
                {!dalamMingguIni ? (
                  <button
                    type="button"
                    className="kelas-kal-mini__hari-ini"
                    onClick={kembaliKeHariIni}
                  >
                    Minggu ini
                  </button>
                ) : (
                  <span className="kelas-lencana kelas-lencana--kuning">Minggu ini</span>
                )}
              </div>

              {hariMingguDipilih.map((tgl) => {
                const k = kunciYmd(tgl);
                const hari = namaHari(weekdayDariYmd(tgl));
                const sesi = pertemuanPerTanggal.get(k) ?? [];
                const aktifCount = sesi.filter((o) => !o.cancelled).length;
                if (sesi.length === 0 && !bolehTambah) return null;

                return (
                  <section key={k} className="kelas-hari" aria-labelledby={`hari-${k}`}>
                    <header className="kelas-hari__kepala">
                      <h3 id={`hari-${k}`} className="kelas-hari__nama">
                        {hari}, {tgl.tanggal} {NAMA_BULAN[tgl.bulan].slice(0, 3)}
                      </h3>
                      {k === hariIniKunci ? (
                        <span className="kelas-lencana kelas-lencana--kuning">Hari ini</span>
                      ) : null}
                      <span className="kelas-hari__jumlah">
                        {aktifCount > 0 ? `${aktifCount} sesi` : "Kosong"}
                      </span>
                      {bolehTambah ? (
                        <button
                          type="button"
                          className="kelas-hari__tambah"
                          onClick={() => bukaTambah(k)}
                        >
                          <Plus size={12} aria-hidden="true" />
                          Tambah {hari}
                        </button>
                      ) : null}
                    </header>

                    {sesi.length > 0 ? (
                      <ul className="kelas-hari__daftar">{sesi.map(renderKartuPertemuan)}</ul>
                    ) : (
                      <p className="kelas-hari__kosong-baris">
                        Belum ada jadwal pada {hari}, {tgl.tanggal} {NAMA_BULAN[tgl.bulan]}.
                      </p>
                    )}
                  </section>
                );
              })}

              {!bolehTambah && sesiAktifMinggu.length === 0 ? (
                <div className="kelas-kosong">
                  <CalendarDays size={22} aria-hidden="true" />
                  <h3>
                    {adaFilter
                      ? "Tidak ada jadwal yang cocok dengan filter di minggu ini"
                      : "Belum ada jadwal di minggu ini"}
                  </h3>
                  <p>
                    Gunakan tombol panah untuk berpindah minggu atau pilih tanggal di kalender kiri.
                  </p>
                </div>
              ) : null}
            </div>
          )}

          <p className="kelas-catatan-kaki">
            Jadwal satu tanggal hanya tampil pada tanggal tersebut. Jadwal rutin mingguan tampil
            setiap pekan dan tetap bisa dipindah, diubah jam/statusnya, atau ditiadakan per
            pertemuan.
          </p>
        </div>
      </div>

      {/* Dialog Tambah / Duplikat Jadwal */}
      <Dialog
        terbuka={Boolean(tambahKonteks)}
        saatTutup={() => setTambahKonteks(null)}
        judul={tambahKonteks?.salinan ? "Duplikat jadwal ke tanggal lain" : "Tambah jadwal"}
      >
        {tambahKonteks ? (
          <FormTambahJadwal
            semuaPertemuan={pertemuan}
            subkelasDikelola={subkelasDikelola}
            tanggalAwal={tambahKonteks.tanggal}
            subkelasAwal={tambahKonteks.subkelasId}
            salinan={tambahKonteks.salinan}
            saatSelesai={async (pesan, tetapBuka, tanggalTarget) => {
              if (!tetapBuka) setTambahKonteks(null);
              const t = parseYmd(tanggalTarget);
              if (t.tahun === bulanTampil.tahun && t.bulan === bulanTampil.bulan) {
                await segarkanKalender();
              } else {
                const targetRentang = rentangGridBulan(t.tahun, t.bulan);
                setBulanTampil({ tahun: t.tahun, bulan: t.bulan });
                setDipilih(t);
                await muatRentang(targetRentang.from, targetRentang.to);
                router.refresh();
              }
              tampilkan(pesan, "sukses");
            }}
            saatBatal={() => setTambahKonteks(null)}
          />
        ) : null}
      </Dialog>

      {/* Dialog Ubah Pertemuan / Jadwal */}
      <Dialog
        terbuka={Boolean(ubahTarget)}
        saatTutup={() => setUbahTarget(null)}
        judul="Ubah jadwal"
      >
        {ubahTarget ? (
          <FormUbahPertemuan
            pertemuan={ubahTarget}
            semuaPertemuan={pertemuan}
            saatSelesai={async (pesan) => {
              setUbahTarget(null);
              await segarkanKalender();
              tampilkan(pesan, "sukses");
            }}
            saatBatal={() => setUbahTarget(null)}
          />
        ) : null}
      </Dialog>

      {/* Dialog Tiadakan 1 Pertemuan */}
      <Dialog
        terbuka={Boolean(tiadakanTarget)}
        saatTutup={() => setTiadakanTarget(null)}
        judul="Tiadakan pertemuan ini?"
      >
        {tiadakanTarget ? (
          <div className="kelas-dialog-form">
            <p className="kelas-dialog-teks">
              Pertemuan <strong>{tiadakanTarget.subclassName}</strong> pada{" "}
              <strong>{formatTanggalLengkapYmd(tiadakanTarget.originalDate)}</strong> akan ditandai{" "}
              <strong>Tidak ada kelas</strong>. Jadwal minggu lainnya tetap berjalan biasa, dan kamu
              bisa mengembalikannya kapan saja.
            </p>
            {galatModal ? <FieldError>{galatModal}</FieldError> : null}
            <div className="modal__footer kelas-dialog-form__aksi">
              <TombolKertas variant="secondary" size="sm" onClick={() => setTiadakanTarget(null)}>
                Batal
              </TombolKertas>
              <TombolKertas
                variant="danger"
                size="sm"
                sedangMemproses={memprosesModal}
                onClick={() => void konfirmasiTiadakan()}
              >
                Tiadakan tanggal ini
              </TombolKertas>
            </div>
          </div>
        ) : null}
      </Dialog>

      {/* Dialog Hapus Jadwal */}
      <Dialog
        terbuka={Boolean(hapusTarget)}
        saatTutup={() => setHapusTarget(null)}
        judul={
          hapusTarget?.repeat === "weekly" ? "Hapus jadwal rutin semua minggu?" : "Hapus jadwal?"
        }
      >
        {hapusTarget ? (
          <div className="kelas-dialog-form">
            <p className="kelas-dialog-teks">
              {hapusTarget.repeat === "weekly" ? (
                <>
                  Jadwal rutin <strong>{hapusTarget.subclassName}</strong> (setiap{" "}
                  <strong>{namaHari(hapusTarget.weekday)}</strong>, {hapusTarget.startTime}–
                  {hapusTarget.endTime}) akan dihapus untuk <strong>semua minggu</strong>. Jika
                  hanya ingin meliburkan satu tanggal, gunakan tombol{" "}
                  <strong>Tiadakan pertemuan</strong>.
                </>
              ) : (
                <>
                  Jadwal <strong>{hapusTarget.subclassName}</strong> pada{" "}
                  <strong>{formatTanggalLengkapYmd(hapusTarget.date)}</strong> (
                  {hapusTarget.startTime}–{hapusTarget.endTime}) akan dihapus.
                </>
              )}
            </p>
            {galatModal ? <FieldError>{galatModal}</FieldError> : null}
            <div className="modal__footer kelas-dialog-form__aksi">
              <TombolKertas variant="secondary" size="sm" onClick={() => setHapusTarget(null)}>
                Batal
              </TombolKertas>
              <TombolKertas
                variant="danger"
                size="sm"
                sedangMemproses={memprosesModal}
                onClick={() => void konfirmasiHapus()}
              >
                {hapusTarget.repeat === "weekly" ? "Hapus semua minggu" : "Hapus jadwal"}
              </TombolKertas>
            </div>
          </div>
        ) : null}
      </Dialog>

      <ToastRegion daftar={daftarToast} saatTutup={tutup} />
    </div>
  );
}

/**
 * Form tambah / duplikat jadwal.
 * Default: **Sekali saja** (tanggal terpilih), dengan opsi **Rutin tiap minggu**.
 */
function FormTambahJadwal({
  semuaPertemuan,
  subkelasDikelola,
  tanggalAwal,
  subkelasAwal,
  salinan,
  saatSelesai,
  saatBatal,
}: {
  semuaPertemuan: ScheduleOccurrenceDto[];
  subkelasDikelola: SubkelasItem[];
  tanggalAwal: string;
  subkelasAwal?: string;
  salinan?: ScheduleOccurrenceDto;
  saatSelesai: (pesan: string, tetapBuka: boolean, tanggalTarget: string) => Promise<void>;
  saatBatal: () => void;
}) {
  const [repeat, setRepeat] = useState<"once" | "weekly">("once");
  const [subclassId, setSubclassId] = useState(
    subkelasAwal ?? salinan?.subclassId ?? subkelasDikelola[0]?.id ?? "",
  );
  const [date, setDate] = useState(tanggalAwal);
  const [weekday, setWeekday] = useState(weekdayOf(tanggalAwal));
  const [startTime, setStartTime] = useState(salinan?.startTime ?? "08:00");
  const [endTime, setEndTime] = useState(salinan?.endTime ?? "09:40");
  const [status, setStatus] = useState<ScheduleStatus>(salinan?.status ?? "offline");
  const [note, setNote] = useState(salinan?.note ?? "");
  const [menyimpan, setMenyimpan] = useState(false);
  const [infoTersimpan, setInfoTersimpan] = useState<string | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [salahTanggal, setSalahTanggal] = useState<string | null>(null);
  const [salahMulai, setSalahMulai] = useState<string | null>(null);
  const [salahSelesai, setSalahSelesai] = useState<string | null>(null);
  const [salahStatus, setSalahStatus] = useState<string | null>(null);
  const [salahCatatan, setSalahCatatan] = useState<string | null>(null);

  const bolehSimpan =
    Boolean(subclassId) &&
    startTime.length === 5 &&
    endTime.length === 5 &&
    (repeat === "weekly" || date.length === 10);

  // Deteksi bentrok jam di tanggal/hari target
  const bentrok = useMemo(() => {
    if (startTime.length !== 5 || endTime.length !== 5) return [];
    const mulai = keMenit(startTime);
    const selesai = keMenit(endTime);
    if (selesai <= mulai) return [];

    return semuaPertemuan.filter((occ) => {
      if (occ.cancelled) return false;
      const cocokHari = repeat === "once" ? occ.date === date : occ.weekday === weekday;
      if (!cocokHari) return false;
      const itemMulai = keMenit(occ.startTime);
      const itemSelesai = keMenit(occ.endTime);
      return mulai < itemSelesai && itemMulai < selesai;
    });
  }, [date, endTime, repeat, semuaPertemuan, startTime, weekday]);

  const catatanPunyaTautan = adaTautan(note);

  async function kirim(tetapBuka: boolean) {
    if (!bolehSimpan || menyimpan) return;

    const catatanRapi = note.trim();
    if (catatanRapi.length > 250) {
      setSalahCatatan("Catatan jadwal maksimal 250 karakter.");
      return;
    }

    setMenyimpan(true);
    setGalat(null);
    setInfoTersimpan(null);
    setSalahTanggal(null);
    setSalahMulai(null);
    setSalahSelesai(null);
    setSalahStatus(null);
    setSalahCatatan(null);

    const payload =
      repeat === "once"
        ? {
            date,
            startTime,
            endTime,
            status,
            note: catatanRapi === "" ? null : catatanRapi,
          }
        : {
            weekday,
            startTime,
            endTime,
            status,
            note: catatanRapi === "" ? null : catatanRapi,
          };

    try {
      await api<ScheduleDto>(`/subclasses/${subclassId}/schedules`, {
        method: "POST",
        body: JSON.stringify(payload),
      });

      const namaSub = subkelasDikelola.find((s) => s.id === subclassId)?.name ?? "Subkelas";
      const pesan =
        repeat === "once"
          ? `Jadwal ${namaSub} (${formatTanggalSingkatYmd(date)}, ${startTime}–${endTime}) ditambahkan.`
          : `Jadwal rutin ${namaSub} (setiap ${namaHari(weekday)}, ${startTime}–${endTime}) ditambahkan.`;

      if (tetapBuka) {
        setInfoTersimpan(`${pesan} Lanjut isi sesi berikutnya.`);
      }
      await saatSelesai(pesan, tetapBuka, repeat === "once" ? date : tanggalAwal);
    } catch (kesalahan) {
      if (kesalahan instanceof ApiError) {
        const pTgl =
          pesanField(kesalahan.details, "date") ?? pesanField(kesalahan.details, "weekday");
        const pMulai = pesanField(kesalahan.details, "startTime");
        const pSelesai = pesanField(kesalahan.details, "endTime");
        const pStatus = pesanField(kesalahan.details, "status");
        const pCatatan = pesanField(kesalahan.details, "note");
        if (pTgl) setSalahTanggal(pTgl);
        if (pMulai) setSalahMulai(pMulai);
        if (pSelesai) setSalahSelesai(pSelesai);
        if (pStatus) setSalahStatus(pStatus);
        if (pCatatan) setSalahCatatan(pCatatan);
        if (!pTgl && !pMulai && !pSelesai && !pStatus && !pCatatan) setGalat(kesalahan.message);
      } else {
        setGalat("Tidak bisa menghubungi server. Coba lagi.");
      }
    } finally {
      setMenyimpan(false);
    }
  }

  return (
    <form
      className="kelas-dialog-form"
      onSubmit={(e) => {
        e.preventDefault();
        void kirim(false);
      }}
    >
      {infoTersimpan ? (
        <div className="kelas-jadwal-info-sukses" role="status">
          <Check size={14} aria-hidden="true" />
          <span>{infoTersimpan}</span>
        </div>
      ) : null}

      {/* Pilih jenis: Sekali saja (Default) vs Rutin tiap minggu */}
      <Field>
        <FieldLabel id="jadwal-jenis-label">Pola jadwal</FieldLabel>
        <div
          className="kelas-jadwal-lingkup"
          role="radiogroup"
          aria-labelledby="jadwal-jenis-label"
        >
          <button
            type="button"
            role="radio"
            aria-checked={repeat === "once"}
            className={cn("kelas-jadwal-lingkup__opsi", repeat === "once" && "is-active")}
            onClick={() => setRepeat("once")}
          >
            <Calendar size={14} aria-hidden="true" />
            <span>
              <strong>Sekali saja</strong>
              <small>Hanya pada tanggal ini</small>
            </span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={repeat === "weekly"}
            className={cn("kelas-jadwal-lingkup__opsi", repeat === "weekly" && "is-active")}
            onClick={() => setRepeat("weekly")}
          >
            <Repeat size={14} aria-hidden="true" />
            <span>
              <strong>Rutin tiap minggu</strong>
              <small>Berulang, tetap bisa diedit per pertemuan</small>
            </span>
          </button>
        </div>
      </Field>

      {subkelasDikelola.length === 1 ? (
        <p className="kelas-dialog-teks">
          Subkelas: <strong>{subkelasDikelola[0]?.name}</strong>
        </p>
      ) : (
        <Field>
          <FieldLabel htmlFor="jadwal-subkelas">Subkelas / Mata kuliah</FieldLabel>
          <FieldSelect
            id="jadwal-subkelas"
            value={subclassId}
            onChange={(e) => setSubclassId(e.target.value)}
          >
            {subkelasDikelola.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </FieldSelect>
        </Field>
      )}

      {repeat === "once" ? (
        <Field salah={Boolean(salahTanggal)}>
          <FieldLabel htmlFor="jadwal-tanggal">Tanggal pertemuan</FieldLabel>
          <FieldInput
            id="jadwal-tanggal"
            type="date"
            value={date}
            onChange={(e) => {
              const nilai = e.target.value;
              setDate(nilai);
              if (nilai.length === 10) setWeekday(weekdayOf(nilai));
              if (salahTanggal) setSalahTanggal(null);
            }}
          />
          {salahTanggal ? (
            <FieldError>{salahTanggal}</FieldError>
          ) : date.length === 10 ? (
            <FieldHint>{formatTanggalLengkapYmd(date)}</FieldHint>
          ) : null}
        </Field>
      ) : (
        <Field salah={Boolean(salahTanggal)}>
          <FieldLabel id="jadwal-hari-label">Hari berulang setiap minggu</FieldLabel>
          <div
            className="kelas-jadwal-hari-pilih"
            role="radiogroup"
            aria-labelledby="jadwal-hari-label"
          >
            {URUTAN_HARI.map((hari, idx) => {
              const nilai = idx + 1;
              return (
                <button
                  key={hari}
                  type="button"
                  role="radio"
                  aria-checked={weekday === nilai}
                  className={cn("kelas-jadwal-hari-pilih__btn", weekday === nilai && "is-active")}
                  onClick={() => setWeekday(nilai)}
                >
                  {hari.slice(0, 3)}
                </button>
              );
            })}
          </div>
          {salahTanggal ? <FieldError>{salahTanggal}</FieldError> : null}
        </Field>
      )}

      <div className="kelas-jadwal-preset">
        <span className="kelas-jadwal-preset__label">Slot cepat:</span>
        <div className="kelas-jadwal-preset__daftar">
          {PRESET_SLOT.map((slot) => (
            <button
              key={slot.label}
              type="button"
              className={cn(
                "kelas-jadwal-preset__chip",
                startTime === slot.mulai && endTime === slot.selesai && "is-active",
              )}
              onClick={() => {
                setStartTime(slot.mulai);
                setEndTime(slot.selesai);
                setSalahMulai(null);
                setSalahSelesai(null);
              }}
            >
              {slot.label}
            </button>
          ))}
        </div>
      </div>

      <div className="kelas-dialog-dua-kolom">
        <Field salah={Boolean(salahMulai)}>
          <FieldLabel htmlFor="jadwal-mulai">Jam mulai</FieldLabel>
          <FieldInput
            id="jadwal-mulai"
            type="time"
            value={startTime}
            onChange={(e) => {
              setStartTime(e.target.value);
              if (salahMulai) setSalahMulai(null);
            }}
          />
          {salahMulai ? <FieldError>{salahMulai}</FieldError> : null}
        </Field>

        <Field salah={Boolean(salahSelesai)}>
          <FieldLabel htmlFor="jadwal-selesai">Jam selesai</FieldLabel>
          <FieldInput
            id="jadwal-selesai"
            type="time"
            value={endTime}
            onChange={(e) => {
              setEndTime(e.target.value);
              if (salahSelesai) setSalahSelesai(null);
            }}
          />
          {salahSelesai ? <FieldError>{salahSelesai}</FieldError> : null}
        </Field>
      </div>

      <div className="kelas-jadwal-preset">
        <span className="kelas-jadwal-preset__label">Atur durasi dari jam mulai:</span>
        <div className="kelas-jadwal-preset__daftar">
          {PRESET_DURASI.map((d) => (
            <button
              key={d.label}
              type="button"
              className="kelas-jadwal-preset__chip"
              onClick={() => {
                if (startTime.length === 5) {
                  setEndTime(tambahMenit(startTime, d.menit));
                  setSalahSelesai(null);
                }
              }}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      {bentrok.length > 0 ? (
        <div className="kelas-jadwal-bentrok" role="alert">
          <AlertTriangle size={15} aria-hidden="true" />
          <span>
            Jam ini beririsan dengan{" "}
            <strong>
              {bentrok
                .slice(0, 3)
                .map((b) => `${b.subclassName} (${b.startTime}–${b.endTime})`)
                .join(", ")}
            </strong>
            . Tetap bisa disimpan jika memang kelas paralel.
          </span>
        </div>
      ) : null}

      <Field salah={Boolean(salahStatus)}>
        <FieldLabel id="jadwal-status-label">Status pelaksanaan</FieldLabel>
        <div
          className="kelas-jadwal-status-pilih"
          role="radiogroup"
          aria-labelledby="jadwal-status-label"
        >
          {URUTAN_STATUS_JADWAL.map((opsi) => (
            <button
              key={opsi}
              type="button"
              role="radio"
              aria-checked={status === opsi}
              className={cn("kelas-jadwal-status-pilih__opsi", status === opsi && "is-active")}
              onClick={() => {
                setStatus(opsi);
                if (salahStatus) setSalahStatus(null);
              }}
            >
              <IkonStatusJadwal status={opsi} size={14} />
              {labelStatusJadwal[opsi]}
            </button>
          ))}
        </div>
        {salahStatus ? <FieldError>{salahStatus}</FieldError> : null}
      </Field>

      <Field salah={Boolean(salahCatatan)}>
        <FieldLabel htmlFor="jadwal-catatan">Catatan / Ruangan (opsional)</FieldLabel>
        <FieldInput
          id="jadwal-catatan"
          type="text"
          maxLength={250}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            if (salahCatatan) setSalahCatatan(null);
          }}
          placeholder="GDS507"
          aria-invalid={Boolean(salahCatatan) || undefined}
        />
        {salahCatatan ? (
          <FieldError>{salahCatatan}</FieldError>
        ) : (
          <FieldHint>
            Bisa diisi ruangan (mis. GDS507) atau tautan rapat (Zoom, Google Meet, dll.). Tautan
            otomatis diringkas menjadi simbol layanan.
          </FieldHint>
        )}
        {catatanPunyaTautan ? (
          <div className="kelas-jadwal-pratinjau-link">
            <span>Pratinjau:</span>
            <TeksDenganTautan teks={note} interaktif={false} />
          </div>
        ) : null}
      </Field>

      {galat ? <FieldError>{galat}</FieldError> : null}

      <div className="modal__footer kelas-dialog-form__aksi">
        <TombolKertas variant="secondary" size="sm" onClick={saatBatal}>
          Batal
        </TombolKertas>
        <TombolKertas
          type="button"
          variant="ghost"
          size="sm"
          sedangMemproses={menyimpan}
          disabled={!bolehSimpan}
          onClick={() => void kirim(true)}
        >
          Simpan &amp; tambah lagi
        </TombolKertas>
        <TombolKertas
          type="submit"
          variant="primary"
          size="sm"
          sedangMemproses={menyimpan}
          disabled={!bolehSimpan}
        >
          Simpan jadwal
        </TombolKertas>
      </div>
    </form>
  );
}

/**
 * Form ubah pertemuan:
 * - Untuk jadwal sekali (`repeat === "once"`): langsung `PATCH .../schedules/{id}` (bisa ganti tanggal/jam/status/catatan).
 * - Untuk jadwal rutin (`repeat === "weekly"`): pilihan gaya Google Calendar:
 *   1. **Pertemuan ini saja** (`PUT .../exceptions/{originalDate}`) — bisa pindah tanggal, ganti jam, status, atau catatan.
 *   2. **Semua minggu** (`PATCH .../schedules/{id}`) — mengubah jadwal rutin seluruh minggu.
 */
function FormUbahPertemuan({
  pertemuan,
  semuaPertemuan,
  saatSelesai,
  saatBatal,
}: {
  pertemuan: ScheduleOccurrenceDto;
  semuaPertemuan: ScheduleOccurrenceDto[];
  saatSelesai: (pesan: string) => Promise<void>;
  saatBatal: () => void;
}) {
  const adalahMingguan = pertemuan.repeat === "weekly";
  const [lingkup, setLingkup] = useState<"ini" | "semua">("ini");
  const [date, setDate] = useState(pertemuan.date);
  const [weekday, setWeekday] = useState(weekdayOf(pertemuan.originalDate));
  const [startTime, setStartTime] = useState(pertemuan.startTime);
  const [endTime, setEndTime] = useState(pertemuan.endTime);
  const [status, setStatus] = useState<ScheduleStatus>(pertemuan.status);
  const [note, setNote] = useState(pertemuan.note ?? "");
  const [menyimpan, setMenyimpan] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  const [salahTanggal, setSalahTanggal] = useState<string | null>(null);
  const [salahMulai, setSalahMulai] = useState<string | null>(null);
  const [salahSelesai, setSalahSelesai] = useState<string | null>(null);
  const [salahCatatan, setSalahCatatan] = useState<string | null>(null);

  const ubahSemuaMinggu = adalahMingguan && lingkup === "semua";
  const weekdayAsli = weekdayOf(pertemuan.originalDate);
  const gantiHariMingguan = ubahSemuaMinggu && weekday !== weekdayAsli;

  const bolehSimpan =
    startTime.length === 5 && endTime.length === 5 && (ubahSemuaMinggu || date.length === 10);

  const bentrok = useMemo(() => {
    if (startTime.length !== 5 || endTime.length !== 5) return [];
    const mulai = keMenit(startTime);
    const selesai = keMenit(endTime);
    if (selesai <= mulai) return [];

    return semuaPertemuan.filter((occ) => {
      if (occ.cancelled) return false;
      if (occ.scheduleId === pertemuan.scheduleId && occ.originalDate === pertemuan.originalDate) {
        return false;
      }
      const cocok = ubahSemuaMinggu ? occ.weekday === weekday : occ.date === date;
      if (!cocok) return false;
      const itemMulai = keMenit(occ.startTime);
      const itemSelesai = keMenit(occ.endTime);
      return mulai < itemSelesai && itemMulai < selesai;
    });
  }, [
    date,
    endTime,
    pertemuan.originalDate,
    pertemuan.scheduleId,
    semuaPertemuan,
    startTime,
    ubahSemuaMinggu,
    weekday,
  ]);

  const catatanPunyaTautan = adaTautan(note);

  async function simpan(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!bolehSimpan || menyimpan) return;

    const catatanRapi = note.trim();
    if (catatanRapi.length > 250) {
      setSalahCatatan("Catatan jadwal maksimal 250 karakter.");
      return;
    }

    setMenyimpan(true);
    setGalat(null);
    setSalahTanggal(null);
    setSalahMulai(null);
    setSalahSelesai(null);
    setSalahCatatan(null);

    try {
      if (!adalahMingguan) {
        // Jadwal sekali saja -> PATCH langsung
        await api<ScheduleDto>(
          `/subclasses/${pertemuan.subclassId}/schedules/${pertemuan.scheduleId}`,
          {
            method: "PATCH",
            body: JSON.stringify({
              date,
              startTime,
              endTime,
              status,
              note: catatanRapi === "" ? null : catatanRapi,
            }),
          },
        );
        await saatSelesai(`Jadwal ${pertemuan.subclassName} diperbarui.`);
      } else if (lingkup === "ini") {
        // Jadwal rutin -> ubah pertemuan ini saja via exception
        await api<ScheduleExceptionDto>(
          `/subclasses/${pertemuan.subclassId}/schedules/${pertemuan.scheduleId}/exceptions/${pertemuan.originalDate}`,
          {
            method: "PUT",
            body: JSON.stringify({
              cancelled: false,
              date,
              startTime,
              endTime,
              status,
              note: catatanRapi === "" ? null : catatanRapi,
            }),
          },
        );
        const pesan =
          date !== pertemuan.originalDate
            ? `${pertemuan.subclassName} dipindah ke ${formatTanggalSingkatYmd(date)}.`
            : `Pertemuan ${pertemuan.subclassName} (${formatTanggalSingkatYmd(date)}) diperbarui.`;
        await saatSelesai(pesan);
      } else {
        // Jadwal rutin -> ubah semua minggu via PATCH
        await api<ScheduleDto>(
          `/subclasses/${pertemuan.subclassId}/schedules/${pertemuan.scheduleId}`,
          {
            method: "PATCH",
            body: JSON.stringify({
              weekday,
              startTime,
              endTime,
              status,
              note: catatanRapi === "" ? null : catatanRapi,
            }),
          },
        );
        await saatSelesai(`Jadwal rutin ${pertemuan.subclassName} untuk semua minggu diperbarui.`);
      }
    } catch (kesalahan) {
      if (kesalahan instanceof ApiError) {
        const pTgl =
          pesanField(kesalahan.details, "date") ?? pesanField(kesalahan.details, "weekday");
        const pMulai = pesanField(kesalahan.details, "startTime");
        const pSelesai = pesanField(kesalahan.details, "endTime");
        const pCatatan = pesanField(kesalahan.details, "note");
        if (pTgl) setSalahTanggal(pTgl);
        if (pMulai) setSalahMulai(pMulai);
        if (pSelesai) setSalahSelesai(pSelesai);
        if (pCatatan) setSalahCatatan(pCatatan);
        if (!pTgl && !pMulai && !pSelesai && !pCatatan) setGalat(kesalahan.message);
      } else {
        setGalat("Tidak bisa menghubungi server. Coba lagi.");
      }
    } finally {
      setMenyimpan(false);
    }
  }

  return (
    <form className="kelas-dialog-form" onSubmit={simpan}>
      <p className="kelas-dialog-teks">
        Subkelas: <strong>{pertemuan.subclassName}</strong> (
        {adalahMingguan ? "jadwal rutin mingguan" : "jadwal sekali saja"})
      </p>

      {adalahMingguan ? (
        <Field>
          <FieldLabel id="ubah-lingkup-label">Terapkan perubahan ke</FieldLabel>
          <div
            className="kelas-jadwal-lingkup"
            role="radiogroup"
            aria-labelledby="ubah-lingkup-label"
          >
            <button
              type="button"
              role="radio"
              aria-checked={lingkup === "ini"}
              className={cn("kelas-jadwal-lingkup__opsi", lingkup === "ini" && "is-active")}
              onClick={() => setLingkup("ini")}
            >
              <Calendar size={14} aria-hidden="true" />
              <span>
                <strong>Pertemuan ini saja</strong>
                <small>Minggu lain tetap sama</small>
              </span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={lingkup === "semua"}
              className={cn("kelas-jadwal-lingkup__opsi", lingkup === "semua" && "is-active")}
              onClick={() => setLingkup("semua")}
            >
              <Repeat size={14} aria-hidden="true" />
              <span>
                <strong>Semua minggu</strong>
                <small>Ubah jadwal rutin seterusnya</small>
              </span>
            </button>
          </div>
        </Field>
      ) : null}

      {ubahSemuaMinggu ? (
        <Field salah={Boolean(salahTanggal)}>
          <FieldLabel id="ubah-hari-label">Hari rutin</FieldLabel>
          <div
            className="kelas-jadwal-hari-pilih"
            role="radiogroup"
            aria-labelledby="ubah-hari-label"
          >
            {URUTAN_HARI.map((hari, idx) => {
              const nilai = idx + 1;
              return (
                <button
                  key={hari}
                  type="button"
                  role="radio"
                  aria-checked={weekday === nilai}
                  className={cn("kelas-jadwal-hari-pilih__btn", weekday === nilai && "is-active")}
                  onClick={() => setWeekday(nilai)}
                >
                  {hari.slice(0, 3)}
                </button>
              );
            })}
          </div>
          {gantiHariMingguan ? (
            <div className="kelas-jadwal-bentrok" role="alert">
              <AlertTriangle size={15} aria-hidden="true" />
              <span>
                Mengganti hari jadwal rutin akan menghapus semua pengecualian (pindah/tiadakan) yang
                pernah dibuat pada jadwal ini.
              </span>
            </div>
          ) : null}
          {salahTanggal ? <FieldError>{salahTanggal}</FieldError> : null}
        </Field>
      ) : (
        <Field salah={Boolean(salahTanggal)}>
          <FieldLabel htmlFor="ubah-tanggal">
            {adalahMingguan ? "Tanggal pengganti (bisa pindah hari)" : "Tanggal pertemuan"}
          </FieldLabel>
          <FieldInput
            id="ubah-tanggal"
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              if (salahTanggal) setSalahTanggal(null);
            }}
          />
          {salahTanggal ? (
            <FieldError>{salahTanggal}</FieldError>
          ) : date.length === 10 ? (
            <FieldHint>{formatTanggalLengkapYmd(date)}</FieldHint>
          ) : null}
        </Field>
      )}

      <div className="kelas-dialog-dua-kolom">
        <Field salah={Boolean(salahMulai)}>
          <FieldLabel htmlFor="ubah-mulai">Jam mulai</FieldLabel>
          <FieldInput
            id="ubah-mulai"
            type="time"
            value={startTime}
            onChange={(e) => {
              setStartTime(e.target.value);
              if (salahMulai) setSalahMulai(null);
            }}
          />
          {salahMulai ? <FieldError>{salahMulai}</FieldError> : null}
        </Field>

        <Field salah={Boolean(salahSelesai)}>
          <FieldLabel htmlFor="ubah-selesai">Jam selesai</FieldLabel>
          <FieldInput
            id="ubah-selesai"
            type="time"
            value={endTime}
            onChange={(e) => {
              setEndTime(e.target.value);
              if (salahSelesai) setSalahSelesai(null);
            }}
          />
          {salahSelesai ? <FieldError>{salahSelesai}</FieldError> : null}
        </Field>
      </div>

      <div className="kelas-jadwal-preset">
        <span className="kelas-jadwal-preset__label">Atur durasi dari jam mulai:</span>
        <div className="kelas-jadwal-preset__daftar">
          {PRESET_DURASI.map((d) => (
            <button
              key={d.label}
              type="button"
              className="kelas-jadwal-preset__chip"
              onClick={() => {
                if (startTime.length === 5) {
                  setEndTime(tambahMenit(startTime, d.menit));
                  setSalahSelesai(null);
                }
              }}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      {bentrok.length > 0 ? (
        <div className="kelas-jadwal-bentrok" role="alert">
          <AlertTriangle size={15} aria-hidden="true" />
          <span>
            Jam ini beririsan dengan{" "}
            <strong>
              {bentrok
                .slice(0, 3)
                .map((b) => `${b.subclassName} (${b.startTime}–${b.endTime})`)
                .join(", ")}
            </strong>
            .
          </span>
        </div>
      ) : null}

      <Field>
        <FieldLabel id="ubah-status-label">Status pelaksanaan</FieldLabel>
        <div
          className="kelas-jadwal-status-pilih"
          role="radiogroup"
          aria-labelledby="ubah-status-label"
        >
          {URUTAN_STATUS_JADWAL.map((opsi) => (
            <button
              key={opsi}
              type="button"
              role="radio"
              aria-checked={status === opsi}
              className={cn("kelas-jadwal-status-pilih__opsi", status === opsi && "is-active")}
              onClick={() => setStatus(opsi)}
            >
              <IkonStatusJadwal status={opsi} size={14} />
              {labelStatusJadwal[opsi]}
            </button>
          ))}
        </div>
      </Field>

      <Field salah={Boolean(salahCatatan)}>
        <FieldLabel htmlFor="ubah-catatan">Catatan / Ruangan (opsional)</FieldLabel>
        <FieldInput
          id="ubah-catatan"
          type="text"
          maxLength={250}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            if (salahCatatan) setSalahCatatan(null);
          }}
          placeholder="GDS507"
        />
        {salahCatatan ? (
          <FieldError>{salahCatatan}</FieldError>
        ) : (
          <FieldHint>Kosongkan jika ingin menghapus catatan pada pertemuan ini.</FieldHint>
        )}
        {catatanPunyaTautan ? (
          <div className="kelas-jadwal-pratinjau-link">
            <span>Pratinjau:</span>
            <TeksDenganTautan teks={note} interaktif={false} />
          </div>
        ) : null}
      </Field>

      {galat ? <FieldError>{galat}</FieldError> : null}

      <div className="modal__footer kelas-dialog-form__aksi">
        <TombolKertas variant="secondary" size="sm" onClick={saatBatal}>
          Batal
        </TombolKertas>
        <TombolKertas
          type="submit"
          variant="primary"
          size="sm"
          sedangMemproses={menyimpan}
          disabled={!bolehSimpan}
        >
          Simpan perubahan
        </TombolKertas>
      </div>
    </form>
  );
}
