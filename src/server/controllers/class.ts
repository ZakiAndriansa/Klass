import "server-only";

import { requireAuth } from "@/server/auth";
import { NotFoundError } from "@/server/http";
import { classModel } from "@/server/models/class";
import { requireClassAdmin, requireClassMember, requireSuperadmin } from "@/server/permissions";
import {
  classRequestQuerySchema,
  classStyleSchema,
  createClassSchema,
  updateClassSchema,
  type ClassDto,
  type ClassRequestDto,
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
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**Mengajukan kelas baru */
export async function createClass(input: unknown): Promise<ClassDto> {
  const { name, isListed, inviteCode, memberLimit } = createClassSchema.parse(input);
  const user = await requireAuth();
  const row = await classModel.create({
    name,
    createdBy: user.id,
    isListed,
    inviteCode,
    memberLimit,
  });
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
      requesterName: requesterName ?? null,
    })),
    meta: { page, limit, total },
  };
}

/**Menolak pengajuan */
export async function rejectClassRequest(classId: string): Promise<ClassDto> {
  await requireSuperadmin();

  const row = await classModel.rejectRequest(classId);
  if (!row) throw new NotFoundError("Pengajuan kelas tidak ditemukan.");

  return toClassDto(row);
}

/**Menerima pengajuan (Yang mengajukan menjadi PJ (Admin)) */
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

/**Mengubah nama, isListed, inviteCode, dan memberLimit kelas */
export async function updateClass(classId: string, input: unknown): Promise<ClassDto> {
  const perubahan = updateClassSchema.parse(input);
  await requireClassAdmin(classId);

  // Body kosong diteruskan apa adanya. Model yang memutuskan tidak ada yang
  // diubah lalu mengembalikan baris lama, bukan menolaknya sebagai galat.
  const row = await classModel.updateSettings(classId, perubahan);
  if (!row) throw new NotFoundError("Kelas tidak ditemukan.");

  return toClassDto(row);
}
