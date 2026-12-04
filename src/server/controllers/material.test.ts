import { beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";

import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "@/server/http/errors";
import { materialModel } from "@/server/models/material";
import { requireSubclassManager } from "@/server/permissions";

import { createMaterial, removeMaterial } from "@/server/controllers/material";

// Mocking model Fadlan
vi.mock("@/server/models/material", () => ({
  materialModel: {
    create: vi.fn(),
    remove: vi.fn(),
  },
}));

// Mocking lapisan izin Zaki
vi.mock("@/server/permissions", () => ({
  requireSubclassManager: vi.fn(),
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

  // 1. Tes berhasil membuat materi berupa tautan (linkUrl)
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

  // 2. Tes berhasil membuat materi berupa file (fileUrl + fileName + fileSize)
  it("berhasil membuat materi berupa file beserta nama dan ukurannya", async () => {
    const sekarang = new Date();
    vi.mocked(requireSubclassManager).mockResolvedValue(mockAksesPj);
    vi.mocked(materialModel.create).mockResolvedValue({
      id: "mat-124",
      subclassId: "sub-1",
      uploadedBy: "user-pj",
      title: "Slide Pertemuan 2",
      fileUrl: "/uploads/slide-2.pdf",
      linkUrl: null,
      fileName: "slide-2.pdf",
      fileSize: 204800,
      createdAt: sekarang,
      updatedAt: sekarang,
    });

    const hasil = await createMaterial("sub-1", {
      title: "Slide Pertemuan 2",
      fileUrl: "/uploads/slide-2.pdf",
      fileName: "slide-2.pdf",
      fileSize: 204800,
    });

    expect(materialModel.create).toHaveBeenCalledWith({
      subclassId: "sub-1",
      uploadedBy: "user-pj",
      title: "Slide Pertemuan 2",
      fileUrl: "/uploads/slide-2.pdf",
      linkUrl: null,
      fileName: "slide-2.pdf",
      fileSize: 204800,
    });
    expect(hasil.fileUrl).toBe("/uploads/slide-2.pdf");
    expect(hasil.fileName).toBe("slide-2.pdf");
    expect(hasil.fileSize).toBe(204800);
  });

  // 3. Tes memastikan uploadedBy diambil dari sesi, bukan dari body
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

  // 4. Tes mengubah field opsional yang kosong atau hanya spasi menjadi null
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

  // 5. Tes penolakan izin (belum login / 401)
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

  // 6. Tes penolakan izin (bukan admin kelas atau PJ subkelas / 403)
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

  // 7. Tes subkelas tidak ditemukan (404)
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

  // 8. Tes kelas sudah diarsipkan (409)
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

  // 9. Tes validasi Zod: judul kosong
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

  // 10. Tes validasi Zod: judul lebih dari 150 karakter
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

  // 11. Tes validasi Zod: fileUrl dan linkUrl sama-sama tidak diisi
  it("menolak pembuatan jika fileUrl dan linkUrl sama-sama kosong (validasi Zod)", async () => {
    await expect(createMaterial("sub-1", { title: "Bab 1" })).rejects.toThrow(ZodError);

    expect(requireSubclassManager).not.toHaveBeenCalled();
    expect(materialModel.create).not.toHaveBeenCalled();
  });

  // 12. Tes validasi Zod: linkUrl bukan URL http/https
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

  // 13. Tes validasi Zod: fileUrl atau linkUrl melebihi 2048 karakter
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

  // 14. Tes validasi Zod: fileName melebihi 255 karakter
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

  // 15. Tes validasi Zod: fileSize negatif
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
