import "server-only";

import { NotFoundError } from "@/server/http";
import { materialModel } from "@/server/models/material";
import { requireSubclassManager } from "@/server/permissions";
import { createMaterialSchema, type MaterialDto } from "@/types/api/material";

/**
 * Menambahkan materi baru dalam subkelas tertentu
 * Siapa yang boleh : hanya PJ subkelas tersebut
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
