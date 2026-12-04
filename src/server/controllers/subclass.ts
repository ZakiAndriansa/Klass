import "server-only";

import { NotFoundError } from "@/server/http/errors";
import { subclassModel } from "@/server/models/subclass";
import { requireClassAdmin, requireClassMember, requireSubclassMember } from "@/server/permissions";
import {
  assignPjSchema,
  createSubclassSchema,
  updateSubclassSchema,
  paginationQuerySchema,
  type SubclassPjItemDto,
  type SubclassDto,
  type SubclassPjDto,
} from "@/types/api/subclass";
import { requireAuth } from "@/server/auth";
import type { ListMeta } from "@/types/api/common";

/**
 * Membuat subkelas baru di dalam suatu kelas.
 * Siapa yang boleh: Hanya Admin kelas tersebut
 */
export async function createSubclass(classId: string, bodyInput: unknown): Promise<SubclassDto> {
  const input = createSubclassSchema.parse(bodyInput);

  await requireClassAdmin(classId);

  const getline = await subclassModel.create(
    {
      classId,
      name: input.name,
      description: input.description ?? null,
    },
    input.pjUserIds,
  );

  if (!getline) {
    throw new NotFoundError("Kelas tidak ditemukan.");
  }

  return {
    id: getline.id,
    classId: getline.classId,
    name: getline.name,
    description: getline.description,
    createdAt: getline.createdAt.toISOString(),
    updatedAt: getline.updatedAt.toISOString(),
  };
}

/**
 * Mengubah isi subkelas di dalam suatu kelas.
 * Siapa yang boleh: Hanya Admin kelas tersebut
 */
export async function updateSubclass(subclassId: string, bodyInput: unknown): Promise<SubclassDto> {
  const input = updateSubclassSchema.parse(bodyInput);

  await requireAuth();

  const oldSubclass = await subclassModel.findById(subclassId);
  if (!oldSubclass) {
    throw new NotFoundError("Subkelas tidak ditemukan.");
  }

  await requireClassAdmin(oldSubclass.classId);

  const getline = await subclassModel.update(oldSubclass.classId, subclassId, {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.description !== undefined ? { description: input.description } : {}),
  });

  if (!getline) {
    throw new NotFoundError("Subkelas tidak ditemukan.");
  }

  return {
    id: getline.id,
    classId: getline.classId,
    name: getline.name,
    description: getline.description,
    createdAt: getline.createdAt.toISOString(),
    updatedAt: getline.updatedAt.toISOString(),
  };
}

/**
 * Menghapus subkelas dalam suatu kelas.
 * Siapa yang boleh: Hanya Admin kelas tersebut.
 */
export async function deleteSubclass(subclassId: string): Promise<null> {
  await requireAuth();

  const oldSubclass = await subclassModel.findById(subclassId);
  if (!oldSubclass) {
    throw new NotFoundError("Subkelas tidak ditemukan.");
  }

  await requireClassAdmin(oldSubclass.classId);

  const getline = await subclassModel.remove(oldSubclass.classId, subclassId);
  if (!getline) {
    throw new NotFoundError("Subkelas tidak ditemukan.");
  }

  return null;
}

/**
 * Menunjuk seorang untuk menjadi PJ subkelas.
 * Siapa yang boleh: Hanya Admin kelas tersebut.
 */
export async function assignPj(subclassId: string, bodyInput: unknown): Promise<SubclassPjDto> {
  const input = assignPjSchema.parse(bodyInput);

  await requireAuth();

  const oldSubclass = await subclassModel.findById(subclassId);
  if (!oldSubclass) {
    throw new NotFoundError("Subkelas tidak ditemukan.");
  }

  await requireClassAdmin(oldSubclass.classId);

  const getline = await subclassModel.assignPj(oldSubclass.classId, subclassId, input.userId);
  if (!getline) {
    throw new NotFoundError("Subkelas tidak ditemukan.");
  }

  return {
    subclassId: getline.subclassId,
    userId: getline.userId,
    createdAt: getline.createdAt.toISOString(),
  };
}

/**
 * Mencabut seorang untuk dari PJ subkelas.
 * Siapa yang boleh: Hanya Admin kelas tersebut.
 */
export async function unassignPj(subclassId: string, userId: string): Promise<null> {
  await requireAuth();

  const oldSubclass = await subclassModel.findById(subclassId);
  if (!oldSubclass) {
    throw new NotFoundError("Subkelas tidak ditemukan.");
  }

  await requireClassAdmin(oldSubclass.classId);

  const getline = await subclassModel.unassignPj(oldSubclass.classId, subclassId, userId);
  if (!getline) {
    throw new NotFoundError("PJ Subkelas tidak ditemukan.");
  }

  return null;
}

/**
 * Mengambil daftar subkelas di dalam suatu kelas (berhalaman).
 * Siapa yang boleh: Anggota kelas tersebut atau Superadmin.
 */
export async function listSubclasses(
  classId: string,
  queryInput: unknown = {},
): Promise<{ data: SubclassDto[]; meta: ListMeta }> {
  const { page, limit } = paginationQuerySchema.parse(queryInput);

  await requireClassMember(classId);

  const hasil = await subclassModel.listByClass(classId, { page, limit });

  return {
    data: hasil.rows.map((baris) => ({
      id: baris.id,
      classId: baris.classId,
      name: baris.name,
      description: baris.description,
      createdAt: baris.createdAt.toISOString(),
      updatedAt: baris.updatedAt.toISOString(),
    })),
    meta: {
      page,
      limit,
      total: hasil.total,
    },
  };
}

/**
 * Mengambil daftar PJ pada suatu subkelas (berhalaman).
 * Siapa yang boleh: Anggota kelas tersebut atau Superadmin.
 */
export async function listPj(
  subclassId: string,
  queryInput: unknown = {},
): Promise<{ data: SubclassPjItemDto[]; meta: ListMeta }> {
  const { page, limit } = paginationQuerySchema.parse(queryInput);

  await requireSubclassMember(subclassId);

  const hasil = await subclassModel.listPj(subclassId, { page, limit });

  return {
    data: hasil.rows.map((baris) => ({
      subclassId: baris.pj.subclassId,
      userId: baris.pj.userId,
      name: baris.name,
      image: baris.image,
      createdAt: baris.pj.createdAt.toISOString(),
    })),
    meta: {
      page,
      limit,
      total: hasil.total,
    },
  };
}
