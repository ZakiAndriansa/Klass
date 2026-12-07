import "server-only";

import { requireAuth } from "@/server/auth";
import { NotFoundError } from "@/server/http";
import { classMemberModel } from "@/server/models/class-member";
import { classModel } from "@/server/models/class";
import { requireClassAdmin, requireClassMember } from "@/server/permissions";
import {
  banClassMemberSchema,
  joinClassByCodeSchema,
  joinClassSchema,
  type ClassBanDto,
  type ClassBanListItemDto,
  type ClassMemberDto,
  type MembershipDto,
} from "@/types/api/class-member";
import { paginationSchema, type ListMeta } from "@/types/api/common";

type MemberRow = NonNullable<Awaited<ReturnType<typeof classMemberModel.join>>>;
type MemberListRow = Awaited<ReturnType<typeof classMemberModel.listMembers>>["rows"][number];
type BanRow = NonNullable<Awaited<ReturnType<typeof classMemberModel.findBan>>>;
type BanListRow = Awaited<ReturnType<typeof classMemberModel.listBans>>["rows"][number];

function toMembershipDto(row: MemberRow): MembershipDto {
  return {
    classId: row.classId,
    userId: row.userId,
    role: row.role,
    createdAt: row.createdAt.toISOString(),
  };
}

function toClassMemberDto({ member, name, image }: MemberListRow): ClassMemberDto {
  return {
    ...toMembershipDto(member),
    name,
    image: image ? image : null,
  };
}

function toClassBanDto(row: BanRow): ClassBanDto {
  return {
    classId: row.classId,
    userId: row.userId,
    reason: row.reason ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

/**Menggabungkan diri ke kelas */
export async function joinClass(classId: string, input: unknown): Promise<MembershipDto> {
  const { inviteCode } = joinClassSchema.parse(input);
  const user = await requireAuth();

  const row = await classMemberModel.join(classId, user.id, inviteCode);
  // Model mengembalikan null untuk kelas yang tidak ada, belum aktif, atau kode salah.
  if (!row) throw new NotFoundError("Kelas tidak ditemukan, atau kode undangannya salah.");

  return toMembershipDto(row);
}

/**
 * Gabung ke kelas hanya dengan kode undangan, tanpa `classId`.
 * Siapa yang boleh: siapa pun yang sudah login.
 */
export async function joinClassByCode(input: unknown): Promise<MembershipDto> {
  const { inviteCode } = joinClassByCodeSchema.parse(input);
  const user = await requireAuth();

  // Hanya kelas aktif yang dicari. Pesannya sama untuk kode salah dan kelas tidak aktif.
  const kelas = await classModel.findByInviteCode(inviteCode);
  if (!kelas) throw new NotFoundError("Kode undangan tidak ditemukan.");

  const row = await classMemberModel.join(kelas.id, user.id, inviteCode);
  // Kode bisa saja diganti admin di antara pencarian dan penyimpanan.
  if (!row) throw new NotFoundError("Kode undangan tidak ditemukan.");

  return toMembershipDto(row);
}

/**Daftar anggota sebuah kelas */
export async function listClassMembers(
  classId: string,
  searchParams: URLSearchParams,
): Promise<{ items: ClassMemberDto[]; meta: ListMeta }> {
  const { page, limit } = paginationSchema.parse(Object.fromEntries(searchParams));
  await requireClassMember(classId);

  const { rows, total } = await classMemberModel.listMembers(classId, { page, limit });

  return {
    items: rows.map(toClassMemberDto),
    meta: { page, limit, total },
  };
}

/**Mengeluarkan anggota dari kelas. Wewenang admin kelas (PRD F5) */
export async function kickClassMember(classId: string, userId: string): Promise<null> {
  await requireClassAdmin(classId);

  // Admin hanya boleh mengeluarkan anggota biasa; sesama admin dan diri sendiri ditolak 403.
  const anggota = await classMemberModel.removeMember(classId, userId, { onlyMembers: true });
  // Model mengembalikan null untuk sasaran yang bukan anggota kelas ini.
  if (!anggota) throw new NotFoundError("Anggota kelas tidak ditemukan.");

  return null;
}

/**Mengeluarkan sekaligus memblokir anggota. Wewenang admin kelas (PRD F5) */
/**
 * Daftar orang yang diblokir dari kelas, berhalaman.
 * Siapa yang boleh: admin kelas. Kelas yang diarsipkan tetap boleh dibaca.
 */
export async function listClassBans(
  classId: string,
  searchParams: URLSearchParams,
): Promise<{ items: ClassBanListItemDto[]; meta: ListMeta }> {
  const { page, limit } = paginationSchema.parse(Object.fromEntries(searchParams));
  await requireClassAdmin(classId, { allowArchived: true });

  const { rows, total } = await classMemberModel.listBans(classId, { page, limit });

  return {
    items: rows.map(({ ban, name }: BanListRow) => ({ ...toClassBanDto(ban), name })),
    meta: { page, limit, total },
  };
}

export async function banClassMember(classId: string, input: unknown): Promise<ClassBanDto> {
  const { userId, reason } = banClassMemberSchema.parse(input);
  await requireClassAdmin(classId);

  // `userId` diambil dari body karena sasarannya orang lain, bukan pengguna yang login.
  const anggota = await classMemberModel.removeMember(classId, userId, {
    ban: { reason },
    onlyMembers: true,
  });
  // Yang bisa diblokir hanya orang yang masih menjadi anggota kelas ini.
  if (!anggota) throw new NotFoundError("Anggota kelas tidak ditemukan.");

  const blokir = await classMemberModel.findBan(classId, userId);
  if (!blokir) throw new Error("Blokir yang baru dibuat tidak ditemukan.");

  return toClassBanDto(blokir);
}

/**Membuka blokir anggota. Wewenang admin kelas (PRD F5) */
export async function unbanClassMember(classId: string, userId: string): Promise<null> {
  await requireClassAdmin(classId);

  const berhasil = await classMemberModel.unban(classId, userId);
  if (!berhasil) throw new NotFoundError("Blokir anggota tidak ditemukan.");

  return null;
}

/**
 * Keluar dari kelas sendiri. Berlaku untuk anggota maupun admin, juga di kelas yang
 * sudah diarsipkan. Admin terakhir ditolak `CONFLICT` karena kelas wajib punya admin.
 * Jabatan PJ di subkelas kelas itu ikut dicabut.
 */
export async function leaveClass(classId: string): Promise<null> {
  const user = await requireAuth();

  const anggota = await classMemberModel.removeMember(classId, user.id);
  if (!anggota) throw new NotFoundError("Kamu bukan anggota kelas ini.");

  return null;
}
