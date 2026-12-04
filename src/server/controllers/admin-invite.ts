import "server-only";

import { requireAuth } from "@/server/auth";
import { NotFoundError } from "@/server/http";
import { classMemberModel } from "@/server/models/class-member";
import { requireClassAdmin } from "@/server/permissions";
import {
  acceptAdminInviteSchema,
  createAdminInviteSchema,
  type AdminInviteDto,
} from "@/types/api/admin-invite";
import { paginationSchema, type ListMeta } from "@/types/api/common";

type InviteRow = NonNullable<Awaited<ReturnType<typeof classMemberModel.createAdminInvite>>>;

function toAdminInviteDto(row: InviteRow): AdminInviteDto {
  return {
    id: row.id,
    classId: row.classId,
    email: row.email,
    status: row.status,
    invitedBy: row.invitedBy ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

/**Mengundang seseorang menjadi admin kelas */
export async function createAdminInvite(
  classId: string,
  input: unknown,
): Promise<AdminInviteDto> {
  const { email } = createAdminInviteSchema.parse(input);
  const { user } = await requireClassAdmin(classId);

  const row = await classMemberModel.createAdminInvite({ classId, email, invitedBy: user.id });
  if (!row) throw new NotFoundError("Kelas tidak ditemukan.");

  return toAdminInviteDto(row);
}

/**List undangan admin di satu kelas */
export async function listClassAdminInvites(
  classId: string,
  searchParams: URLSearchParams,
): Promise<{ items: AdminInviteDto[]; meta: ListMeta }> {
  const { page, limit } = paginationSchema.parse(Object.fromEntries(searchParams));

  await requireClassAdmin(classId);

  const { rows, total } = await classMemberModel.listInvitesByClass(classId, { page, limit });

  return {
    items: rows.map(toAdminInviteDto),
    meta: { page, limit, total },
  };
}

/**Mencabut undangan admin yang masih menunggu */
export async function revokeClassAdminInvite(
  classId: string,
  inviteId: string,
): Promise<null> {
  await requireClassAdmin(classId);

  const berhasil = await classMemberModel.revokeAdminInvite(classId, inviteId);
  if (!berhasil) throw new NotFoundError("Undangan admin tidak ditemukan.");

  return null;
}

/**List undangan admin yang ditujukan kepada pengguna yang sedang login */
export async function listMyAdminInvites(
  searchParams: URLSearchParams,
): Promise<{ items: AdminInviteDto[]; meta: ListMeta }> {
  const { page, limit } = paginationSchema.parse(Object.fromEntries(searchParams));
  const user = await requireAuth();

  const { rows, total } = await classMemberModel.listAdminInvites(user.email, { page, limit });

  return {
    items: rows.map(toAdminInviteDto),
    meta: { page, limit, total },
  };
}

/**Menerima undangan admin. `classId` diambil dari body, email dari sesi */
export async function acceptMyAdminInvite(
  inviteId: string,
  input: unknown,
): Promise<AdminInviteDto> {
  const { classId } = acceptAdminInviteSchema.parse(input);
  const user = await requireAuth();

  // Model mencocokkan inviteId, classId, dan email sesi sekaligus. Kiriman
  // classId kelas lain dijawab null, bukan diterima diam-diam.
  const row = await classMemberModel.acceptAdminInvite(classId, inviteId, user.email, user.id);
  if (!row) throw new NotFoundError("Undangan admin tidak ditemukan.");

  return toAdminInviteDto(row);
}
