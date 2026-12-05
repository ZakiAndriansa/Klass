import { beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";

import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "@/server/http/errors";
import { materialModel } from "@/server/models/material";
import {
  requireClassMember,
  requireSubclassManager,
  requireSubclassMember,
} from "@/server/permissions";

import {
  createMaterial,
  removeMaterial,
  getMaterial,
  listMaterials,
  listMaterialsByClass,
} from "@/server/controllers/material";

// Mocking model Fadlan
vi.mock("@/server/models/material", () => ({
  materialModel: {
    create: vi.fn(),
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
      fileUrl: null,
      linkUrl: "https://example.test/bab-1",
      fileName: null,
      fileSize: null,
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
      createdAt: sekarang.toISOString(),
      updatedAt: sekarang.toISOString(),
    });
  });

  it("berhasil membuat materi berupa file beserta nama dan ukurannya", async () => {
    const sekarang = new Date();
    vi.mocked(requireSubclassManager).mockResolvedValue(mockAksesPj);
    vi.mocked(materialModel.create).mockResolvedValue({
      id: "mat-124",
      subclassId: "sub-1",
      uploadedBy: "user-pj",
      title: "Slide Pertemuan 2",
      fileUrl: "https://example.test/bab-2",
      linkUrl: null,
      fileName: "slide-2.pdf",
      fileSize: 204800,
      createdAt: sekarang,
      updatedAt: sekarang,
    });

    const hasil = await createMaterial("sub-1", {
      title: "Slide Pertemuan 2",
      fileUrl: "https://example.test/bab-2",
      fileName: "slide-2.pdf",
      fileSize: 204800,
    });

    expect(materialModel.create).toHaveBeenCalledWith({
      subclassId: "sub-1",
      uploadedBy: "user-pj",
      title: "Slide Pertemuan 2",
      fileUrl: "https://example.test/bab-2",
      linkUrl: null,
      fileName: "slide-2.pdf",
      fileSize: 204800,
    });
    expect(hasil.fileUrl).toBe("https://example.test/bab-2");
    expect(hasil.fileName).toBe("slide-2.pdf");
    expect(hasil.fileSize).toBe(204800);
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
      fileUrl: null,
      linkUrl: "https://example.test/catatan",
      fileName: null,
      fileSize: null,
    });
  });

  it("mengubah fileUrl dan fileName kosong atau hanya spasi menjadi null", async () => {
    const sekarang = new Date();
    vi.mocked(requireSubclassManager).mockResolvedValue(mockAksesPj);
    vi.mocked(materialModel.create).mockResolvedValue({
      id: "mat-126",
      subclassId: "sub-1",
      uploadedBy: "user-pj",
      title: "Referensi Tambahan",
      fileUrl: null,
      linkUrl: "https://example.test/referensi",
      fileName: null,
      fileSize: null,
      createdAt: sekarang,
      updatedAt: sekarang,
    });

    await createMaterial("sub-1", {
      title: "Referensi Tambahan",
      fileUrl: "   ",
      linkUrl: "https://example.test/referensi",
      fileName: "",
    });

    expect(materialModel.create).toHaveBeenCalledWith({
      subclassId: "sub-1",
      uploadedBy: "user-pj",
      title: "Referensi Tambahan",
      fileUrl: null,
      linkUrl: "https://example.test/referensi",
      fileName: null,
      fileSize: null,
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

  it("menolak pembuatan jika fileUrl dan linkUrl sama-sama kosong (validasi Zod)", async () => {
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

  it("menolak pembuatan jika fileUrl melebihi 2048 karakter (validasi Zod)", async () => {
    const urlPanjang = "a".repeat(2049);

    await expect(
      createMaterial("sub-1", {
        title: "Bab 1",
        fileUrl: urlPanjang,
      }),
    ).rejects.toThrow(ZodError);

    expect(requireSubclassManager).not.toHaveBeenCalled();
    expect(materialModel.create).not.toHaveBeenCalled();
  });

  it("menolak pembuatan jika fileName melebihi 255 karakter (validasi Zod)", async () => {
    const namaFilePanjang = "a".repeat(256);

    await expect(
      createMaterial("sub-1", {
        title: "Bab 1",
        fileUrl: "/uploads/bab-1.pdf",
        fileName: namaFilePanjang,
      }),
    ).rejects.toThrow(ZodError);

    expect(requireSubclassManager).not.toHaveBeenCalled();
    expect(materialModel.create).not.toHaveBeenCalled();
  });

  it("menolak pembuatan jika fileSize bernilai negatif (validasi Zod)", async () => {
    await expect(
      createMaterial("sub-1", {
        title: "Bab 1",
        fileUrl: "/uploads/bab-1.pdf",
        fileSize: -10,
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

  it("menolak pembuatan jika fileUrl bukan URL http atau https yang valid (validasi Zod)", async () => {
    await expect(
      createMaterial("sub-1", {
        title: "Bab 1",
        fileUrl: "bukan-url",
      }),
    ).rejects.toThrow(ZodError);

    await expect(
      createMaterial("sub-1", {
        title: "Bab 1",
        fileUrl: "ftp://example.test/bab-1.pdf",
      }),
    ).rejects.toThrow(ZodError);

    expect(requireSubclassManager).not.toHaveBeenCalled();
    expect(materialModel.create).not.toHaveBeenCalled();
  });
});
