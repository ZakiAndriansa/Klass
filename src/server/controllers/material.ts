import "server-only";

import { env } from "@/env";
import { paginationSchema, type ListMeta } from "@/types/api/common";
import { NotFoundError, ValidationError } from "@/server/http";
import { materialModel } from "@/server/models/material";
import {
  requireClassMember,
  requireSubclassManager,
  requireSubclassMember,
} from "@/server/permissions";
import {
  ALLOWED_PHOTO_TYPES,
  MAX_PHOTO_SIZE,
  createMaterialSchema,
  createPhotoMaterialSchema,
  type MaterialDto,
} from "@/types/api/material";

type MaterialRow = NonNullable<Awaited<ReturnType<typeof materialModel.findById>>>;

/** Alamat untuk menampilkan foto materi. */
function photoUrl(getline: MaterialRow) {
  return `${env.NEXT_PUBLIC_APP_URL}/api/v1/subclasses/${getline.subclassId}/materials/${getline.id}/photo`;
}

function toMaterialDto(getline: MaterialRow): MaterialDto {
  return {
    id: getline.id,
    subclassId: getline.subclassId,
    uploadedBy: getline.uploadedBy,
    title: getline.title,
    // Materi foto selalu menunjuk ke URL foto Klass; materi lama tetap memakai fileUrl tersimpan.
    fileUrl: getline.fileType ? photoUrl(getline) : getline.fileUrl,
    fileType: getline.fileType,
    linkUrl: getline.linkUrl,
    fileName: getline.fileName,
    fileSize: getline.fileSize,
    createdAt: getline.createdAt.toISOString(),
    updatedAt: getline.updatedAt.toISOString(),
  };
}

function tolakFoto(pesan: string): never {
  throw new ValidationError(pesan, { file: [pesan] });
}

/**
 * Menambahkan materi berupa tautan (video, dokumen, dan lainnya) dalam subkelas tertentu.
 * Siapa yang boleh : Admin kelas atau PJ subkelas tersebut.
 */
export async function createMaterial(subclassId: string, bodyInput: unknown): Promise<MaterialDto> {
  const input = createMaterialSchema.parse(bodyInput);

  const { user } = await requireSubclassManager(subclassId);

  const getline = await materialModel.create({
    subclassId,
    uploadedBy: user.id,
    title: input.title,
    linkUrl: input.linkUrl,
  });

  if (!getline) {
    throw new NotFoundError("Subclass tidak ditemukan.");
  }

  return toMaterialDto(getline);
}

/**
 * Menambahkan materi berupa foto (multipart/form-data: `title` dan `file`).
 * Fotonya disimpan di tabel materi. Maksimal 5 MB, hanya JPG, PNG, WEBP, atau GIF.
 * Siapa yang boleh : Admin kelas atau PJ subkelas tersebut.
 *
 * Berbeda dari controller lain, izin diperiksa SEBELUM body dibaca: `bacaForm` baru
 * dipanggil setelah lolos, supaya orang tanpa hak tidak bisa membuat server membaca
 * unggahan besar.
 */
export async function createPhotoMaterial(
  subclassId: string,
  bacaForm: () => Promise<FormData>,
): Promise<MaterialDto> {
  const { user } = await requireSubclassManager(subclassId);
  const form = await bacaForm();

  const judul = form.get("title");
  const input = createPhotoMaterialSchema.parse({
    title: typeof judul === "string" ? judul : undefined,
  });

  const foto = form.get("file");
  if (!(foto instanceof File)) tolakFoto("Kirim satu foto pada field file.");
  if (foto.size === 0) tolakFoto("Foto tidak boleh kosong.");
  if (foto.size > MAX_PHOTO_SIZE) tolakFoto("Ukuran foto maksimal 5 MB.");
  if (!(ALLOWED_PHOTO_TYPES as readonly string[]).includes(foto.type)) {
    tolakFoto("Hanya foto JPG, PNG, WEBP, atau GIF. Video dan berkas lain kirim sebagai tautan.");
  }

  const getline = await materialModel.create({
    subclassId,
    uploadedBy: user.id,
    title: input.title,
    fileName: foto.name.trim().slice(0, 255) || "foto",
    fileSize: foto.size,
    fileType: foto.type,
    fileData: Buffer.from(await foto.arrayBuffer()),
  });

  if (!getline) {
    throw new NotFoundError("Subclass tidak ditemukan.");
  }

  return toMaterialDto(getline);
}

/**
 * Mengambil isi foto satu materi.
 * Siapa yang boleh: Anggota kelas tersebut atau Superadmin.
 */
export async function getMaterialPhoto(subclassId: string, materialId: string) {
  await requireSubclassMember(subclassId);

  const foto = await materialModel.findPhoto(subclassId, materialId);
  if (!foto) {
    throw new NotFoundError("Foto materi tidak ditemukan.");
  }

  return foto;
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
  const { page, limit } = paginationSchema.parse(queryInput);

  await requireSubclassMember(subclassId);

  const hasil = await materialModel.listBySubclass(subclassId, { page, limit });

  return {
    data: hasil.rows.map(toMaterialDto),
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

  return toMaterialDto(getline);
}

/**
 * Mengambil seluruh daftar materi di dalam satu kelas (berhalaman).
 * Siapa yang boleh: Anggota kelas tersebut atau Superadmin.
 */
export async function listMaterialsByClass(
  classId: string,
  queryInput: unknown = {},
): Promise<{ data: MaterialDto[]; meta: ListMeta }> {
  const { page, limit } = paginationSchema.parse(queryInput);

  await requireClassMember(classId);

  const hasil = await materialModel.listByClass(classId, { page, limit });

  return {
    data: hasil.rows.map(toMaterialDto),
    meta: {
      page,
      limit,
      total: hasil.total,
    },
  };
}
