import "server-only";

import type { ListMeta } from "@/types/api/common";
import { NotFoundError } from "@/server/http";
import { materialModel } from "@/server/models/material";
import { paginationQuerySchema } from "@/types/api/subclass";
import {
  requireClassMember,
  requireSubclassManager,
  requireSubclassMember,
} from "@/server/permissions";
import { createMaterialSchema, type MaterialDto } from "@/types/api/material";

/**
 * Menambahkan materi baru dalam subkelas tertentu
 * Siapa yang boleh : Admin kelas atau PJ subkelas tersebut.
 */
export async function createMaterial(subclassId: string, bodyInput: unknown): Promise<MaterialDto> {
  const input = createMaterialSchema.parse(bodyInput);

  const { user } = await requireSubclassManager(subclassId);

  const getline = await materialModel.create({
    subclassId,
    uploadedBy: user.id,
    title: input.title,
    fileUrl: input.fileUrl ?? null,
    linkUrl: input.linkUrl ?? null,
    fileName: input.fileName ?? null,
    fileSize: input.fileSize ?? null,
  });

  if (!getline) {
    throw new NotFoundError("Subclass tidak ditemukan.");
  }

  return {
    id: getline.id,
    subclassId: getline.subclassId,
    uploadedBy: getline.uploadedBy,
    title: getline.title,
    fileUrl: getline.fileUrl,
    linkUrl: getline.linkUrl,
    fileName: getline.fileName,
    fileSize: getline.fileSize,
    createdAt: getline.createdAt.toISOString(),
    updatedAt: getline.updatedAt.toISOString(),
  };
}

/**
 * Menghapus materi dalam subkelas tertentu
 * Siapa yang boleh : Admin kelas atau PJ subkelas tersebut.
 */
export async function removeMaterial(subclassId: string, materialId: string): Promise<null> {
  await requireSubclassManager(subclassId);

  const getline = await materialModel.remove(subclassId, materialId);
  if (!getline) {
    throw new NotFoundError("Materi tidak ditemukan");
  }

  return null;
}

/**
 * Mengambil daftar materi di dalam suatu subkelas (berhalaman).
 * Siapa yang boleh: Anggota kelas tersebut atau Superadmin.
 */
export async function listMaterials(
  subclassId: string,
  queryInput: unknown = {},
): Promise<{ data: MaterialDto[]; meta: ListMeta }> {
  const { page, limit } = paginationQuerySchema.parse(queryInput);

  await requireSubclassMember(subclassId);

  const hasil = await materialModel.listBySubclass(subclassId, { page, limit });

  return {
    data: hasil.rows.map((getline) => ({
      id: getline.id,
      subclassId: getline.subclassId,
      uploadedBy: getline.uploadedBy,
      title: getline.title,
      fileUrl: getline.fileUrl,
      linkUrl: getline.linkUrl,
      fileName: getline.fileName,
      fileSize: getline.fileSize,
      createdAt: getline.createdAt.toISOString(),
      updatedAt: getline.updatedAt.toISOString(),
    })),
    meta: {
      page,
      limit,
      total: hasil.total,
    },
  };
}

/**
 * Mengambil detail satu materi di dalam subkelas.
 * Siapa yang boleh: Anggota kelas tersebut atau Superadmin.
 */
export async function getMaterial(subclassId: string, materialId: string): Promise<MaterialDto> {
  await requireSubclassMember(subclassId);

  const getline = await materialModel.findById(subclassId, materialId);
  if (!getline) {
    throw new NotFoundError("Materi tidak ditemukan.");
  }

  return {
    id: getline.id,
    subclassId: getline.subclassId,
    uploadedBy: getline.uploadedBy,
    title: getline.title,
    fileUrl: getline.fileUrl,
    linkUrl: getline.linkUrl,
    fileName: getline.fileName,
    fileSize: getline.fileSize,
    createdAt: getline.createdAt.toISOString(),
    updatedAt: getline.updatedAt.toISOString(),
  };
}

/**
 * Mengambil seluruh daftar materi di dalam satu kelas (berhalaman).
 * Siapa yang boleh: Anggota kelas tersebut atau Superadmin.
 */
export async function listMaterialsByClass(
  classId: string,
  queryInput: unknown = {},
): Promise<{ data: MaterialDto[]; meta: ListMeta }> {
  const { page, limit } = paginationQuerySchema.parse(queryInput);

  await requireClassMember(classId);

  const hasil = await materialModel.listByClass(classId, { page, limit });

  return {
    data: hasil.rows.map((getline) => ({
      id: getline.id,
      subclassId: getline.subclassId,
      uploadedBy: getline.uploadedBy,
      title: getline.title,
      fileUrl: getline.fileUrl,
      linkUrl: getline.linkUrl,
      fileName: getline.fileName,
      fileSize: getline.fileSize,
      createdAt: getline.createdAt.toISOString(),
      updatedAt: getline.updatedAt.toISOString(),
    })),
    meta: {
      page,
      limit,
      total: hasil.total,
    },
  };
}
