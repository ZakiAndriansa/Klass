import "server-only";

import { requireAuth } from "@/server/auth";
import { NotFoundError } from "@/server/http";
import { classModel } from "@/server/models/class";
import { requireClassAdmin, requireClassMember, requireSuperadmin } from "@/server/permissions";
import {
  classRequestQuerySchema,
  classStyleSchema,
  createClassSchema,
  listedClassQuerySchema,
  myClassRequestQuerySchema,
  rejectClassRequestSchema,
  updateClassSchema,
  type ClassDto,
  type ClassRequestDto,
  type ListedClassDto,
  type MyClassDto,
} from "@/types/api/class";
import { paginationSchema, type ListMeta } from "@/types/api/common";

type ClassRow = NonNullable<Awaited<ReturnType<typeof classModel.findById>>>;

function toClassDto(row: ClassRow): ClassDto {
  return {
    id: row.id,
    name: row.name,
    status: row.status,
    isListed: row.isListed,
    inviteCode: row.inviteCode ?? null,
    memberLimit: row.memberLimit ?? null,
    style: (row.style as ClassDto["style"]) ?? null,
    rejectionReason: row.rejectionReason ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**Mengajukan kelas baru */
export async function createClass(input: unknown): Promise<ClassDto> {
  const { name, isListed, memberLimit } = createClassSchema.parse(input);
  const user = await requireAuth();
  // Kode undangan dibuat model, tidak pernah dari body.
  const row = await classModel.create({ name, createdBy: user.id, isListed, memberLimit });
  return toClassDto(row);
}

/**List kelas yang diikuti pengguna */
export async function listMyClasses(
  searchParams: URLSearchParams,
): Promise<{ items: MyClassDto[]; meta: ListMeta }> {
  const { page, limit } = paginationSchema.parse(Object.fromEntries(searchParams));
  const user = await requireAuth();
  const { rows, total } = await classModel.listByUser(user.id, { page, limit });

  return {
    items: rows.map(({ classData, role }) => ({ ...toClassDto(classData), role })),
    meta: { page, limit, total },
  };
}

/**
 * Daftar kelas terdaftar (aktif dan `isListed`) untuk dicari lalu dimasuki lewat
 * `POST /classes/{classId}/join` tanpa kode. Siapa yang boleh: semua pengguna yang login.
 */
export async function listListedClasses(
  searchParams: URLSearchParams,
): Promise<{ items: ListedClassDto[]; meta: ListMeta }> {
  await requireAuth();
  const { page, limit, q } = listedClassQuerySchema.parse(Object.fromEntries(searchParams));
  const { rows, total } = await classModel.listPublic({ page, limit }, q);

  return {
    items: rows.map((row) => ({
      id: row.id,
      name: row.name,
      style: (row.style as ListedClassDto["style"]) ?? null,
    })),
    meta: { page, limit, total },
  };
}

/**Info kelas beserta anggota di dalamnya */
export async function getClass(classId: string): Promise<MyClassDto> {
  const { classData, role } = await requireClassMember(classId);

  // Superadmin yang bukan anggota juga mendapat `null`, sama seperti `/access`.
  // Jangan diganti menjadi `role ?? "member"`: frontend akan mengira dia anggota.
  return {
    ...toClassDto(classData),
    role,
  };
}

/**List antrian pengajuan kelas */
export async function listClassRequests(
  searchParams: URLSearchParams,
): Promise<{ items: ClassRequestDto[]; meta: ListMeta }> {
  const { page, limit, status } = classRequestQuerySchema.parse(Object.fromEntries(searchParams));

  await requireSuperadmin();

  const { rows, total } = await classModel.listRequests({ page, limit }, { status });

  return {
    items: rows.map(({ classData, requesterName }) => ({
      ...toClassDto(classData),
      // Kode undangan hanya ditampilkan selama pengajuan menunggu. Setelah kelas aktif,
      // kodenya dibaca lewat `GET /classes`, yang hanya berisi kelas yang masih diikuti.
      // Tanpa ini, pengaju yang sudah keluar tetap melihat kode terbaru dan bisa masuk lagi.
      inviteCode: classData.status === "pending" ? (classData.inviteCode ?? null) : null,
      requesterName: requesterName ?? null,
    })),
    meta: { page, limit, total },
  };
}

/**
 * Daftar pengajuan kelas milik pengguna yang sedang login, berhalaman.
 *
 * Dipakai pengaju untuk memantau status pengajuannya sendiri: pending, active,
 * rejected, atau archived. Kelas yang ditolak membawa rejectionReason supaya
 * pengaju tahu apa yang harus diperbaiki sebelum mengajukan ulang.
 */
export async function listMyClassRequests(
  searchParams: URLSearchParams,
): Promise<{ items: ClassRequestDto[]; meta: ListMeta }> {
  const { page, limit, status } = myClassRequestQuerySchema.parse(Object.fromEntries(searchParams));
  const user = await requireAuth();

  const { rows, total } = await classModel.listRequests(
    { page, limit },
    { createdBy: user.id, status },
  );

  return {
    items: rows.map(({ classData, requesterName }) => ({
      ...toClassDto(classData),
      // Kode undangan hanya ditampilkan selama pengajuan menunggu. Setelah kelas aktif,
      // kodenya dibaca lewat `GET /classes`, yang hanya berisi kelas yang masih diikuti.
      // Tanpa ini, pengaju yang sudah keluar tetap melihat kode terbaru dan bisa masuk lagi.
      inviteCode: classData.status === "pending" ? (classData.inviteCode ?? null) : null,
      requesterName: requesterName ?? null,
    })),
    meta: { page, limit, total },
  };
}

/**Menolak pengajuan beserta alasannya, yang dibaca pengaju sebagai rejectionReason */
export async function rejectClassRequest(classId: string, input: unknown): Promise<ClassDto> {
  const { reason } = rejectClassRequestSchema.parse(input);
  await requireSuperadmin();

  const row = await classModel.rejectRequest(classId, reason);
  if (!row) throw new NotFoundError("Pengajuan kelas tidak ditemukan.");

  return toClassDto(row);
}

/** Menyetujui pengajuan kelas. Yang mengajukan menjadi admin kelas. */
export async function approveClassRequest(classId: string): Promise<ClassDto> {
  await requireSuperadmin();

  const row = await classModel.approveRequest(classId);
  if (!row) throw new NotFoundError("Pengajuan kelas tidak ditemukan.");

  return toClassDto(row);
}

/**Mengatur tampilan kelas */
export async function updateClassTheme(classId: string, input: unknown): Promise<ClassDto> {
  const style = classStyleSchema.parse(input);
  await requireClassAdmin(classId);

  const row = await classModel.updateSettings(classId, { style });
  if (!row) throw new NotFoundError("Kelas tidak ditemukan.");

  return toClassDto(row);
}

/**Mengubah nama, isListed, dan memberLimit kelas, atau meminta kode undangan baru */
export async function updateClass(classId: string, input: unknown): Promise<ClassDto> {
  // Body kosong `{}` sudah ditolak skema (400), jadi yang sampai ke sini
  // selalu membawa minimal satu field.
  const perubahan = updateClassSchema.parse(input);
  await requireClassAdmin(classId);

  const row = await classModel.updateSettings(classId, perubahan);
  if (!row) throw new NotFoundError("Kelas tidak ditemukan.");

  return toClassDto(row);
}

/**
 * Mengarsipkan kelas. Isinya tetap bisa dibaca anggota, tetapi tidak bisa diubah lagi.
 * Siapa yang boleh : Admin kelas tersebut. Arsip tidak bisa dibatalkan.
 */
export async function archiveClass(classId: string): Promise<ClassDto> {
  await requireClassAdmin(classId);

  const row = await classModel.archive(classId);
  if (!row) throw new NotFoundError("Kelas tidak ditemukan.");

  return toClassDto(row);
}

/**
 * Menghapus kelas beserta seluruh isinya secara permanen.
 * Siapa yang boleh : Superadmin.
 */
export async function deleteClass(classId: string): Promise<null> {
  await requireSuperadmin();

  const terhapus = await classModel.deletePermanently(classId);
  if (!terhapus) throw new NotFoundError("Kelas tidak ditemukan.");

  return null;
}

/**
 * Mengembalikan tema kelas ke bawaan, untuk tema yang disalahgunakan.
 * Siapa yang boleh : Superadmin. Berlaku juga untuk kelas yang diarsipkan.
 */
export async function resetClassTheme(classId: string): Promise<ClassDto> {
  await requireSuperadmin();

  const row = await classModel.updateSettings(classId, { style: null }, { allowArchived: true });
  if (!row) throw new NotFoundError("Kelas tidak ditemukan.");

  return toClassDto(row);
}

/**
 * Membatalkan pengajuan kelas milik sendiri yang belum diputuskan.
 * Siapa yang boleh : Pengaju kelas itu.
 */
export async function cancelClassRequest(requestId: string): Promise<null> {
  const user = await requireAuth();

  const batal = await classModel.cancelRequest(requestId, user.id);
  if (!batal) throw new NotFoundError("Pengajuan kelas tidak ditemukan.");

  return null;
}
