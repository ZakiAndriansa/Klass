import "server-only";

import { requireAuth } from "@/server/auth";
import { ConflictError, NotFoundError } from "@/server/http";
import { classModel } from "@/server/models/class";
import { classMemberModel } from "@/server/models/class-member";
import { requireSuperadmin } from "@/server/permissions";
import {
  acceptAdminInviteSchema,
  createAdminInviteSchema,
  type AdminInviteDto,
} from "@/types/api/admin-invite";
import { paginationSchema, type ListMeta } from "@/types/api/common";

type InviteRow = NonNullable<Awaited<ReturnType<typeof classMemberModel.createAdminInvite>>>;

/**
 * Bentuk DTO undangan admin. `className` tidak selalu datang dari model: daftar
 * undangan sudah membawanya lewat join ke tabel kelas, sedangkan create dan
 * accept hanya mengembalikan baris undangan, jadi namanya dioper controller.
 */
function toAdminInviteDto(row: InviteRow, className: string): AdminInviteDto {
  return {
    id: row.id,
    classId: row.classId,
    className,
    email: row.email,
    status: row.status,
    invitedBy: row.invitedBy ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * Kelas harus ada dan sudah `active`.
 *
 * `requireSuperadmin` hanya memeriksa peran di tingkat website, bukan keadaan
 * kelas, dan model pun hanya memastikan barisnya ada. Tanpa pemeriksaan ini
 * undangan bisa terbuat untuk kelas yang masih diajukan atau sudah ditolak.
 */
async function requireActiveClass(classId: string) {
  const kelas = await classModel.findById(classId);
  if (!kelas || kelas.status !== "active") {
    throw new NotFoundError("Kelas tidak ditemukan.");
  }
  return kelas;
}

/**Mengundang seseorang menjadi admin kelas. Wewenang superadmin (PRD F3) */
export async function createAdminInvite(classId: string, input: unknown): Promise<AdminInviteDto> {
  const { email } = createAdminInviteSchema.parse(input);
  const user = await requireSuperadmin();
  const kelas = await requireActiveClass(classId);

  // Model hanya mengembalikan baris undangan, jadi nama kelas diambil dari
  // kelas yang barusan diperiksa di atas.
  const row = await classMemberModel.createAdminInvite({ classId, email, invitedBy: user.id });
  if (!row) throw new NotFoundError("Kelas tidak ditemukan.");

  return toAdminInviteDto(row, kelas.name);
}

/**List undangan admin di satu kelas. Wewenang superadmin (PRD F3) */
export async function listClassAdminInvites(
  classId: string,
  searchParams: URLSearchParams,
): Promise<{ items: AdminInviteDto[]; meta: ListMeta }> {
  const { page, limit } = paginationSchema.parse(Object.fromEntries(searchParams));

  await requireSuperadmin();
  await requireActiveClass(classId);

  const { rows, total } = await classMemberModel.listInvitesByClass(classId, { page, limit });

  return {
    // Model sudah menyertakan nama kelas lewat join, jadi tinggal diteruskan.
    items: rows.map((row) => toAdminInviteDto(row, row.className)),
    meta: { page, limit, total },
  };
}

/**Mencabut undangan admin yang masih menunggu. Wewenang superadmin (PRD F3) */
export async function revokeClassAdminInvite(classId: string, inviteId: string): Promise<null> {
  await requireSuperadmin();
  await requireActiveClass(classId);

  const hasil = await classMemberModel.revokeAdminInvite(classId, inviteId);
  if (hasil === "not_found") throw new NotFoundError("Undangan admin tidak ditemukan.");
  if (hasil === "decided") {
    throw new ConflictError("Undangan sudah diterima atau dicabut, jadi tidak bisa dicabut lagi.");
  }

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
    items: rows.map((row) => toAdminInviteDto(row, row.className)),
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
  const kelas = await classModel.findById(classId);
  if (!kelas || kelas.status === "pending" || kelas.status === "rejected") {
    throw new NotFoundError("Kelas tidak ditemukan.");
  }
  if (kelas.status === "archived") throw new ConflictError("Kelas sudah diarsipkan.");

  // Model mencocokkan inviteId, classId, dan email sesi sekaligus. Kiriman
  // classId kelas lain dijawab null, bukan diterima diam-diam.
  const row = await classMemberModel.acceptAdminInvite(classId, inviteId, user.email, user.id);
  if (!row) throw new NotFoundError("Undangan admin tidak ditemukan.");

  return toAdminInviteDto(row, kelas.name);
}
