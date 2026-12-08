import {
  apakahBaru,
  formatTanggal,
  formatTanggalJam,
  formatTanggalSingkatYmd,
  inisial,
  jenisDariMateri,
  namaHari,
  urlFotoMateri,
  warnaDariId,
  weekdayHariIni,
} from "@/components/features/kelas/bantuan";
import {
  kunciYmd,
  rentangGridBulan,
  tanggalJakarta,
} from "@/components/features/kelas/kalender-util";
import type {
  AnggotaItem,
  BlokirItem,
  HariKelas,
  JadwalItem,
  KelasInfo,
  MateriItem,
  SubkelasItem,
  TugasItem,
} from "@/components/features/kelas/tipe";
import { listAssignmentsByClass } from "@/server/controllers/assignment";
import { getClass, listListedClasses } from "@/server/controllers/class";
import { getMyClassAccess } from "@/server/controllers/class-access";
import { listClassBans, listClassMembers } from "@/server/controllers/class-member";
import { listMaterialsByClass } from "@/server/controllers/material";
import { getScheduleCalendar, listSchedulesByClass } from "@/server/controllers/schedule";
import { listPj, listSubclasses } from "@/server/controllers/subclass";
import { forPage, requirePageLogin } from "@/server/permissions";
import type { ClassAccessDto } from "@/types/api/class-access";
import type { ScheduleOccurrenceDto } from "@/types/api/schedule";
import { SUBCLASS_COLOR_PALETTE, type SubclassPjItemDto } from "@/types/api/subclass";

export type PenggunaHalaman = {
  id: string;
  name: string;
  image: string | null;
  isSuperadmin: boolean;
};

export type KonteksKelasPerluGabung = {
  status: "perlu-gabung";
  pengguna: PenggunaHalaman;
  akses: ClassAccessDto;
  namaKelas: string | null;
};

export type KonteksKelasSiap = {
  status: "siap";
  pengguna: PenggunaHalaman;
  akses: ClassAccessDto;
  kelas: KelasInfo;
  subkelas: SubkelasItem[];
  materi: MateriItem[];
  jadwal: JadwalItem[];
  pertemuanAwal: ScheduleOccurrenceDto[];
  rentangKalenderAwal: { from: string; to: string };
  anggota: AnggotaItem[];
  tugas: TugasItem[];
  blokir: BlokirItem[];
  hariIni: HariKelas;
  sekarangMs: number;
};

export type KonteksKelas = KonteksKelasPerluGabung | KonteksKelasSiap;

/**
 * Memuat konteks penuh satu kelas untuk semua halaman di bawah `/classes/[classId]`.
 *
 * Alur izin mengikuti `src/server/permissions/class.ts`:
 * - Belum login -> pindah ke `/login`
 * - Kelas tidak ada / belum aktif / privat bukan anggota -> 404
 * - Kelas terdaftar bukan anggota (bukan superadmin) -> `status: "perlu-gabung"`
 *   supaya halaman bisa menampilkan ajakan gabung langsung (`POST /classes/{id}/join`)
 * - Anggota atau superadmin -> memuat kelas, subkelas, PJ, anggota, materi, jadwal, tugas.
 */
export async function muatKonteksKelas(
  classId: string,
  opsi: { muatBlokir?: boolean } = {},
): Promise<KonteksKelas> {
  const user = await requirePageLogin();
  const pengguna: PenggunaHalaman = {
    id: user.id,
    name: user.name,
    image: user.image ?? null,
    isSuperadmin: user.isSuperadmin,
  };

  const akses = await forPage(() => getMyClassAccess(classId));

  if (akses.role === null && !pengguna.isSuperadmin) {
    const daftarTerdaftar = await forPage(() =>
      listListedClasses(new URLSearchParams({ limit: "100" })),
    );
    const cocok = daftarTerdaftar.items.find((item) => item.id === classId);

    return {
      status: "perlu-gabung",
      pengguna,
      akses,
      namaKelas: cocok?.name ?? null,
    };
  }

  const sekarangMs = Date.now();
  const hariIniYmd = tanggalJakarta(sekarangMs);
  const hariIniKunci = kunciYmd(hariIniYmd);
  const rentangKalenderAwal = rentangGridBulan(hariIniYmd.tahun, hariIniYmd.bulan);

  const [
    kelasDto,
    hasilSubkelas,
    hasilAnggota,
    hasilMateri,
    hasilJadwal,
    pertemuanAwal,
    hasilTugas,
    hasilBlokir,
  ] = await forPage(() =>
    Promise.all([
      getClass(classId),
      listSubclasses(classId, { limit: 100 }),
      listClassMembers(classId, new URLSearchParams({ limit: "100" })),
      listMaterialsByClass(classId, { limit: 100 }),
      listSchedulesByClass(classId, { limit: 100 }),
      getScheduleCalendar(classId, rentangKalenderAwal),
      listAssignmentsByClass(classId, { limit: 100 }),
      opsi.muatBlokir && akses.role === "admin"
        ? listClassBans(classId, new URLSearchParams({ limit: "100" }))
        : Promise.resolve({ items: [] as BlokirItem[], meta: { page: 1, limit: 100, total: 0 } }),
    ]),
  );

  // Muat daftar PJ tiap subkelas secara paralel supaya halaman ringkasan,
  // jadwal, dan anggota menampilkan informasi PJ yang konsisten.
  const daftarPjPerSubkelas = await forPage(() =>
    Promise.all(
      hasilSubkelas.data.map(async (sub) => {
        const hasil = await listPj(sub.id, { limit: 20 });
        return [sub.id, hasil.data] as const;
      }),
    ),
  );

  const petaPj = new Map<string, SubclassPjItemDto[]>(daftarPjPerSubkelas);
  const petaNamaPengguna = new Map<string, string>(
    hasilAnggota.items.map((item) => [item.userId, item.name]),
  );

  const hitungMateriPerSub = new Map<string, number>();
  for (const item of hasilMateri.data) {
    hitungMateriPerSub.set(item.subclassId, (hitungMateriPerSub.get(item.subclassId) ?? 0) + 1);
  }

  const hitungTugasPerSub = new Map<string, number>();
  for (const item of hasilTugas.data) {
    hitungTugasPerSub.set(item.subclassId, (hitungTugasPerSub.get(item.subclassId) ?? 0) + 1);
  }

  const hitungJadwalPerSub = new Map<string, number>();
  for (const item of hasilJadwal.data) {
    hitungJadwalPerSub.set(item.subclassId, (hitungJadwalPerSub.get(item.subclassId) ?? 0) + 1);
  }

  const subkelas: SubkelasItem[] = hasilSubkelas.data.map((sub) => ({
    id: sub.id,
    classId: sub.classId,
    name: sub.name,
    description: sub.description,
    color: sub.color,
    createdAt: sub.createdAt,
    updatedAt: sub.updatedAt,
    pj: petaPj.get(sub.id) ?? [],
    jumlahMateri: hitungMateriPerSub.get(sub.id) ?? 0,
    jumlahTugas: hitungTugasPerSub.get(sub.id) ?? 0,
    jumlahJadwal: hitungJadwalPerSub.get(sub.id) ?? 0,
  }));

  const petaSubkelas = new Map(subkelas.map((item) => [item.id, item]));

  const pjPerUser = new Map<string, { id: string; name: string }[]>();
  for (const sub of subkelas) {
    for (const pj of sub.pj) {
      const daftar = pjPerUser.get(pj.userId) ?? [];
      daftar.push({ id: sub.id, name: sub.name });
      pjPerUser.set(pj.userId, daftar);
    }
  }

  const anggota: AnggotaItem[] = hasilAnggota.items.map((item) => {
    const pjSubkelas = pjPerUser.get(item.userId) ?? [];
    const peran =
      item.role === "admin" ? "Admin kelas" : pjSubkelas.length > 0 ? "PJ" : "Anggota";

    return {
      userId: item.userId,
      name: item.name,
      image: item.image,
      inisial: inisial(item.name),
      role: item.role,
      peran,
      pjSubkelas,
      createdAt: item.createdAt,
      bergabung: formatTanggal(item.createdAt),
    };
  });

  const materi: MateriItem[] = hasilMateri.data.map((item) => {
    const sub = petaSubkelas.get(item.subclassId);
    return {
      id: item.id,
      subclassId: item.subclassId,
      subclassName: sub?.name ?? "Subkelas",
      color: sub?.color ?? SUBCLASS_COLOR_PALETTE[0],
      uploadedBy: item.uploadedBy,
      uploaderName: item.uploadedBy
        ? (petaNamaPengguna.get(item.uploadedBy) ?? "Anggota kelas")
        : "Anggota kelas",
      title: item.title,
      jenis: jenisDariMateri(item),
      fotoUrl: urlFotoMateri(item),
      fileType: item.fileType,
      fileName: item.fileName,
      fileSize: item.fileSize,
      linkUrl: item.linkUrl,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      tanggal: formatTanggal(item.createdAt),
      baru: apakahBaru(item.createdAt, sekarangMs),
    };
  });

  const hariIni = namaHari(weekdayHariIni());

  const jadwal: JadwalItem[] = hasilJadwal.data.map((item) => {
    const sub = petaSubkelas.get(item.subclassId);
    return {
      id: item.id,
      subclassId: item.subclassId,
      subclassName: sub?.name ?? "Subkelas",
      color: sub?.color ?? SUBCLASS_COLOR_PALETTE[0],
      weekday: item.weekday,
      date: item.date,
      hari: namaHari(item.weekday),
      startTime: item.startTime,
      endTime: item.endTime,
      status: item.status,
      note: item.note,
      pjNames: (sub?.pj ?? []).map((p) => p.name),
    };
  });

  const tugas: TugasItem[] = hasilTugas.data.map((item) => {
    const sub = petaSubkelas.get(item.subclassId);
    return {
      id: item.id,
      subclassId: item.subclassId,
      subclassName: sub?.name ?? "Subkelas",
      title: item.title,
      description: item.description,
      dueAt: item.dueAt,
      deadline: formatTanggalJam(item.dueAt),
      createdBy: item.createdBy,
      createdAt: item.createdAt,
    };
  });

  const pertemuanTerdekat = pertemuanAwal.find(
    (occ) => !occ.cancelled && occ.date >= hariIniKunci,
  );
  const jadwalBerikutnya = pertemuanTerdekat
    ? `${formatTanggalSingkatYmd(pertemuanTerdekat.date)} · ${pertemuanTerdekat.startTime} (${pertemuanTerdekat.subclassName})`
    : null;

  const kelas: KelasInfo = {
    id: kelasDto.id,
    name: kelasDto.name,
    status: kelasDto.status,
    isListed: kelasDto.isListed,
    inviteCode: kelasDto.inviteCode,
    memberLimit: kelasDto.memberLimit,
    style: kelasDto.style,
    createdAt: kelasDto.createdAt,
    updatedAt: kelasDto.updatedAt,
    warna: warnaDariId(kelasDto.id),
    jumlahAnggota: hasilAnggota.meta.total,
    jumlahSubkelas: hasilSubkelas.meta.total,
    jumlahMateri: hasilMateri.meta.total,
    jumlahTugas: hasilTugas.meta.total,
    jumlahJadwal: hasilJadwal.meta.total,
    jadwalBerikutnya,
  };

  return {
    status: "siap",
    pengguna,
    akses,
    kelas,
    subkelas,
    materi,
    jadwal,
    pertemuanAwal,
    rentangKalenderAwal,
    anggota,
    tugas,
    blokir: hasilBlokir.items,
    hariIni,
    sekarangMs,
  };
}
