import {
  apakahBaru,
  formatTanggal,
  formatTanggalJam,
  labelStatusJadwal,
  warnaDariId,
  weekdayHariIni,
} from "@/components/features/kelas/bantuan";
import type {
  AntreanLoketItem,
  HariMeja,
  ItemAgenda,
  KabarMeja,
  KelasMeja,
  LoketData,
  MejaData,
  Perhatian,
  WarnaMeja,
} from "@/components/features/meja/tipe";
import { listClassAdminInvites, listMyAdminInvites } from "@/server/controllers/admin-invite";
import { listAssignmentsByClass } from "@/server/controllers/assignment";
import {
  listClassRequests,
  listMyClassRequests,
  listMyClasses,
} from "@/server/controllers/class";
import { checkHealth } from "@/server/controllers/health";
import { listMaterialsByClass } from "@/server/controllers/material";
import { listPosters } from "@/server/controllers/poster";
import { getScheduleCalendar } from "@/server/controllers/schedule";
import { listSubclasses } from "@/server/controllers/subclass";
import { ringkasTeksTautan } from "@/lib/tautan-ringkas";
import { forPage } from "@/server/permissions";
import { addDays, weekdayOf } from "@/types/api/schedule";
import type { ClassRequestDto } from "@/types/api/class";

const LABEL_HARI_SINGKAT = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"] as const;

function kunciTanggalJakarta(tanggal: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(tanggal);
}

function jamJakarta(iso: string): string {
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return "23:59";
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  })
    .format(t)
    .replace(".", ":");
}

function tanggalHariIniTeks(sekarang: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(sekarang);
}

function hitungUmurJam(iso: string, sekarangMs: number): number {
  const waktu = Date.parse(iso);
  if (Number.isNaN(waktu)) return 0;
  return Math.max(0, Math.floor((sekarangMs - waktu) / (60 * 60 * 1000)));
}

function keAntreanLoket(item: ClassRequestDto, sekarangMs: number): AntreanLoketItem {
  return {
    ...item,
    umurJam: hitungUmurJam(item.createdAt, sekarangMs),
    diajukan: formatTanggal(item.createdAt),
  };
}

/**
 * Memuat data Meja (pengguna biasa) lintas kelas secara paralel dari controller API v1.
 */
export async function muatDataMeja(): Promise<MejaData> {
  const sekarang = new Date();
  const sekarangMs = sekarang.getTime();
  const hariIni = weekdayHariIni(sekarang);
  const kunciHariIni = kunciTanggalJakarta(sekarang);

  const [hasilKelas, hasilPengajuan, hasilUndangan] = await forPage(() =>
    Promise.all([
      listMyClasses(new URLSearchParams({ limit: "100" })),
      listMyClassRequests(new URLSearchParams({ limit: "20" })),
      listMyAdminInvites(new URLSearchParams({ limit: "20" })),
    ]),
  );

  // Ambil jadwal kalender minggu ini, tugas, materi, dan subkelas dari maksimal 10 kelas pertama
  // agar muat Meja tetap cepat dan ringan.
  const seninIniKunci = addDays(kunciHariIni, -(hariIni - 1));
  const mingguIniKunci = addDays(seninIniKunci, 6);
  const kelasAktif = hasilKelas.items.slice(0, 10);

  const detailPerKelas = await forPage(() =>
    Promise.all(
      kelasAktif.map(async (kelas) => {
        const [subkelas, pertemuan, tugas, materi] = await Promise.all([
          listSubclasses(kelas.id, { limit: 100 }),
          getScheduleCalendar(kelas.id, { from: seninIniKunci, to: mingguIniKunci }),
          listAssignmentsByClass(kelas.id, { limit: 50 }),
          listMaterialsByClass(kelas.id, { limit: 10 }),
        ]);

        return {
          kelas,
          subkelas: subkelas.data,
          pertemuan,
          tugas: tugas.data,
          materi: materi.data,
        };
      }),
    ),
  );

  const agenda: ItemAgenda[] = [];
  const perhatian: Perhatian[] = [];
  const kabarMentah: (KabarMeja & { createdMs: number })[] = [];

  const jumlahPerHari = Array.from({ length: 7 }, () => 0);
  const warnaPerHari: WarnaMeja[][] = Array.from({ length: 7 }, () => []);

  const batasTujuhHariMs = sekarangMs + 7 * 24 * 60 * 60 * 1000;
  const batasLewatMs = sekarangMs - 3 * 24 * 60 * 60 * 1000;

  const kelasMeja: KelasMeja[] = hasilKelas.items.map((kelas) => {
    const warna = warnaDariId(kelas.id);
    const detail = detailPerKelas.find((d) => d.kelas.id === kelas.id);
    const materiBaruCount = detail
      ? detail.materi.filter((m) => apakahBaru(m.createdAt, sekarangMs)).length
      : 0;

    return {
      id: kelas.id,
      nama: kelas.name,
      peran: kelas.role === "admin" ? "Admin kelas" : "Anggota",
      warna,
      baru: materiBaruCount,
      href: `/classes/${kelas.id}`,
    };
  });

  for (const { kelas, subkelas, pertemuan, tugas, materi } of detailPerKelas) {
    const warna = warnaDariId(kelas.id);
    const namaSub = new Map(subkelas.map((s) => [s.id, s.name]));

    for (const sesi of pertemuan) {
      if (sesi.cancelled) continue;
      const idx = weekdayOf(sesi.date) - 1;
      if (idx >= 0 && idx < 7) {
        jumlahPerHari[idx] += 1;
        if (!warnaPerHari[idx].includes(warna)) warnaPerHari[idx].push(warna);
      }

      if (sesi.date === kunciHariIni) {
        const rincian = [
          kelas.name,
          `${sesi.startTime}–${sesi.endTime}`,
          labelStatusJadwal[sesi.status],
          sesi.note ? ringkasTeksTautan(sesi.note) : null,
        ]
          .filter(Boolean)
          .join(" · ");
        agenda.push({
          id: `sesi-${sesi.scheduleId}-${sesi.originalDate}`,
          jam: sesi.startTime,
          judul: sesi.subclassName,
          keterangan: rincian,
          jenis: "sesi",
          warna,
          href: `/classes/${kelas.id}/schedule`,
        });
      }
    }

    for (const t of tugas) {
      const dueMs = Date.parse(t.dueAt);
      if (Number.isNaN(dueMs)) continue;

      const subName = namaSub.get(t.subclassId) ?? kelas.name;
      const dueDate = new Date(dueMs);
      const dueWeekday = weekdayHariIni(dueDate);
      const dueKunci = kunciTanggalJakarta(dueDate);

      if (dueMs >= sekarangMs && dueMs <= batasTujuhHariMs) {
        const idx = dueWeekday - 1;
        if (idx >= 0 && idx < 7) {
          jumlahPerHari[idx] += 1;
          if (!warnaPerHari[idx].includes(warna)) warnaPerHari[idx].push(warna);
        }
      }

      if (dueKunci === kunciHariIni) {
        agenda.push({
          id: `tugas-${t.id}`,
          jam: jamJakarta(t.dueAt),
          judul: t.title,
          keterangan: `${kelas.name} · ${subName} · tenggat hari ini`,
          jenis: "tugas",
          warna,
          href: `/classes/${kelas.id}/progress`,
          mendesak: true,
        });
      }

      if (dueMs >= batasLewatMs && dueMs <= batasTujuhHariMs) {
        perhatian.push({
          id: t.id,
          judul: t.title,
          kelas: `${kelas.name} · ${subName}`,
          tenggat: formatTanggalJam(t.dueAt),
          lewat: dueMs < sekarangMs,
          warna,
          href: `/classes/${kelas.id}/progress`,
        });
      }
    }

    for (const m of materi.slice(0, 3)) {
      const subName = namaSub.get(m.subclassId) ?? kelas.name;
      kabarMentah.push({
        id: m.id,
        jenis: "materi",
        judul: m.title,
        kelas: `${kelas.name} · ${subName}`,
        waktu: formatTanggal(m.createdAt),
        warna,
        href: `/classes/${kelas.id}/materials/${m.id}`,
        createdMs: Date.parse(m.createdAt) || 0,
      });
    }
  }

  agenda.sort((a, b) => a.jam.localeCompare(b.jam));
  perhatian.sort((a, b) => Number(Boolean(b.lewat)) - Number(Boolean(a.lewat)));

  const kabar: KabarMeja[] = kabarMentah
    .sort((a, b) => b.createdMs - a.createdMs)
    .slice(0, 4)
    .map(({ createdMs: _ignored, ...rest }) => {
      void _ignored;
      return rest;
    });

  const minggu: HariMeja[] = LABEL_HARI_SINGKAT.map((label, idx) => ({
    id: label.toLowerCase(),
    label,
    jumlah: jumlahPerHari[idx],
    warna: warnaPerHari[idx].slice(0, 4),
    ini: idx + 1 === hariIni,
  }));

  return {
    tanggal: tanggalHariIniTeks(sekarang),
    agenda,
    minggu,
    perhatian: perhatian.slice(0, 5),
    kelas: kelasMeja,
    kabar,
    pengajuan: hasilPengajuan.items,
    undangan: hasilUndangan.items,
  };
}

/**
 * Memuat data Loket (superadmin): antrean pengajuan, kelas aktif/ditolak/diarsipkan,
 * undangan admin lintas kelas aktif, seluruh poster, dan kondisi database.
 */
export async function muatDataLoket(): Promise<LoketData> {
  const sekarangMs = Date.now();

  const [pendingRes, aktifRes, ditolakRes, arsipRes, posterRes, health] = await forPage(() =>
    Promise.all([
      listClassRequests(new URLSearchParams({ status: "pending", limit: "50" })),
      listClassRequests(new URLSearchParams({ status: "active", limit: "50" })),
      listClassRequests(new URLSearchParams({ status: "rejected", limit: "30" })),
      listClassRequests(new URLSearchParams({ status: "archived", limit: "30" })),
      listPosters(new URLSearchParams({ status: "all", limit: "100" })),
      checkHealth(),
    ]),
  );

  // Kumpulkan undangan admin dari kelas-kelas aktif (maks 20 kelas teratas).
  const hasilUndanganPerKelas = await forPage(() =>
    Promise.all(
      aktifRes.items.slice(0, 20).map((kelas) =>
        listClassAdminInvites(kelas.id, new URLSearchParams({ limit: "20" })),
      ),
    ),
  );

  const undangan = hasilUndanganPerKelas
    .flatMap((res) => res.items)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  return {
    pending: pendingRes.items.map((item) => keAntreanLoket(item, sekarangMs)),
    aktif: aktifRes.items.map((item) => keAntreanLoket(item, sekarangMs)),
    ditolak: ditolakRes.items.map((item) => keAntreanLoket(item, sekarangMs)),
    diarsipkan: arsipRes.items.map((item) => keAntreanLoket(item, sekarangMs)),
    undangan,
    poster: posterRes.items,
    kondisi: {
      databaseSehat: health.database === "connected",
      kelasAktif: aktifRes.meta.total,
      posterAktif: posterRes.items.filter((p) => p.isActive).length,
      undanganMenunggu: undangan.filter((u) => u.status === "pending").length,
    },
  };
}
