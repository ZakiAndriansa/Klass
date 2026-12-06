import { beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";

import { requireAuth } from "@/server/auth";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from "@/server/http/errors";
import { subclassModel } from "@/server/models/subclass";
import { requireClassAdmin, requireClassMember, requireSubclassMember } from "@/server/permissions";

import {
  createSubclass,
  updateSubclass,
  deleteSubclass,
  listSubclasses,
  listPj,
  assignPj,
  unassignPj,
} from "@/server/controllers/subclass";

// Mocking model Fadlan
vi.mock("@/server/models/subclass", () => ({
  subclassModel: {
    create: vi.fn(),
    update: vi.fn(),
    findById: vi.fn(),
    remove: vi.fn(),
    listByClass: vi.fn(),
    listPj: vi.fn(),
    assignPj: vi.fn(),
    unassignPj: vi.fn(),
  },
}));
// Mocking auth Zaki
vi.mock("@/server/auth", () => ({
  requireAuth: vi.fn(),
}));
// Mocking lapisan izin Zaki
vi.mock("@/server/permissions", () => ({
  requireClassAdmin: vi.fn(),
  requireClassMember: vi.fn(),
  requireSubclassMember: vi.fn(),
}));

type AksesAdmin = Awaited<ReturnType<typeof requireClassAdmin>>;

const mockAksesAdmin = {
  user: {
    id: "user-admin",
    name: "Admin",
    email: "admin@test.com",
    image: null,
    isSuperadmin: false,
  },
  role: "admin" as const,
  pjSubclassIds: [],
} as unknown as AksesAdmin;

describe("subkelas controller - createSubclass", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // 1. Tes TANPA description (description otomatis null)
  it("berhasil membuat subkelas tanpa deskripsi bila pemanggil adalah admin kelas", async () => {
    const sekarang = new Date();
    vi.mocked(requireClassAdmin).mockResolvedValue(mockAksesAdmin);
    vi.mocked(subclassModel.create).mockResolvedValue({
      id: "sub-123",
      classId: "kelas-abc",
      name: "Algoritma & Pemrograman",
      description: null,
      createdAt: sekarang,
      updatedAt: sekarang,
    });

    const hasil = await createSubclass("kelas-abc", {
      name: "Algoritma & Pemrograman",
    });

    expect(requireClassAdmin).toHaveBeenCalledWith("kelas-abc");
    expect(subclassModel.create).toHaveBeenCalledWith(
      {
        classId: "kelas-abc",
        name: "Algoritma & Pemrograman",
        description: null,
      },
      [],
    );
    expect(hasil).toEqual({
      id: "sub-123",
      classId: "kelas-abc",
      name: "Algoritma & Pemrograman",
      description: null,
      createdAt: sekarang.toISOString(),
      updatedAt: sekarang.toISOString(),
    });
  });

  // 2. Tes DENGAN description
  it("berhasil membuat subkelas sekaligus menunjuk PJ awal", async () => {
    const sekarang = new Date();
    vi.mocked(requireClassAdmin).mockResolvedValue(mockAksesAdmin);
    vi.mocked(subclassModel.create).mockResolvedValue({
      id: "sub-123",
      classId: "kelas-abc",
      name: "Basis Data",
      description: "Kelas praktikum semester 3",
      createdAt: sekarang,
      updatedAt: sekarang,
    });

    const hasil = await createSubclass("kelas-abc", {
      name: "Basis Data",
      description: "Kelas praktikum semester 3",
      pjUserIds: ["user-2"],
    });

    expect(subclassModel.create).toHaveBeenCalledWith(
      {
        classId: "kelas-abc",
        name: "Basis Data",
        description: "Kelas praktikum semester 3",
      },
      ["user-2"],
    );
    expect(hasil.name).toBe("Basis Data");
    expect(hasil.description).toBe("Kelas praktikum semester 3");
  });

  // 3. Tes BARU: mengubah deskripsi kosong atau hanya spasi menjadi null
  it("mengubah deskripsi kosong atau hanya spasi menjadi null", async () => {
    const sekarang = new Date();
    vi.mocked(requireClassAdmin).mockResolvedValue(mockAksesAdmin);
    vi.mocked(subclassModel.create).mockResolvedValue({
      id: "sub-123",
      classId: "kelas-abc",
      name: "Jaringan Komputer",
      description: null,
      createdAt: sekarang,
      updatedAt: sekarang,
    });

    const hasil = await createSubclass("kelas-abc", {
      name: "Jaringan Komputer",
      description: "   ",
    });

    expect(subclassModel.create).toHaveBeenCalledWith(
      {
        classId: "kelas-abc",
        name: "Jaringan Komputer",
        description: null,
      },
      [],
    );
    expect(hasil.description).toBeNull();
  });

  it("menolak pembuatan dan tidak memanggil model bila pemanggil bukan admin kelas", async () => {
    vi.mocked(requireClassAdmin).mockRejectedValue(
      new ForbiddenError("Kamu tidak punya izin untuk aksi ini."),
    );

    await expect(createSubclass("kelas-abc", { name: "Basis Data" })).rejects.toThrow(
      ForbiddenError,
    );

    expect(subclassModel.create).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila kelas tidak ditemukan di database", async () => {
    vi.mocked(requireClassAdmin).mockResolvedValue(mockAksesAdmin);
    vi.mocked(subclassModel.create).mockResolvedValue(null);

    await expect(createSubclass("kelas-palsu", { name: "Basis Data" })).rejects.toThrow(
      NotFoundError,
    );
  });

  it("meneruskan ConflictError bila PJ awal bukan anggota kelas", async () => {
    vi.mocked(requireClassAdmin).mockResolvedValue(mockAksesAdmin);
    vi.mocked(subclassModel.create).mockRejectedValue(
      new ConflictError("PJ harus terdaftar sebagai anggota kelas yang sama."),
    );

    await expect(
      createSubclass("kelas-abc", {
        name: "Basis Data",
        description: "Kelas praktikum semester 3",
        pjUserIds: ["user-luar"],
      }),
    ).rejects.toThrow(ConflictError);
  });

  it("menolak pembuatan jika nama subkelas kosong (validasi Zod)", async () => {
    await expect(createSubclass("kelas-abc", { name: "" })).rejects.toThrow(ZodError);
    expect(subclassModel.create).not.toHaveBeenCalled();
  });

  // 4. Tes BARU: menolak jika deskripsi melebihi 125 karakter
  it("menolak pembuatan jika deskripsi melebihi 125 karakter (validasi Zod)", async () => {
    const deskripsiPanjang = "a".repeat(126);
    await expect(
      createSubclass("kelas-abc", {
        name: "Basis Data",
        description: deskripsiPanjang,
      }),
    ).rejects.toThrow(ZodError);
    expect(subclassModel.create).not.toHaveBeenCalled();
  });

  it("menerima dua PJ awal", async () => {
    const sekarang = new Date();
    vi.mocked(requireClassAdmin).mockResolvedValue(mockAksesAdmin);
    vi.mocked(subclassModel.create).mockResolvedValue({
      id: "sub-123",
      classId: "kelas-abc",
      name: "Basis Data",
      description: "Kelas praktikum semester 3",
      createdAt: sekarang,
      updatedAt: sekarang,
    });

    await createSubclass("kelas-abc", {
      name: "Basis Data",
      description: "Kelas praktikum semester 3",
      pjUserIds: ["user-2", "user-3"],
    });

    expect(subclassModel.create).toHaveBeenCalledWith(
      {
        classId: "kelas-abc",
        name: "Basis Data",
        description: "Kelas praktikum semester 3",
      },
      ["user-2", "user-3"],
    );
  });

  it("menolak pembuatan jika PJ awal lebih dari 2 orang (validasi Zod)", async () => {
    await expect(
      createSubclass("kelas-abc", {
        name: "Basis Data",
        description: "Kelas praktikum semester 3",
        pjUserIds: ["user-2", "user-3", "user-4"],
      }),
    ).rejects.toThrow(ZodError);
    expect(subclassModel.create).not.toHaveBeenCalled();
  });

  it("menolak pembuatan jika nama subkelas melebihi 150 karakter (validasi Zod)", async () => {
    const namaPanjang = "a".repeat(151);
    await expect(createSubclass("kelas-abc", { name: namaPanjang })).rejects.toThrow(ZodError);
    expect(subclassModel.create).not.toHaveBeenCalled();
  });
});

describe("subkelas controller - updateSubclass", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireAuth).mockResolvedValue(mockAksesAdmin.user as never);
  });

  it("menolak pengubahan dan tidak mencari subkelas bila pemanggil belum login", async () => {
    vi.mocked(requireAuth).mockRejectedValue(new UnauthorizedError("Belum login."));

    await expect(updateSubclass("sub-1", { name: "PPW" })).rejects.toThrow(UnauthorizedError);

    expect(subclassModel.findById).not.toHaveBeenCalled();
    expect(subclassModel.update).not.toHaveBeenCalled();
  });

  it("berhasil mengubah nama dan deskripsi subkelas bila pemanggil adalah admin kelas", async () => {
    const sekarang = new Date();
    vi.mocked(subclassModel.findById).mockResolvedValue({
      id: "sub-1",
      classId: "kelas-abc",
      name: "DPBO",
      description: "Ini kelas DPBO",
      createdAt: sekarang,
      updatedAt: sekarang,
    });
    vi.mocked(requireClassAdmin).mockResolvedValue(mockAksesAdmin);
    vi.mocked(subclassModel.update).mockResolvedValue({
      id: "sub-1",
      classId: "kelas-abc",
      name: "PPW",
      description: "Ini kelas PPW",
      createdAt: sekarang,
      updatedAt: sekarang,
    });

    const hasil = await updateSubclass("sub-1", { name: "PPW", description: "Ini kelas PPW" });

    expect(requireAuth).toHaveBeenCalled();
    expect(subclassModel.findById).toHaveBeenCalledWith("sub-1");
    expect(requireClassAdmin).toHaveBeenCalledWith("kelas-abc");
    expect(subclassModel.update).toHaveBeenCalledWith("kelas-abc", "sub-1", {
      name: "PPW",
      description: "Ini kelas PPW",
    });
    expect(hasil.name).toBe("PPW");
    expect(hasil.description).toBe("Ini kelas PPW");
  });

  it("berhasil mengubah hanya deskripsi tanpa mengirim nama", async () => {
    const sekarang = new Date();
    vi.mocked(subclassModel.findById).mockResolvedValue({
      id: "sub-1",
      classId: "kelas-abc",
      name: "DPBO",
      description: "Deskripsi Lama",
      createdAt: sekarang,
      updatedAt: sekarang,
    });
    vi.mocked(requireClassAdmin).mockResolvedValue(mockAksesAdmin);
    vi.mocked(subclassModel.update).mockResolvedValue({
      id: "sub-1",
      classId: "kelas-abc",
      name: "DPBO",
      description: "Deskripsi Baru",
      createdAt: sekarang,
      updatedAt: sekarang,
    });

    const hasil = await updateSubclass("sub-1", { description: "Deskripsi Baru" });

    expect(subclassModel.update).toHaveBeenCalledWith("kelas-abc", "sub-1", {
      description: "Deskripsi Baru",
    });
    expect(hasil.description).toBe("Deskripsi Baru");
  });

  it("berhasil mengubah hanya nama tanpa menyentuh deskripsi", async () => {
    const sekarang = new Date();
    vi.mocked(subclassModel.findById).mockResolvedValue({
      id: "sub-1",
      classId: "kelas-abc",
      name: "DPBO",
      description: "Deskripsi Lama",
      createdAt: sekarang,
      updatedAt: sekarang,
    });
    vi.mocked(requireClassAdmin).mockResolvedValue(mockAksesAdmin);
    vi.mocked(subclassModel.update).mockResolvedValue({
      id: "sub-1",
      classId: "kelas-abc",
      name: "DPBO Lanjut",
      description: "Deskripsi Lama",
      createdAt: sekarang,
      updatedAt: sekarang,
    });

    const hasil = await updateSubclass("sub-1", { name: "DPBO Lanjut" });

    expect(subclassModel.update).toHaveBeenCalledWith("kelas-abc", "sub-1", {
      name: "DPBO Lanjut",
    });
    expect(hasil.name).toBe("DPBO Lanjut");
  });

  it("mengosongkan deskripsi bila dikirim string kosong", async () => {
    const sekarang = new Date();
    vi.mocked(subclassModel.findById).mockResolvedValue({
      id: "sub-1",
      classId: "kelas-abc",
      name: "DPBO",
      description: "Deskripsi Lama",
      createdAt: sekarang,
      updatedAt: sekarang,
    });
    vi.mocked(requireClassAdmin).mockResolvedValue(mockAksesAdmin);
    vi.mocked(subclassModel.update).mockResolvedValue({
      id: "sub-1",
      classId: "kelas-abc",
      name: "DPBO",
      description: null,
      createdAt: sekarang,
      updatedAt: sekarang,
    });

    await updateSubclass("sub-1", { description: "" });

    expect(subclassModel.update).toHaveBeenCalledWith("kelas-abc", "sub-1", {
      description: null,
    });
  });

  it("menolak pengubahan dan tidak memanggil model bila pemanggil bukan admin kelas", async () => {
    const sekarang = new Date();
    vi.mocked(subclassModel.findById).mockResolvedValue({
      id: "sub-1",
      classId: "kelas-abc",
      name: "DPBO",
      description: "Ini kelas DPBO",
      createdAt: sekarang,
      updatedAt: sekarang,
    });
    vi.mocked(requireClassAdmin).mockRejectedValue(
      new ForbiddenError("Kamu tidak punya izin untuk aksi ini."),
    );

    await expect(updateSubclass("sub-1", { name: "Nama Baru" })).rejects.toThrow(ForbiddenError);

    expect(subclassModel.update).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila subkelas tidak ditemukan", async () => {
    vi.mocked(subclassModel.findById).mockResolvedValue(null as never);

    await expect(updateSubclass("sub-palsu", { name: "Nama Baru" })).rejects.toThrow(NotFoundError);

    expect(requireClassAdmin).not.toHaveBeenCalled();
    expect(subclassModel.update).not.toHaveBeenCalled();
  });

  it("menolak pengubahan jika body kosong (validasi Zod)", async () => {
    await expect(updateSubclass("sub-1", {})).rejects.toThrow(ZodError);

    expect(subclassModel.update).not.toHaveBeenCalled();
  });

  it("menolak pengubahan jika nama dikirim sebagai string kosong (validasi Zod)", async () => {
    await expect(updateSubclass("sub-1", { name: "" })).rejects.toThrow(ZodError);

    expect(subclassModel.update).not.toHaveBeenCalled();
  });

  it("menolak pengubahan jika nama melebihi 150 karakter (validasi Zod)", async () => {
    const namaPanjang = "a".repeat(151);
    await expect(updateSubclass("sub-1", { name: namaPanjang })).rejects.toThrow(ZodError);

    expect(subclassModel.update).not.toHaveBeenCalled();
  });

  it("menolak pengubahan jika deskripsi melebihi 125 karakter (validasi Zod)", async () => {
    const deskripsiPanjang = "a".repeat(126);
    await expect(updateSubclass("sub-1", { description: deskripsiPanjang })).rejects.toThrow(
      ZodError,
    );

    expect(subclassModel.update).not.toHaveBeenCalled();
  });
});

describe("subkelas controller - deleteSubclass", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireAuth).mockResolvedValue(mockAksesAdmin.user as never);
  });

  it("berhasil menghapus subkelas bila pemanggil adalah admin kelas", async () => {
    const sekarang = new Date();
    vi.mocked(subclassModel.findById).mockResolvedValue({
      id: "sub-1",
      classId: "kelas-abc",
      name: "DPBO",
      description: "Ini kelas DPBO",
      createdAt: sekarang,
      updatedAt: sekarang,
    });
    vi.mocked(requireClassAdmin).mockResolvedValue(mockAksesAdmin);
    vi.mocked(subclassModel.remove).mockResolvedValue(true);

    const hasil = await deleteSubclass("sub-1");

    expect(requireAuth).toHaveBeenCalled();
    expect(subclassModel.findById).toHaveBeenCalledWith("sub-1");
    expect(requireClassAdmin).toHaveBeenCalledWith("kelas-abc");
    expect(subclassModel.remove).toHaveBeenCalledWith("kelas-abc", "sub-1");
    expect(hasil).toBeNull();
  });

  it("menolak penghapusan dan tidak mencari subkelas bila belum login", async () => {
    vi.mocked(requireAuth).mockRejectedValue(new UnauthorizedError("Belum login."));

    await expect(deleteSubclass("sub-1")).rejects.toThrow(UnauthorizedError);

    expect(subclassModel.findById).not.toHaveBeenCalled();
    expect(subclassModel.remove).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila subkelas tidak ditemukan", async () => {
    vi.mocked(subclassModel.findById).mockResolvedValue(null as never);

    await expect(deleteSubclass("sub-palsu")).rejects.toThrow(NotFoundError);

    expect(requireClassAdmin).not.toHaveBeenCalled();
    expect(subclassModel.remove).not.toHaveBeenCalled();
  });

  it("menolak penghapusan dan tidak memanggil model bila pemanggil bukan admin kelas", async () => {
    const sekarang = new Date();
    vi.mocked(subclassModel.findById).mockResolvedValue({
      id: "sub-1",
      classId: "kelas-abc",
      name: "DPBO",
      description: "Ini kelas DPBO",
      createdAt: sekarang,
      updatedAt: sekarang,
    });
    vi.mocked(requireClassAdmin).mockRejectedValue(
      new ForbiddenError("Kamu tidak punya izin untuk aksi ini."),
    );

    await expect(deleteSubclass("sub-1")).rejects.toThrow(ForbiddenError);

    expect(subclassModel.remove).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila gagal menghapus dari database (model mengembalikan false)", async () => {
    const sekarang = new Date();
    vi.mocked(subclassModel.findById).mockResolvedValue({
      id: "sub-1",
      classId: "kelas-abc",
      name: "DPBO",
      description: "Ini kelas DPBO",
      createdAt: sekarang,
      updatedAt: sekarang,
    });
    vi.mocked(requireClassAdmin).mockResolvedValue(mockAksesAdmin);
    vi.mocked(subclassModel.remove).mockResolvedValue(false);

    await expect(deleteSubclass("sub-1")).rejects.toThrow(NotFoundError);
  });
});

describe("subkelas controller - assignPj", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireAuth).mockResolvedValue(mockAksesAdmin.user as never);
  });

  it("berhasil menunjuk anggota kelas sebagai PJ bila pemanggil adalah admin kelas", async () => {
    const sekarang = new Date();
    vi.mocked(subclassModel.findById).mockResolvedValue({
      id: "sub-1",
      classId: "kelas-abc",
      name: "DPBO",
      description: "Ini kelas DPBO",
      createdAt: sekarang,
      updatedAt: sekarang,
    });
    vi.mocked(requireClassAdmin).mockResolvedValue(mockAksesAdmin);
    vi.mocked(subclassModel.assignPj).mockResolvedValue({
      subclassId: "sub-1",
      userId: "user-anggota",
      createdAt: sekarang,
    });

    const hasil = await assignPj("sub-1", { userId: "user-anggota" });

    expect(requireAuth).toHaveBeenCalled();
    expect(subclassModel.findById).toHaveBeenCalledWith("sub-1");
    expect(requireClassAdmin).toHaveBeenCalledWith("kelas-abc");
    expect(subclassModel.assignPj).toHaveBeenCalledWith("kelas-abc", "sub-1", "user-anggota");
    expect(hasil).toEqual({
      subclassId: "sub-1",
      userId: "user-anggota",
      createdAt: sekarang.toISOString(),
    });
  });

  it("menolak penunjukan dan tidak mencari subkelas bila belum login", async () => {
    vi.mocked(requireAuth).mockRejectedValue(new UnauthorizedError("Belum login."));

    await expect(assignPj("sub-1", { userId: "user-anggota" })).rejects.toThrow(UnauthorizedError);

    expect(subclassModel.findById).not.toHaveBeenCalled();
    expect(subclassModel.assignPj).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila subkelas tidak ditemukan", async () => {
    vi.mocked(subclassModel.findById).mockResolvedValue(null as never);

    await expect(assignPj("sub-palsu", { userId: "user-anggota" })).rejects.toThrow(NotFoundError);

    expect(requireClassAdmin).not.toHaveBeenCalled();
    expect(subclassModel.assignPj).not.toHaveBeenCalled();
  });

  it("menolak penunjukan bila pemanggil bukan admin kelas", async () => {
    const sekarang = new Date();
    vi.mocked(subclassModel.findById).mockResolvedValue({
      id: "sub-1",
      classId: "kelas-abc",
      name: "DPBO",
      description: "Ini kelas DPBO",
      createdAt: sekarang,
      updatedAt: sekarang,
    });
    vi.mocked(requireClassAdmin).mockRejectedValue(
      new ForbiddenError("Kamu tidak punya izin untuk aksi ini."),
    );

    await expect(assignPj("sub-1", { userId: "user-anggota" })).rejects.toThrow(ForbiddenError);

    expect(subclassModel.assignPj).not.toHaveBeenCalled();
  });

  it("meneruskan ConflictError bila pengguna bukan anggota kelas", async () => {
    const sekarang = new Date();
    vi.mocked(subclassModel.findById).mockResolvedValue({
      id: "sub-1",
      classId: "kelas-abc",
      name: "DPBO",
      description: "Ini kelas DPBO",
      createdAt: sekarang,
      updatedAt: sekarang,
    });
    vi.mocked(requireClassAdmin).mockResolvedValue(mockAksesAdmin);
    vi.mocked(subclassModel.assignPj).mockRejectedValue(
      new ConflictError("PJ harus terdaftar sebagai anggota kelas yang sama."),
    );

    await expect(assignPj("sub-1", { userId: "bukan-anggota" })).rejects.toThrow(ConflictError);
  });

  it("meneruskan ConflictError bila pengguna sudah menjadi PJ subkelas ini", async () => {
    const sekarang = new Date();
    vi.mocked(subclassModel.findById).mockResolvedValue({
      id: "sub-1",
      classId: "kelas-abc",
      name: "DPBO",
      description: "Ini kelas DPBO",
      createdAt: sekarang,
      updatedAt: sekarang,
    });
    vi.mocked(requireClassAdmin).mockResolvedValue(mockAksesAdmin);
    vi.mocked(subclassModel.assignPj).mockRejectedValue(
      new ConflictError("Pengguna sudah menjadi PJ subkelas ini."),
    );

    await expect(assignPj("sub-1", { userId: "sudah-pj" })).rejects.toThrow(ConflictError);
  });

  it("menolak penunjukan jika userId kosong (validasi Zod)", async () => {
    await expect(assignPj("sub-1", { userId: "" })).rejects.toThrow(ZodError);

    expect(subclassModel.assignPj).not.toHaveBeenCalled();
  });

  it("meneruskan ConflictError bila subkelas sudah memiliki 2 PJ", async () => {
    const sekarang = new Date();
    vi.mocked(subclassModel.findById).mockResolvedValue({
      id: "sub-1",
      classId: "kelas-abc",
      name: "DPBO",
      description: "Ini kelas DPBO",
      createdAt: sekarang,
      updatedAt: sekarang,
    });
    vi.mocked(requireClassAdmin).mockResolvedValue(mockAksesAdmin);
    vi.mocked(subclassModel.assignPj).mockRejectedValue(
      new ConflictError("Subkelas ini sudah punya 2 PJ."),
    );

    await expect(assignPj("sub-1", { userId: "pj-ketiga" })).rejects.toThrow(ConflictError);
  });
});

describe("subkelas controller - unassignPj", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireAuth).mockResolvedValue(mockAksesAdmin.user as never);
  });

  it("berhasil mencabut PJ subkelas bila pemanggil adalah admin kelas", async () => {
    const sekarang = new Date();
    vi.mocked(subclassModel.findById).mockResolvedValue({
      id: "sub-1",
      classId: "kelas-abc",
      name: "DPBO",
      description: "Ini kelas DPBO",
      createdAt: sekarang,
      updatedAt: sekarang,
    });
    vi.mocked(requireClassAdmin).mockResolvedValue(mockAksesAdmin);
    vi.mocked(subclassModel.unassignPj).mockResolvedValue(true);

    const hasil = await unassignPj("sub-1", "user-pj");

    expect(requireAuth).toHaveBeenCalled();
    expect(subclassModel.findById).toHaveBeenCalledWith("sub-1");
    expect(requireClassAdmin).toHaveBeenCalledWith("kelas-abc");
    expect(subclassModel.unassignPj).toHaveBeenCalledWith("kelas-abc", "sub-1", "user-pj");
    expect(hasil).toBeNull();
  });

  it("menolak pencabutan dan tidak mencari subkelas bila belum login", async () => {
    vi.mocked(requireAuth).mockRejectedValue(new UnauthorizedError("Belum login."));

    await expect(unassignPj("sub-1", "user-pj")).rejects.toThrow(UnauthorizedError);

    expect(subclassModel.findById).not.toHaveBeenCalled();
    expect(subclassModel.unassignPj).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila subkelas tidak ditemukan", async () => {
    vi.mocked(subclassModel.findById).mockResolvedValue(null as never);

    await expect(unassignPj("sub-palsu", "user-pj")).rejects.toThrow(NotFoundError);

    expect(requireClassAdmin).not.toHaveBeenCalled();
    expect(subclassModel.unassignPj).not.toHaveBeenCalled();
  });

  it("menolak pencabutan dan tidak memanggil model bila pemanggil bukan admin kelas", async () => {
    const sekarang = new Date();
    vi.mocked(subclassModel.findById).mockResolvedValue({
      id: "sub-1",
      classId: "kelas-abc",
      name: "DPBO",
      description: "Ini kelas DPBO",
      createdAt: sekarang,
      updatedAt: sekarang,
    });
    vi.mocked(requireClassAdmin).mockRejectedValue(
      new ForbiddenError("Kamu tidak punya izin untuk aksi ini."),
    );

    await expect(unassignPj("sub-1", "user-pj")).rejects.toThrow(ForbiddenError);

    expect(subclassModel.unassignPj).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila pengguna bukan PJ subkelas (model mengembalikan false)", async () => {
    const sekarang = new Date();
    vi.mocked(subclassModel.findById).mockResolvedValue({
      id: "sub-1",
      classId: "kelas-abc",
      name: "DPBO",
      description: "Ini kelas DPBO",
      createdAt: sekarang,
      updatedAt: sekarang,
    });
    vi.mocked(requireClassAdmin).mockResolvedValue(mockAksesAdmin);
    vi.mocked(subclassModel.unassignPj).mockResolvedValue(false);

    await expect(unassignPj("sub-1", "bukan-pj")).rejects.toThrow(NotFoundError);
  });
});

describe("subkelas controller - listSubclasses", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("berhasil mengambil daftar subkelas dengan pagination bawaan bila pemanggil anggota kelas", async () => {
    const sekarang = new Date();
    vi.mocked(requireClassMember).mockResolvedValue(mockAksesAdmin as never);
    vi.mocked(subclassModel.listByClass).mockResolvedValue({
      rows: [
        {
          id: "sub-1",
          classId: "kelas-abc",
          name: "Basis Data",
          description: "Materi SQL",
          createdAt: sekarang,
          updatedAt: sekarang,
        },
      ],
      total: 1,
    });

    const hasil = await listSubclasses("kelas-abc");

    expect(requireClassMember).toHaveBeenCalledWith("kelas-abc");
    expect(subclassModel.listByClass).toHaveBeenCalledWith("kelas-abc", {
      page: 1,
      limit: 20,
    });
    expect(hasil).toEqual({
      data: [
        {
          id: "sub-1",
          classId: "kelas-abc",
          name: "Basis Data",
          description: "Materi SQL",
          createdAt: sekarang.toISOString(),
          updatedAt: sekarang.toISOString(),
        },
      ],
      meta: { page: 1, limit: 20, total: 1 },
    });
  });

  it("menerima query page dan limit dalam bentuk string dari URL", async () => {
    vi.mocked(requireClassMember).mockResolvedValue(mockAksesAdmin as never);
    vi.mocked(subclassModel.listByClass).mockResolvedValue({ rows: [], total: 0 });

    const hasil = await listSubclasses("kelas-abc", { page: "2", limit: "10" });

    expect(subclassModel.listByClass).toHaveBeenCalledWith("kelas-abc", {
      page: 2,
      limit: 10,
    });
    expect(hasil.meta).toEqual({ page: 2, limit: 10, total: 0 });
  });

  it("menolak bila pemanggil bukan anggota kelas (ForbiddenError)", async () => {
    vi.mocked(requireClassMember).mockRejectedValue(
      new ForbiddenError("Kamu belum menjadi anggota kelas ini."),
    );

    await expect(listSubclasses("kelas-abc")).rejects.toThrow(ForbiddenError);
    expect(subclassModel.listByClass).not.toHaveBeenCalled();
  });

  it("menolak bila query limit melebihi 100 (validasi Zod)", async () => {
    await expect(listSubclasses("kelas-abc", { limit: "101" })).rejects.toThrow(ZodError);
    expect(subclassModel.listByClass).not.toHaveBeenCalled();
  });
});

describe("subkelas controller - listPj", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("berhasil mengambil daftar PJ subkelas bila pemanggil anggota kelas", async () => {
    const sekarang = new Date();
    vi.mocked(requireSubclassMember).mockResolvedValue(mockAksesAdmin as never);
    vi.mocked(subclassModel.listPj).mockResolvedValue({
      rows: [
        {
          pj: {
            subclassId: "sub-1",
            userId: "user-pj",
            createdAt: sekarang,
          },
          name: "PJ Contoh",
          image: null,
        },
      ],
      total: 1,
    });

    const hasil = await listPj("sub-1", { page: "1", limit: "20" });

    expect(requireSubclassMember).toHaveBeenCalledWith("sub-1");
    expect(subclassModel.listPj).toHaveBeenCalledWith("sub-1", { page: 1, limit: 20 });
    expect(hasil).toEqual({
      data: [
        {
          subclassId: "sub-1",
          userId: "user-pj",
          name: "PJ Contoh",
          image: null,
          createdAt: sekarang.toISOString(),
        },
      ],
      meta: { page: 1, limit: 20, total: 1 },
    });
  });

  it("menolak bila subkelas tidak ditemukan atau kelas privat bagi orang luar (NotFoundError)", async () => {
    vi.mocked(requireSubclassMember).mockRejectedValue(
      new NotFoundError("Subkelas tidak ditemukan."),
    );

    await expect(listPj("sub-palsu")).rejects.toThrow(NotFoundError);
    expect(subclassModel.listPj).not.toHaveBeenCalled();
  });

  it("menolak bila pemanggil belum login (UnauthorizedError)", async () => {
    vi.mocked(requireSubclassMember).mockRejectedValue(new UnauthorizedError("Belum login."));

    await expect(listPj("sub-1")).rejects.toThrow(UnauthorizedError);
    expect(subclassModel.listPj).not.toHaveBeenCalled();
  });

  it("menolak bila query page tidak valid (validasi Zod)", async () => {
    await expect(listPj("sub-1", { page: "0" })).rejects.toThrow(ZodError);
    expect(subclassModel.listPj).not.toHaveBeenCalled();
  });
});
