import type { ClassRole } from "@/types/api/class-access";
import type { ClassStatus, ClassStyle, MyClassDto } from "@/types/api/class";
import type { ClassBanListItemDto } from "@/types/api/class-member";
import type { ScheduleStatus } from "@/types/api/schedule";
import type { SubclassPjItemDto } from "@/types/api/subclass";

/**
 * Tipe tampilan pengalaman Kelas, diturunkan langsung dari DTO API v1.
 *
 * Seluruh komponen di `src/components/features/kelas` memakai tipe di sini
 * sehingga tidak lagi bergantung pada `data-contoh.ts`.
 */

export type WarnaKelas = "kuning" | "biru" | "lila" | "hijau";

export type HariKelas =
  | "Senin"
  | "Selasa"
  | "Rabu"
  | "Kamis"
  | "Jumat"
  | "Sabtu"
  | "Minggu";

export type JenisMateri = "foto" | "pdf" | "video" | "slide" | "tautan";

export type PeranAnggota = "Admin kelas" | "PJ" | "Anggota";

export type StatusTugas = "todo" | "doing" | "done";

export type KelasInfo = {
  id: string;
  name: string;
  status: ClassStatus;
  isListed: boolean;
  inviteCode: string | null;
  memberLimit: number | null;
  style: ClassStyle | null;
  createdAt: string;
  updatedAt: string;
  warna: WarnaKelas;
  jumlahAnggota: number;
  jumlahSubkelas: number;
  jumlahMateri: number;
  jumlahTugas: number;
  jumlahJadwal: number;
  jadwalBerikutnya: string | null;
};

export type SubkelasItem = {
  id: string;
  classId: string;
  name: string;
  description: string | null;
  /** Kode hex warna subkelas dari backend (mis. `#3B82F6`). */
  color: string;
  createdAt: string;
  updatedAt: string;
  pj: SubclassPjItemDto[];
  jumlahMateri: number;
  jumlahTugas: number;
  jumlahJadwal: number;
};

export type MateriItem = {
  id: string;
  subclassId: string;
  subclassName: string;
  color: string;
  uploadedBy: string | null;
  uploaderName: string;
  title: string;
  jenis: JenisMateri;
  /** Alamat same-origin untuk pratinjau/unduh foto materi (`GET .../photo`). */
  fotoUrl: string | null;
  fileType: string | null;
  fileName: string | null;
  fileSize: number | null;
  linkUrl: string | null;
  createdAt: string;
  updatedAt: string;
  tanggal: string;
  baru: boolean;
};

export type JadwalItem = {
  id: string;
  subclassId: string;
  subclassName: string;
  color: string;
  weekday: number;
  /** `null` = rutin mingguan; `"YYYY-MM-DD"` = jadwal satu tanggal saja. */
  date: string | null;
  hari: HariKelas;
  startTime: string;
  endTime: string;
  status: ScheduleStatus;
  note: string | null;
  pjNames: string[];
};

export type AnggotaItem = {
  userId: string;
  name: string;
  image: string | null;
  inisial: string;
  role: ClassRole;
  peran: PeranAnggota;
  pjSubkelas: { id: string; name: string }[];
  createdAt: string;
  bergabung: string;
};

export type BlokirItem = ClassBanListItemDto;

export type TugasItem = {
  id: string;
  subclassId: string;
  subclassName: string;
  title: string;
  description: string | null;
  dueAt: string;
  deadline: string;
  createdBy: string | null;
  createdAt: string;
};

export type KelasSayaItem = MyClassDto & {
  warna: WarnaKelas;
};
