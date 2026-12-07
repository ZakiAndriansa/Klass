import { beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";

import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from "@/server/http/errors";
import { materialModel } from "@/server/models/material";
import {
  requireClassMember,
  requireSubclassManager,
  requireSubclassMember,
} from "@/server/permissions";

import { MAX_PHOTO_SIZE } from "@/types/api/material";

import {
  createMaterial,
  createPhotoMaterial,
  getMaterialPhoto,
  removeMaterial,
  getMaterial,
  listMaterials,
  listMaterialsByClass,
} from "@/server/controllers/material";

vi.mock("@/env", () => ({ env: { NEXT_PUBLIC_APP_URL: "https://klass.test" } }));

// Mocking model Fadlan
vi.mock("@/server/models/material", () => ({
  materialModel: {
    create: vi.fn(),
    findPhoto: vi.fn(),
    remove: vi.fn(),
    findById: vi.fn(),
    listBySubclass: vi.fn(),
    listByClass: vi.fn(),
  },
}));

// Mocking lapisan izin Zaki
vi.mock("@/server/permissions", () => ({
  requireClassMember: vi.fn(),
  requireSubclassManager: vi.fn(),
  requireSubclassMember: vi.fn(),
}));

type AksesPengelola = Awaited<ReturnType<typeof requireSubclassManager>>;

const mockAksesPj = {
  user: {
    id: "user-pj",
    name: "PJ Contoh",
    email: "pj@klass.test",
    image: null,
    isSuperadmin: false,
  },
  role: "member" as const,
  classData: { id: "kelas-abc", status: "active" },
  subclass: { id: "sub-1", classId: "kelas-abc", name: "Basis Data" },
} as unknown as AksesPengelola;

describe("materi controller - createMaterial", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("berhasil membuat materi berupa tautan bila pemanggil adalah pengelola subkelas", async () => {
    const sekarang = new Date();
    vi.mocked(requireSubclassManager).mockResolvedValue(mockAksesPj);
    vi.mocked(materialModel.create).mockResolvedValue({
      id: "mat-123",
      subclassId: "sub-1",
      uploadedBy: "user-pj",
      title: "Bab 1 Normalisasi",
      fileUrl: null,
      linkUrl: "https://example.test/bab-1",
      fileName: null,
      fileSize: null,
      fileType: null,
      createdAt: sekarang,
      updatedAt: sekarang,
    });

    const hasil = await createMaterial("sub-1", {
      title: "Bab 1 Normalisasi",
      linkUrl: "https://example.test/bab-1",
    });

    expect(requireSubclassManager).toHaveBeenCalledWith("sub-1");
    expect(materialModel.create).toHaveBeenCalledWith({
      subclassId: "sub-1",
      uploadedBy: "user-pj",
      title: "Bab 1 Normalisasi",
      linkUrl: "https://example.test/bab-1",
    });
    expect(hasil).toEqual({
      id: "mat-123",
      subclassId: "sub-1",
      uploadedBy: "user-pj",
      title: "Bab 1 Normalisasi",
      fileUrl: null,
      linkUrl: "https://example.test/bab-1",
      fileName: null,
      fileSize: null,
      fileType: null,
      createdAt: sekarang.toISOString(),
      updatedAt: sekarang.toISOString(),
    });
  });

  it("memakai id pengguna dari sesi untuk uploadedBy dan mengabaikan uploadedBy di body", async () => {
    const sekarang = new Date();
    vi.mocked(requireSubclassManager).mockResolvedValue(mockAksesPj);
    vi.mocked(materialModel.create).mockResolvedValue({
      id: "mat-125",
      subclassId: "sub-1",
      uploadedBy: "user-pj",
      title: "Catatan Kuliah",
      fileUrl: null,
      linkUrl: "https://example.test/catatan",
      fileName: null,
      fileSize: null,
      fileType: null,
      createdAt: sekarang,
      updatedAt: sekarang,
    });

    await createMaterial("sub-1", {
      uploadedBy: "user-palsu",
      title: "Catatan Kuliah",
      linkUrl: "https://example.test/catatan",
    });

    expect(materialModel.create).toHaveBeenCalledWith({
      subclassId: "sub-1",
      uploadedBy: "user-pj",
      title: "Catatan Kuliah",
      linkUrl: "https://example.test/catatan",
    });
  });

  it("menolak pembuatan dan tidak memanggil model bila pemanggil belum login", async () => {
    vi.mocked(requireSubclassManager).mockRejectedValue(
      new UnauthorizedError("Kamu harus login lebih dulu."),
    );

    await expect(
      createMaterial("sub-1", {
        title: "Bab 1",
        linkUrl: "https://example.test/bab-1",
      }),
    ).rejects.toThrow(UnauthorizedError);

    expect(materialModel.create).not.toHaveBeenCalled();
  });

  it("menolak pembuatan dan tidak memanggil model bila pemanggil bukan admin kelas atau PJ subkelas", async () => {
    vi.mocked(requireSubclassManager).mockRejectedValue(
      new ForbiddenError("Hanya admin kelas atau PJ subkelas ini yang boleh melakukan ini."),
    );

    await expect(
      createMaterial("sub-1", {
        title: "Bab 1",
        linkUrl: "https://example.test/bab-1",
      }),
    ).rejects.toThrow(ForbiddenError);

    expect(materialModel.create).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila subkelas tidak ditemukan", async () => {
    vi.mocked(requireSubclassManager).mockRejectedValue(
      new NotFoundError("Subkelas tidak ditemukan."),
    );

    await expect(
      createMaterial("sub-palsu", {
        title: "Bab 1",
        linkUrl: "https://example.test/bab-1",
      }),
    ).rejects.toThrow(NotFoundError);

    expect(materialModel.create).not.toHaveBeenCalled();
  });

  it("melempar ConflictError bila kelas sudah diarsipkan", async () => {
    vi.mocked(requireSubclassManager).mockRejectedValue(
      new ConflictError("Kelas ini sudah diarsipkan, jadi isinya tidak bisa diubah."),
    );

    await expect(
      createMaterial("sub-1", {
        title: "Bab 1",
        linkUrl: "https://example.test/bab-1",
      }),
    ).rejects.toThrow(ConflictError);

    expect(materialModel.create).not.toHaveBeenCalled();
  });

  it("menolak pembuatan jika judul materi kosong (validasi Zod)", async () => {
    await expect(
      createMaterial("sub-1", {
        title: "",
        linkUrl: "https://example.test/bab-1",
      }),
    ).rejects.toThrow(ZodError);

    expect(requireSubclassManager).not.toHaveBeenCalled();
    expect(materialModel.create).not.toHaveBeenCalled();
  });

  it("menolak pembuatan jika judul materi melebihi 150 karakter (validasi Zod)", async () => {
    const judulPanjang = "a".repeat(151);

    await expect(
      createMaterial("sub-1", {
        title: judulPanjang,
        linkUrl: "https://example.test/bab-1",
      }),
    ).rejects.toThrow(ZodError);

    expect(requireSubclassManager).not.toHaveBeenCalled();
    expect(materialModel.create).not.toHaveBeenCalled();
  });

  it("menolak pembuatan jika linkUrl tidak dikirim (validasi Zod)", async () => {
    await expect(createMaterial("sub-1", { title: "Bab 1" })).rejects.toThrow(ZodError);

    expect(requireSubclassManager).not.toHaveBeenCalled();
    expect(materialModel.create).not.toHaveBeenCalled();
  });

  it("menolak pembuatan jika linkUrl bukan URL http atau https yang valid (validasi Zod)", async () => {
    await expect(
      createMaterial("sub-1", {
        title: "Bab 1",
        linkUrl: "ftp://example.test/bab-1",
      }),
    ).rejects.toThrow(ZodError);

    expect(requireSubclassManager).not.toHaveBeenCalled();
    expect(materialModel.create).not.toHaveBeenCalled();
  });
});

describe("materi controller - removeMaterial", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("berhasil menghapus materi bila pemanggil adalah pengelola subkelas", async () => {
    vi.mocked(requireSubclassManager).mockResolvedValue(mockAksesPj);
    vi.mocked(materialModel.remove).mockResolvedValue(true);

    const hasil = await removeMaterial("sub-1", "mat-123");

    expect(requireSubclassManager).toHaveBeenCalledWith("sub-1");
    expect(materialModel.remove).toHaveBeenCalledWith("sub-1", "mat-123");
    expect(hasil).toBeNull();
  });

  it("menolak penghapusan dan tidak memanggil model bila pemanggil belum login", async () => {
    vi.mocked(requireSubclassManager).mockRejectedValue(
      new UnauthorizedError("Kamu harus login lebih dulu."),
    );

    await expect(removeMaterial("sub-1", "mat-123")).rejects.toThrow(UnauthorizedError);

    expect(materialModel.remove).not.toHaveBeenCalled();
  });

  it("menolak penghapusan dan tidak memanggil model bila pemanggil bukan admin kelas atau PJ subkelas", async () => {
    vi.mocked(requireSubclassManager).mockRejectedValue(
      new ForbiddenError("Hanya admin kelas atau PJ subkelas ini yang boleh melakukan ini."),
    );

    await expect(removeMaterial("sub-1", "mat-123")).rejects.toThrow(ForbiddenError);

    expect(materialModel.remove).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila subkelas tidak ditemukan", async () => {
    vi.mocked(requireSubclassManager).mockRejectedValue(
      new NotFoundError("Subkelas tidak ditemukan."),
    );

    await expect(removeMaterial("sub-palsu", "mat-123")).rejects.toThrow(NotFoundError);

    expect(materialModel.remove).not.toHaveBeenCalled();
  });

  it("melempar ConflictError bila kelas sudah diarsipkan", async () => {
    vi.mocked(requireSubclassManager).mockRejectedValue(
      new ConflictError("Kelas ini sudah diarsipkan, jadi isinya tidak bisa diubah."),
    );

    await expect(removeMaterial("sub-1", "mat-123")).rejects.toThrow(ConflictError);

    expect(materialModel.remove).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila materi tidak ditemukan di database", async () => {
    vi.mocked(requireSubclassManager).mockResolvedValue(mockAksesPj);
    vi.mocked(materialModel.remove).mockResolvedValue(false);

    await expect(removeMaterial("sub-1", "mat-palsu")).rejects.toThrow(NotFoundError);
  });
});

describe("materi controller - listMaterials", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("berhasil mengambil daftar materi subkelas dengan pagination bawaan bila pemanggil anggota kelas", async () => {
    const sekarang = new Date();
    vi.mocked(requireSubclassMember).mockResolvedValue(mockAksesPj as never);
    vi.mocked(materialModel.listBySubclass).mockResolvedValue({
      rows: [
        {
          id: "mat-1",
          subclassId: "sub-1",
          uploadedBy: "user-pj",
          title: "Bab 1 Normalisasi",
          fileUrl: null,
          linkUrl: "https://example.test/bab-1",
          fileName: null,
          fileSize: null,
          fileType: null,
          createdAt: sekarang,
          updatedAt: sekarang,
        },
      ],
      total: 1,
    });

    const hasil = await listMaterials("sub-1");

    expect(requireSubclassMember).toHaveBeenCalledWith("sub-1");
    expect(materialModel.listBySubclass).toHaveBeenCalledWith("sub-1", {
      page: 1,
      limit: 20,
    });
    expect(hasil).toEqual({
      data: [
        {
          id: "mat-1",
          subclassId: "sub-1",
          uploadedBy: "user-pj",
          title: "Bab 1 Normalisasi",
          fileUrl: null,
          linkUrl: "https://example.test/bab-1",
          fileName: null,
          fileSize: null,
          fileType: null,
          createdAt: sekarang.toISOString(),
          updatedAt: sekarang.toISOString(),
        },
      ],
      meta: { page: 1, limit: 20, total: 1 },
    });
  });

  it("menerima query page dan limit dalam bentuk string dari URL", async () => {
    vi.mocked(requireSubclassMember).mockResolvedValue(mockAksesPj as never);
    vi.mocked(materialModel.listBySubclass).mockResolvedValue({ rows: [], total: 0 });

    const hasil = await listMaterials("sub-1", { page: "2", limit: "10" });

    expect(materialModel.listBySubclass).toHaveBeenCalledWith("sub-1", {
      page: 2,
      limit: 10,
    });
    expect(hasil.meta).toEqual({ page: 2, limit: 10, total: 0 });
  });

  it("menolak bila pemanggil belum login (UnauthorizedError)", async () => {
    vi.mocked(requireSubclassMember).mockRejectedValue(
      new UnauthorizedError("Kamu harus login lebih dulu."),
    );

    await expect(listMaterials("sub-1")).rejects.toThrow(UnauthorizedError);
    expect(materialModel.listBySubclass).not.toHaveBeenCalled();
  });

  it("menolak bila pemanggil bukan anggota kelas (ForbiddenError)", async () => {
    vi.mocked(requireSubclassMember).mockRejectedValue(
      new ForbiddenError("Kamu belum menjadi anggota kelas ini."),
    );

    await expect(listMaterials("sub-1")).rejects.toThrow(ForbiddenError);
    expect(materialModel.listBySubclass).not.toHaveBeenCalled();
  });

  it("menolak bila query limit melebihi 100 (validasi Zod)", async () => {
    await expect(listMaterials("sub-1", { limit: "101" })).rejects.toThrow(ZodError);
    expect(requireSubclassMember).not.toHaveBeenCalled();
    expect(materialModel.listBySubclass).not.toHaveBeenCalled();
  });
});

describe("materi controller - getMaterial", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("berhasil mengambil detail materi bila pemanggil anggota kelas", async () => {
    const sekarang = new Date();
    vi.mocked(requireSubclassMember).mockResolvedValue(mockAksesPj as never);
    vi.mocked(materialModel.findById).mockResolvedValue({
      id: "mat-1",
      subclassId: "sub-1",
      uploadedBy: "user-pj",
      title: "Bab 1 Normalisasi",
      fileUrl: null,
      linkUrl: "https://example.test/bab-1",
      fileName: null,
      fileSize: null,
      fileType: null,
      createdAt: sekarang,
      updatedAt: sekarang,
    });

    const hasil = await getMaterial("sub-1", "mat-1");

    expect(requireSubclassMember).toHaveBeenCalledWith("sub-1");
    expect(materialModel.findById).toHaveBeenCalledWith("sub-1", "mat-1");
    expect(hasil).toEqual({
      id: "mat-1",
      subclassId: "sub-1",
      uploadedBy: "user-pj",
      title: "Bab 1 Normalisasi",
      fileUrl: null,
      linkUrl: "https://example.test/bab-1",
      fileName: null,
      fileSize: null,
      fileType: null,
      createdAt: sekarang.toISOString(),
      updatedAt: sekarang.toISOString(),
    });
  });

  it("menolak bila pemanggil belum login (UnauthorizedError)", async () => {
    vi.mocked(requireSubclassMember).mockRejectedValue(
      new UnauthorizedError("Kamu harus login lebih dulu."),
    );

    await expect(getMaterial("sub-1", "mat-1")).rejects.toThrow(UnauthorizedError);
    expect(materialModel.findById).not.toHaveBeenCalled();
  });

  it("menolak bila pemanggil bukan anggota kelas (ForbiddenError)", async () => {
    vi.mocked(requireSubclassMember).mockRejectedValue(
      new ForbiddenError("Kamu belum menjadi anggota kelas ini."),
    );

    await expect(getMaterial("sub-1", "mat-1")).rejects.toThrow(ForbiddenError);
    expect(materialModel.findById).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila materi tidak ditemukan di database", async () => {
    vi.mocked(requireSubclassMember).mockResolvedValue(mockAksesPj as never);
    vi.mocked(materialModel.findById).mockResolvedValue(null as never);

    await expect(getMaterial("sub-1", "mat-palsu")).rejects.toThrow(NotFoundError);
  });
});

describe("materi controller - listMaterialsByClass", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("berhasil mengambil seluruh daftar materi kelas bila pemanggil anggota kelas", async () => {
    const sekarang = new Date();
    vi.mocked(requireClassMember).mockResolvedValue(mockAksesPj as never);
    vi.mocked(materialModel.listByClass).mockResolvedValue({
      rows: [
        {
          id: "mat-1",
          subclassId: "sub-1",
          uploadedBy: "user-pj",
          title: "Bab 1 Normalisasi",
          fileUrl: null,
          linkUrl: "https://example.test/bab-1",
          fileName: null,
          fileSize: null,
          fileType: null,
          createdAt: sekarang,
          updatedAt: sekarang,
        },
      ],
      total: 1,
    });

    const hasil = await listMaterialsByClass("kelas-abc", { page: "1", limit: "20" });

    expect(requireClassMember).toHaveBeenCalledWith("kelas-abc");
    expect(materialModel.listByClass).toHaveBeenCalledWith("kelas-abc", {
      page: 1,
      limit: 20,
    });
    expect(hasil.meta).toEqual({ page: 1, limit: 20, total: 1 });
    expect(hasil.data).toHaveLength(1);
  });

  it("menolak bila pemanggil belum login (UnauthorizedError)", async () => {
    vi.mocked(requireClassMember).mockRejectedValue(
      new UnauthorizedError("Kamu harus login lebih dulu."),
    );

    await expect(listMaterialsByClass("kelas-abc")).rejects.toThrow(UnauthorizedError);
    expect(materialModel.listByClass).not.toHaveBeenCalled();
  });

  it("menolak bila pemanggil bukan anggota kelas (ForbiddenError)", async () => {
    vi.mocked(requireClassMember).mockRejectedValue(
      new ForbiddenError("Kamu belum menjadi anggota kelas ini."),
    );

    await expect(listMaterialsByClass("kelas-abc")).rejects.toThrow(ForbiddenError);
    expect(materialModel.listByClass).not.toHaveBeenCalled();
  });

  it("menolak bila query page tidak valid (validasi Zod)", async () => {
    await expect(listMaterialsByClass("kelas-abc", { page: "0" })).rejects.toThrow(ZodError);
    expect(requireClassMember).not.toHaveBeenCalled();
    expect(materialModel.listByClass).not.toHaveBeenCalled();
  });
});

describe("materi controller - createPhotoMaterial", () => {
  const waktu = new Date("2026-12-06T03:00:00Z");

  /** Pembaca formulir tiruan, seperti yang diberikan route ke controller. */
  function formulir(isi: { title?: string; file?: File | string }) {
    const form = new FormData();
    if (isi.title !== undefined) form.append("title", isi.title);
    if (isi.file !== undefined) form.append("file", isi.file);
    return vi.fn(async () => form);
  }

  function foto(ukuran = 10, jenis = "image/png", nama = "papan-tulis.png") {
    return new File([new Uint8Array(ukuran)], nama, { type: jenis });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireSubclassManager).mockResolvedValue(mockAksesPj);
    vi.mocked(materialModel.create).mockImplementation(async (masukan) => ({
      id: "materi-foto",
      subclassId: masukan.subclassId,
      uploadedBy: masukan.uploadedBy ?? null,
      title: masukan.title,
      fileUrl: null,
      linkUrl: null,
      fileName: masukan.fileName ?? null,
      fileSize: masukan.fileSize ?? null,
      fileType: masukan.fileType ?? null,
      createdAt: waktu,
      updatedAt: waktu,
    }));
  });

  it("menyimpan foto ke tabel materi dan mengembalikan URL fotonya", async () => {
    const hasil = await createPhotoMaterial(
      "sub-1",
      formulir({ title: " Catatan papan ", file: foto(10) }),
    );

    expect(hasil).toEqual({
      id: "materi-foto",
      subclassId: "sub-1",
      uploadedBy: "user-pj",
      title: "Catatan papan",
      fileUrl: "https://klass.test/api/v1/subclasses/sub-1/materials/materi-foto/photo",
      fileType: "image/png",
      linkUrl: null,
      fileName: "papan-tulis.png",
      fileSize: 10,
      createdAt: waktu.toISOString(),
      updatedAt: waktu.toISOString(),
    });
    const simpan = vi.mocked(materialModel.create).mock.calls[0][0];
    expect(Buffer.isBuffer(simpan.fileData)).toBe(true);
    expect(simpan.fileData?.length).toBe(10);
    expect(simpan.fileUrl).toBeUndefined();
  });

  it("menerima foto tepat 5 MB", async () => {
    await expect(
      createPhotoMaterial("sub-1", formulir({ title: "Foto", file: foto(MAX_PHOTO_SIZE) })),
    ).resolves.toMatchObject({ fileSize: MAX_PHOTO_SIZE });
  });

  it.each<[string, () => Promise<FormData>]>([
    ["tanpa field file", formulir({ title: "Foto" })],
    ["field file berisi teks", formulir({ title: "Foto", file: "bukan foto" })],
    ["foto kosong", formulir({ title: "Foto", file: foto(0) })],
    ["foto lebih dari 5 MB", formulir({ title: "Foto", file: foto(MAX_PHOTO_SIZE + 1) })],
    ["video", formulir({ title: "Video", file: foto(10, "video/mp4", "kuliah.mp4") })],
    ["PDF", formulir({ title: "Modul", file: foto(10, "application/pdf", "modul.pdf") })],
    ["SVG", formulir({ title: "Logo", file: foto(10, "image/svg+xml", "logo.svg") })],
  ])("menolak %s tanpa menyimpan apa pun", async (_nama, form) => {
    await expect(createPhotoMaterial("sub-1", form)).rejects.toThrow(ValidationError);
    expect(materialModel.create).not.toHaveBeenCalled();
  });

  it("menolak bila judul tidak dikirim (validasi Zod)", async () => {
    await expect(createPhotoMaterial("sub-1", formulir({ file: foto() }))).rejects.toThrow(
      ZodError,
    );
    expect(materialModel.create).not.toHaveBeenCalled();
  });

  it("menolak bukan pengelola subkelas SEBELUM membaca body unggahan", async () => {
    vi.mocked(requireSubclassManager).mockRejectedValue(new ForbiddenError());
    const bacaForm = formulir({ title: "Foto", file: foto() });

    await expect(createPhotoMaterial("sub-1", bacaForm)).rejects.toThrow(ForbiddenError);
    expect(bacaForm).not.toHaveBeenCalled();
    expect(materialModel.create).not.toHaveBeenCalled();
  });
});

describe("materi controller - getMaterialPhoto", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("mengembalikan isi foto bila pemanggil anggota kelas", async () => {
    const isi = {
      fileData: Buffer.from("png"),
      fileType: "image/png",
      fileName: "papan.png",
      fileSize: 3,
    };
    vi.mocked(materialModel.findPhoto).mockResolvedValue(isi);

    await expect(getMaterialPhoto("sub-1", "materi-foto")).resolves.toBe(isi);
    expect(requireSubclassMember).toHaveBeenCalledWith("sub-1");
    expect(materialModel.findPhoto).toHaveBeenCalledWith("sub-1", "materi-foto");
  });

  it("menjawab 404 bila materi tidak ada atau bukan foto", async () => {
    vi.mocked(materialModel.findPhoto).mockResolvedValue(null);

    await expect(getMaterialPhoto("sub-1", "materi-tautan")).rejects.toThrow(NotFoundError);
  });

  it("menolak orang luar kelas sebelum membaca foto", async () => {
    vi.mocked(requireSubclassMember).mockRejectedValue(new ForbiddenError());

    await expect(getMaterialPhoto("sub-1", "materi-foto")).rejects.toThrow(ForbiddenError);
    expect(materialModel.findPhoto).not.toHaveBeenCalled();
  });
});
