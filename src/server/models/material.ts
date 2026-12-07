import "server-only";
import { and, desc, eq, inArray, type SQL } from "drizzle-orm";

import { db } from "@/server/db";
import { materials, subclasses } from "@/server/db/schema/subclass";
import { ValidationError } from "@/server/http/errors";

import { lockSubclassForContent } from "./membership";
import { paginate, type Pagination } from "./query";

type Material = typeof materials.$inferSelect;
type NewMaterial = Pick<
  typeof materials.$inferInsert,
  | "subclassId"
  | "uploadedBy"
  | "title"
  | "fileUrl"
  | "linkUrl"
  | "fileName"
  | "fileSize"
  | "fileData"
  | "fileType"
>;
type MaterialChanges = Partial<
  Pick<NewMaterial, "title" | "fileUrl" | "linkUrl" | "fileName" | "fileSize">
>;

/**
 * Semua kolom kecuali isi foto. Daftar dan detail materi tidak ikut membawa fotonya,
 * yang dibaca terpisah lewat `findPhoto`.
 */
const kolomMateri = {
  id: materials.id,
  subclassId: materials.subclassId,
  uploadedBy: materials.uploadedBy,
  title: materials.title,
  fileUrl: materials.fileUrl,
  linkUrl: materials.linkUrl,
  fileName: materials.fileName,
  fileSize: materials.fileSize,
  fileType: materials.fileType,
  createdAt: materials.createdAt,
  updatedAt: materials.updatedAt,
};

const materialFilter = (subclassId: string, id: string) =>
  and(eq(materials.subclassId, subclassId), eq(materials.id, id));

async function readMaterial(koneksi: Pick<typeof db, "select">, subclassId: string, id: string) {
  const [materi] = await koneksi
    .select(kolomMateri)
    .from(materials)
    .where(materialFilter(subclassId, id))
    .limit(1);
  return materi ?? null;
}

function ensureHasSource(
  fileUrl: Material["fileUrl"] | undefined,
  linkUrl: Material["linkUrl"] | undefined,
  adaFoto = false,
) {
  if (!fileUrl && !linkUrl && !adaFoto)
    throw new ValidationError("Materi harus memiliki file atau tautan.");
}

async function listMaterials(filter: SQL, halaman: Pagination) {
  return paginate(halaman, db.$count(materials, filter), (limit, offset) =>
    db
      .select(kolomMateri)
      .from(materials)
      .where(filter)
      .orderBy(desc(materials.createdAt), desc(materials.id))
      .limit(limit)
      .offset(offset),
  );
}

export const materialModel = {
  findById(subclassId: string, id: string) {
    return readMaterial(db, subclassId, id);
  },

  /** Isi foto materi beserta jenisnya. `null` bila materi tidak ada atau bukan foto. */
  async findPhoto(subclassId: string, id: string) {
    const [foto] = await db
      .select({
        fileData: materials.fileData,
        fileType: materials.fileType,
        fileName: materials.fileName,
        fileSize: materials.fileSize,
      })
      .from(materials)
      .where(materialFilter(subclassId, id))
      .limit(1);
    if (!foto?.fileData || !foto.fileType) return null;
    return { ...foto, fileData: foto.fileData, fileType: foto.fileType };
  },

  listBySubclass(subclassId: string, halaman: Pagination) {
    return listMaterials(eq(materials.subclassId, subclassId), halaman);
  },

  listByClass(classId: string, halaman: Pagination) {
    const subkelasDiKelas = db
      .select({ id: subclasses.id })
      .from(subclasses)
      .where(eq(subclasses.classId, classId));
    return listMaterials(inArray(materials.subclassId, subkelasDiKelas), halaman);
  },

  async create({
    subclassId,
    uploadedBy,
    title,
    fileUrl,
    linkUrl,
    fileName,
    fileSize,
    fileData,
    fileType,
  }: NewMaterial) {
    ensureHasSource(fileUrl, linkUrl, Boolean(fileData));
    return db.transaction(async (transaksi) => {
      if (!(await lockSubclassForContent(transaksi, subclassId))) return null;
      const [hasil] = await transaksi
        .insert(materials)
        .values({
          subclassId,
          uploadedBy,
          title,
          fileUrl,
          linkUrl,
          fileName,
          fileSize,
          fileData,
          fileType,
        })
        .$returningId();
      if (!hasil) throw new Error("ID materi yang baru dibuat tidak tersedia.");
      const materi = await readMaterial(transaksi, subclassId, hasil.id);
      if (!materi) throw new Error("Materi yang baru dibuat tidak ditemukan.");
      return materi;
    });
  },

  async update(
    subclassId: string,
    id: string,
    { title, fileUrl, linkUrl, fileName, fileSize }: MaterialChanges,
  ) {
    return db.transaction(async (transaksi) => {
      if (!(await lockSubclassForContent(transaksi, subclassId))) return null;
      const filter = materialFilter(subclassId, id);
      const [materi] = await transaksi
        .select(kolomMateri)
        .from(materials)
        .where(filter)
        .for("update");
      if (!materi) return null;

      const perubahan = { title, fileUrl, linkUrl, fileName, fileSize };
      if (Object.values(perubahan).every((nilai) => nilai === undefined)) return materi;
      if (fileUrl !== undefined || linkUrl !== undefined) {
        ensureHasSource(
          fileUrl === undefined ? materi.fileUrl : fileUrl,
          linkUrl === undefined ? materi.linkUrl : linkUrl,
          materi.fileType !== null,
        );
      }

      await transaksi.update(materials).set(perubahan).where(filter);
      return readMaterial(transaksi, subclassId, id);
    });
  },

  async remove(subclassId: string, id: string) {
    return db.transaction(async (transaksi) => {
      if (!(await lockSubclassForContent(transaksi, subclassId))) return false;
      const [hasil] = await transaksi.delete(materials).where(materialFilter(subclassId, id));
      return hasil.affectedRows > 0;
    });
  },
};
