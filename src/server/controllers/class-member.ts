import "server-only";

import { requireAuth } from "@/server/auth";
import { NotFoundError } from "@/server/http";
import { classMemberModel } from "@/server/models/class-member";
import { requireClassMember } from "@/server/permissions";
import {
  joinClassSchema,
  type ClassMemberDto,
  type MembershipDto,
} from "@/types/api/class-member";
import { paginationSchema, type ListMeta } from "@/types/api/common";

type MemberRow = NonNullable<Awaited<ReturnType<typeof classMemberModel.join>>>;
type MemberListRow = Awaited<ReturnType<typeof classMemberModel.listMembers>>["rows"][number];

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

/**Menggabungkan diri ke kelas */
export async function joinClass(classId: string, input: unknown): Promise<MembershipDto> {
  const { inviteCode } = joinClassSchema.parse(input);
  const user = await requireAuth();

  const row = await classMemberModel.join(classId, user.id, inviteCode);
  // Model mengembalikan null untuk kelas yang tidak ada, belum aktif, atau kode salah.
  if (!row) throw new NotFoundError("Kelas tidak ditemukan, atau kode undangannya salah.");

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
