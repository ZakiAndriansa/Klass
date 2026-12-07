import { beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";

import { requireAuth } from "@/server/auth";
import { ConflictError, ForbiddenError, NotFoundError, UnauthorizedError } from "@/server/http";
import { classModel } from "@/server/models/class";
import { requireClassAdmin, requireClassMember, requireSuperadmin } from "@/server/permissions";

import {
  approveClassRequest,
  archiveClass,
  cancelClassRequest,
  createClass,
  deleteClass,
  getClass,
  listClassRequests,
  listListedClasses,
  listMyClassRequests,
  listMyClasses,
  rejectClassRequest,
  resetClassTheme,
  updateClass,
  updateClassTheme,
} from "./class";

vi.mock("@/server/auth", () => ({ requireAuth: vi.fn() }));
vi.mock("@/server/permissions", () => ({
  requireClassAdmin: vi.fn(),
  requireClassMember: vi.fn(),
  requireSuperadmin: vi.fn(),
}));
vi.mock("@/server/models/class", () => ({
  classModel: {
    create: vi.fn(),
    listByUser: vi.fn(),
    listPublic: vi.fn(),
    listRequests: vi.fn(),
    approveRequest: vi.fn(),
    rejectRequest: vi.fn(),
    updateSettings: vi.fn(),
    archive: vi.fn(),
    deletePermanently: vi.fn(),
    cancelRequest: vi.fn(),
  },
}));

const waktu = new Date("2026-11-22T03:00:00Z");

const pengguna = {
  id: "user-1",
  name: "Ahmad",
  email: "ahmad@example.com",
  image: null as string | null,
  isSuperadmin: false,
};

const superadmin = { ...pengguna, id: "user-admin", isSuperadmin: true };

function barisKelas(ubah: Record<string, unknown> = {}) {
  return {
    id: "class-1",
    name: "Informatika A",
    createdBy: "user-1",
    status: "pending" as const,
    isListed: true,
    inviteCode: null,
    memberLimit: null,
    style: null,
    rejectionReason: null as string | null,
    createdAt: waktu,
    updatedAt: waktu,
    ...ubah,
  };
}

function kueri(isi = "") {
  return new URLSearchParams(isi);
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(requireAuth).mockResolvedValue(pengguna as never);
  vi.mocked(requireSuperadmin).mockResolvedValue(superadmin as never);
});

describe("createClass", () => {
  it("menyimpan atas nama pengguna yang login, bukan atas nama body", async () => {
    vi.mocked(classModel.create).mockResolvedValue(barisKelas() as never);

    const hasil = await createClass({ name: "  Informatika A  ", createdBy: "penyusup" });

    expect(classModel.create).toHaveBeenCalledWith({
      name: "Informatika A",
      createdBy: "user-1",
      isListed: undefined,
      inviteCode: undefined,
      memberLimit: undefined,
    });
    expect(hasil).toMatchObject({
      id: "class-1",
      status: "pending",
      createdAt: waktu.toISOString(),
    });
  });

  it("meneruskan isListed dan memberLimit, tetapi mengabaikan inviteCode dari body", async () => {
    vi.mocked(classModel.create).mockResolvedValue(
      barisKelas({ isListed: false, inviteCode: "K7QM-4XPT", memberLimit: 30 }) as never,
    );

    const hasil = await createClass({
      name: "Informatika A",
      isListed: false,
      inviteCode: "abcd",
      memberLimit: 30,
    });

    expect(classModel.create).toHaveBeenCalledWith({
      name: "Informatika A",
      createdBy: "user-1",
      isListed: false,
      memberLimit: 30,
    });
    expect(hasil.inviteCode).toBe("K7QM-4XPT");
  });

  it("menolak memberLimit lebih dari 10.000", async () => {
    await expect(
      createClass({ name: "Informatika A", memberLimit: 10_001 }),
    ).rejects.toBeInstanceOf(ZodError);
    expect(classModel.create).not.toHaveBeenCalled();
  });

  it("menolak nama terlalu pendek sebelum memanggil model", async () => {
    await expect(createClass({ name: "ab" })).rejects.toBeInstanceOf(ZodError);
    expect(classModel.create).not.toHaveBeenCalled();
  });

  it("menolak pengguna yang belum login", async () => {
    vi.mocked(requireAuth).mockRejectedValue(new UnauthorizedError());

    await expect(createClass({ name: "Informatika A" })).rejects.toBeInstanceOf(UnauthorizedError);
    expect(classModel.create).not.toHaveBeenCalled();
  });
});

describe("listListedClasses", () => {
  it("mengembalikan kelas terdaftar tanpa kode undangan", async () => {
    vi.mocked(classModel.listPublic).mockResolvedValue({
      rows: [{ id: "class-1", name: "Informatika A", style: null }],
      total: 1,
    } as never);

    const hasil = await listListedClasses(kueri("q=%20informatika%20&limit=10"));

    expect(classModel.listPublic).toHaveBeenCalledWith({ page: 1, limit: 10 }, "informatika");
    expect(hasil.items).toEqual([{ id: "class-1", name: "Informatika A", style: null }]);
    expect(hasil.meta).toEqual({ page: 1, limit: 10, total: 1 });
  });

  it("menolak kata pencarian lebih dari 50 karakter", async () => {
    await expect(listListedClasses(kueri("q=" + "a".repeat(51)))).rejects.toBeInstanceOf(ZodError);
    expect(classModel.listPublic).not.toHaveBeenCalled();
  });

  it("menolak pengguna yang belum login", async () => {
    vi.mocked(requireAuth).mockRejectedValue(new UnauthorizedError());

    await expect(listListedClasses(kueri())).rejects.toBeInstanceOf(UnauthorizedError);
    expect(classModel.listPublic).not.toHaveBeenCalled();
  });
});

describe("listMyClasses", () => {
  it("memakai halaman baku dan mengembalikan kelas beserta perannya", async () => {
    vi.mocked(classModel.listByUser).mockResolvedValue({
      rows: [{ classData: barisKelas({ status: "active" }), role: "admin" }],
      total: 1,
    } as never);

    const hasil = await listMyClasses(kueri());

    expect(classModel.listByUser).toHaveBeenCalledWith("user-1", { page: 1, limit: 20 });
    expect(hasil.meta).toEqual({ page: 1, limit: 20, total: 1 });
    expect(hasil.items[0]).toMatchObject({ id: "class-1", status: "active", role: "admin" });
  });

  it("membaca page dan limit dari query", async () => {
    vi.mocked(classModel.listByUser).mockResolvedValue({ rows: [], total: 0 } as never);

    await listMyClasses(kueri("page=3&limit=50"));

    expect(classModel.listByUser).toHaveBeenCalledWith("user-1", { page: 3, limit: 50 });
  });

  it("menolak limit di atas 100 sebelum memanggil model", async () => {
    await expect(listMyClasses(kueri("limit=101"))).rejects.toBeInstanceOf(ZodError);
    expect(classModel.listByUser).not.toHaveBeenCalled();
  });
});

describe("getClass", () => {
  it("mengembalikan kelas dan peran dari lapisan izin", async () => {
    vi.mocked(requireClassMember).mockResolvedValue({
      classData: barisKelas({ status: "active" }),
      role: "member",
    } as never);

    await expect(getClass("class-1")).resolves.toMatchObject({
      id: "class-1",
      role: "member",
    });
    expect(requireClassMember).toHaveBeenCalledWith("class-1");
  });

  it("memberi role null kepada superadmin yang bukan anggota", async () => {
    vi.mocked(requireClassMember).mockResolvedValue({
      classData: barisKelas({ status: "active" }),
      role: null,
    } as never);

    await expect(getClass("class-1")).resolves.toMatchObject({
      id: "class-1",
      role: null,
    });
  });

  it("meneruskan penolakan izin apa adanya", async () => {
    vi.mocked(requireClassMember).mockRejectedValue(new ForbiddenError());

    await expect(getClass("class-1")).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("listClassRequests", () => {
  it("membaca antrean sebagai superadmin, lengkap dengan nama pengaju", async () => {
    vi.mocked(classModel.listRequests).mockResolvedValue({
      rows: [{ classData: barisKelas(), requesterName: "Ahmad" }],
      total: 1,
    } as never);

    const hasil = await listClassRequests(kueri());

    expect(requireSuperadmin).toHaveBeenCalled();
    // Tanpa query, antrian hanya berisi pengajuan yang belum diputuskan.
    expect(classModel.listRequests).toHaveBeenCalledWith(
      { page: 1, limit: 20 },
      { status: "pending" },
    );
    expect(hasil.items[0]).toMatchObject({ id: "class-1", requesterName: "Ahmad" });
  });

  it("meneruskan filter status dari query", async () => {
    vi.mocked(classModel.listRequests).mockResolvedValue({ rows: [], total: 0 } as never);

    await listClassRequests(kueri("status=rejected"));

    expect(classModel.listRequests).toHaveBeenCalledWith(
      { page: 1, limit: 20 },
      { status: "rejected" },
    );
  });

  it("menolak status yang tidak dikenal", async () => {
    await expect(listClassRequests(kueri("status=selesai"))).rejects.toBeInstanceOf(ZodError);
    expect(classModel.listRequests).not.toHaveBeenCalled();
  });
});

describe("listMyClassRequests", () => {
  it("menyaring pengajuan milik pengguna yang login, bukan semua pengajuan", async () => {
    vi.mocked(classModel.listRequests).mockResolvedValue({
      rows: [
        {
          classData: barisKelas({ status: "rejected", rejectionReason: "Nama kurang jelas." }),
          requesterName: "Ahmad",
        },
      ],
      total: 1,
    } as never);

    const hasil = await listMyClassRequests(kueri());

    // Tanpa query, status tidak disaring: pengaju perlu melihat semua
    // pengajuannya, termasuk yang sudah ditolak.
    expect(classModel.listRequests).toHaveBeenCalledWith(
      { page: 1, limit: 20 },
      { createdBy: "user-1", status: undefined },
    );
    expect(hasil.items[0]).toMatchObject({
      id: "class-1",
      status: "rejected",
      rejectionReason: "Nama kurang jelas.",
    });
    // Alamat ini untuk pengaju, jadi tidak boleh menuntut superadmin.
    expect(requireSuperadmin).not.toHaveBeenCalled();
  });

  it("hanya menampilkan kode undangan selama pengajuan masih menunggu", async () => {
    vi.mocked(classModel.listRequests).mockResolvedValue({
      rows: [
        {
          classData: barisKelas({ status: "pending", inviteCode: "K7QM-4XPT" }),
          requesterName: "A",
        },
        {
          classData: barisKelas({ status: "active", inviteCode: "97JW-U8T9" }),
          requesterName: "A",
        },
        {
          classData: barisKelas({ status: "archived", inviteCode: "M3XR-2B7C" }),
          requesterName: "A",
        },
      ],
      total: 3,
    } as never);

    const hasil = await listMyClassRequests(kueri());

    // Pengaju yang sudah keluar dari kelasnya tidak boleh terus melihat kode terbaru.
    expect(hasil.items.map((kelas) => kelas.inviteCode)).toEqual(["K7QM-4XPT", null, null]);
  });

  it("meneruskan filter status dari query", async () => {
    vi.mocked(classModel.listRequests).mockResolvedValue({ rows: [], total: 0 } as never);

    await listMyClassRequests(kueri("status=pending"));

    expect(classModel.listRequests).toHaveBeenCalledWith(
      { page: 1, limit: 20 },
      { createdBy: "user-1", status: "pending" },
    );
  });

  it("membaca page dan limit dari query", async () => {
    vi.mocked(classModel.listRequests).mockResolvedValue({ rows: [], total: 0 } as never);

    await listMyClassRequests(kueri("page=2&limit=5"));

    expect(classModel.listRequests).toHaveBeenCalledWith(
      { page: 2, limit: 5 },
      { createdBy: "user-1", status: undefined },
    );
  });

  it("menolak status yang tidak dikenal sebelum memanggil model", async () => {
    await expect(listMyClassRequests(kueri("status=selesai"))).rejects.toBeInstanceOf(ZodError);
    expect(classModel.listRequests).not.toHaveBeenCalled();
  });

  it("menolak pengguna yang belum login tanpa memanggil model", async () => {
    vi.mocked(requireAuth).mockRejectedValue(new UnauthorizedError());

    await expect(listMyClassRequests(kueri())).rejects.toBeInstanceOf(UnauthorizedError);
    expect(classModel.listRequests).not.toHaveBeenCalled();
  });
});

describe("approveClassRequest dan rejectClassRequest", () => {
  it("mengembalikan kelas yang sudah aktif setelah disetujui", async () => {
    vi.mocked(classModel.approveRequest).mockResolvedValue(
      barisKelas({ status: "active" }) as never,
    );

    await expect(approveClassRequest("class-1")).resolves.toMatchObject({ status: "active" });
    expect(classModel.approveRequest).toHaveBeenCalledWith("class-1");
  });

  it("melempar NotFoundError bila pengajuan tidak ada", async () => {
    vi.mocked(classModel.approveRequest).mockResolvedValue(null as never);

    await expect(approveClassRequest("class-1")).rejects.toThrow(
      "Pengajuan kelas tidak ditemukan.",
    );
  });

  it("mengembalikan kelas berstatus rejected setelah ditolak, beserta alasannya", async () => {
    vi.mocked(classModel.rejectRequest).mockResolvedValue(
      barisKelas({ status: "rejected", rejectionReason: "Nama kelas belum jelas." }) as never,
    );

    await expect(
      rejectClassRequest("class-1", { reason: "Nama kelas belum jelas." }),
    ).resolves.toMatchObject({
      status: "rejected",
      rejectionReason: "Nama kelas belum jelas.",
    });
    expect(classModel.rejectRequest).toHaveBeenCalledWith("class-1", "Nama kelas belum jelas.");
  });

  it("menolak penolakan tanpa alasan sebelum memanggil model", async () => {
    await expect(rejectClassRequest("class-1", {})).rejects.toBeInstanceOf(ZodError);
    expect(classModel.rejectRequest).not.toHaveBeenCalled();
  });

  it("menolak alasan yang hanya berisi spasi", async () => {
    await expect(rejectClassRequest("class-1", { reason: "   " })).rejects.toBeInstanceOf(ZodError);
    expect(classModel.rejectRequest).not.toHaveBeenCalled();
  });

  it("menolak yang bukan superadmin", async () => {
    vi.mocked(requireSuperadmin).mockRejectedValue(new ForbiddenError());

    await expect(
      rejectClassRequest("class-1", { reason: "Nama kelas belum jelas." }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(classModel.rejectRequest).not.toHaveBeenCalled();
  });
});

describe("updateClassTheme", () => {
  it("menyimpan style setelah izin admin lolos", async () => {
    const style = { color: "#f5c542", textColor: "#1c1917", bannerUrl: null };
    vi.mocked(requireClassAdmin).mockResolvedValue({ role: "admin" } as never);
    vi.mocked(classModel.updateSettings).mockResolvedValue(barisKelas({ style }) as never);

    await expect(updateClassTheme("class-1", style)).resolves.toMatchObject({ style });
    expect(requireClassAdmin).toHaveBeenCalledWith("class-1");
    expect(classModel.updateSettings).toHaveBeenCalledWith("class-1", { style });
  });

  it("menolak warna dengan kontras di bawah 4,5:1", async () => {
    await expect(
      updateClassTheme("class-1", { color: "#777777", textColor: "#888888" }),
    ).rejects.toBeInstanceOf(ZodError);
    expect(classModel.updateSettings).not.toHaveBeenCalled();
  });

  it("menolak warna yang bukan heksadesimal 6 digit", async () => {
    await expect(
      updateClassTheme("class-1", { color: "#fc0", textColor: "#1c1917" }),
    ).rejects.toBeInstanceOf(ZodError);
  });

  it("menolak yang bukan admin kelas", async () => {
    vi.mocked(requireClassAdmin).mockRejectedValue(new ForbiddenError());

    await expect(
      updateClassTheme("class-1", { color: "#f5c542", textColor: "#1c1917" }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(classModel.updateSettings).not.toHaveBeenCalled();
  });
});

describe("updateClass", () => {
  it("meneruskan hanya field yang dikirim ke model", async () => {
    vi.mocked(requireClassAdmin).mockResolvedValue({ role: "admin" } as never);
    vi.mocked(classModel.updateSettings).mockResolvedValue(
      barisKelas({ name: "Informatika B" }) as never,
    );

    await updateClass("class-1", { name: "Informatika B" });

    expect(requireClassAdmin).toHaveBeenCalledWith("class-1");
    expect(classModel.updateSettings).toHaveBeenCalledWith("class-1", { name: "Informatika B" });
  });

  it("meneruskan memberLimit dan isListed bila dikirim", async () => {
    vi.mocked(requireClassAdmin).mockResolvedValue({ role: "admin" } as never);
    vi.mocked(classModel.updateSettings).mockResolvedValue(
      barisKelas({ memberLimit: 30, isListed: false, inviteCode: "KLS-2026" }) as never,
    );

    await updateClass("class-1", { isListed: false, memberLimit: 30 });

    expect(classModel.updateSettings).toHaveBeenCalledWith("class-1", {
      isListed: false,
      memberLimit: 30,
    });
  });

  it("meneruskan permintaan kode undangan baru", async () => {
    vi.mocked(requireClassAdmin).mockResolvedValue({ role: "admin" } as never);
    vi.mocked(classModel.updateSettings).mockResolvedValue(barisKelas() as never);

    await updateClass("class-1", { regenerateInviteCode: true });

    expect(classModel.updateSettings).toHaveBeenCalledWith("class-1", {
      regenerateInviteCode: true,
    });
  });

  it("menolak body yang hanya berisi inviteCode karena kodenya dibuat server", async () => {
    await expect(updateClass("class-1", { inviteCode: "abcd" })).rejects.toBeInstanceOf(ZodError);
    expect(classModel.updateSettings).not.toHaveBeenCalled();
  });

  it("menolak regenerateInviteCode bernilai false", async () => {
    await expect(updateClass("class-1", { regenerateInviteCode: false })).rejects.toBeInstanceOf(
      ZodError,
    );
  });

  it("menolak body kosong sebelum memanggil model", async () => {
    await expect(updateClass("class-1", {})).rejects.toBeInstanceOf(ZodError);
    expect(classModel.updateSettings).not.toHaveBeenCalled();
  });

  it("menolak nama terlalu pendek sebelum memanggil model", async () => {
    await expect(updateClass("class-1", { name: "ab" })).rejects.toBeInstanceOf(ZodError);
    expect(classModel.updateSettings).not.toHaveBeenCalled();
  });

  it("menolak inviteCode yang terlalu pendek", async () => {
    await expect(updateClass("class-1", { inviteCode: "abc" })).rejects.toBeInstanceOf(ZodError);
    expect(classModel.updateSettings).not.toHaveBeenCalled();
  });

  it("menolak memberLimit nol", async () => {
    await expect(updateClass("class-1", { memberLimit: 0 })).rejects.toBeInstanceOf(ZodError);
  });

  it("melempar NotFoundError bila model mengembalikan null", async () => {
    vi.mocked(requireClassAdmin).mockResolvedValue({ role: "admin" } as never);
    vi.mocked(classModel.updateSettings).mockResolvedValue(null as never);

    await expect(updateClass("class-1", { name: "Informatika B" })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it("meneruskan penolakan izin tanpa memanggil model", async () => {
    vi.mocked(requireClassAdmin).mockRejectedValue(new ForbiddenError());

    await expect(updateClass("class-1", { name: "Informatika B" })).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    expect(classModel.updateSettings).not.toHaveBeenCalled();
  });
});

describe("archiveClass", () => {
  it("memeriksa izin admin lalu mengarsipkan kelas", async () => {
    vi.mocked(requireClassAdmin).mockResolvedValue({ role: "admin" } as never);
    vi.mocked(classModel.archive).mockResolvedValue(barisKelas({ status: "archived" }) as never);

    await expect(archiveClass("class-1")).resolves.toMatchObject({ status: "archived" });
    expect(requireClassAdmin).toHaveBeenCalledWith("class-1");
    expect(classModel.archive).toHaveBeenCalledWith("class-1");
  });

  it("menolak yang bukan admin kelas tanpa memanggil model", async () => {
    vi.mocked(requireClassAdmin).mockRejectedValue(new ForbiddenError());

    await expect(archiveClass("class-1")).rejects.toBeInstanceOf(ForbiddenError);
    expect(classModel.archive).not.toHaveBeenCalled();
  });

  it("meneruskan ConflictError dari kelas yang sudah diarsipkan", async () => {
    vi.mocked(requireClassAdmin).mockRejectedValue(new ConflictError("Kelas sudah diarsipkan."));

    await expect(archiveClass("class-1")).rejects.toBeInstanceOf(ConflictError);
  });
});

describe("deleteClass", () => {
  it("hanya superadmin yang boleh menghapus kelas", async () => {
    vi.mocked(requireSuperadmin).mockResolvedValue(superadmin as never);
    vi.mocked(classModel.deletePermanently).mockResolvedValue(true);

    await expect(deleteClass("class-1")).resolves.toBeNull();
    expect(classModel.deletePermanently).toHaveBeenCalledWith("class-1");
  });

  it("menolak yang bukan superadmin, termasuk admin kelas", async () => {
    vi.mocked(requireSuperadmin).mockRejectedValue(new ForbiddenError());

    await expect(deleteClass("class-1")).rejects.toBeInstanceOf(ForbiddenError);
    expect(classModel.deletePermanently).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila kelas tidak ada", async () => {
    vi.mocked(requireSuperadmin).mockResolvedValue(superadmin as never);
    vi.mocked(classModel.deletePermanently).mockResolvedValue(false);

    await expect(deleteClass("class-1")).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("resetClassTheme", () => {
  it("superadmin mengosongkan style kelas", async () => {
    vi.mocked(requireSuperadmin).mockResolvedValue(superadmin as never);
    vi.mocked(classModel.updateSettings).mockResolvedValue(barisKelas() as never);

    await expect(resetClassTheme("class-1")).resolves.toMatchObject({ style: null });
    expect(classModel.updateSettings).toHaveBeenCalledWith(
      "class-1",
      { style: null },
      { allowArchived: true },
    );
  });

  it("menolak yang bukan superadmin", async () => {
    vi.mocked(requireSuperadmin).mockRejectedValue(new ForbiddenError());

    await expect(resetClassTheme("class-1")).rejects.toBeInstanceOf(ForbiddenError);
    expect(classModel.updateSettings).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila kelas tidak ada", async () => {
    vi.mocked(requireSuperadmin).mockResolvedValue(superadmin as never);
    vi.mocked(classModel.updateSettings).mockResolvedValue(null);

    await expect(resetClassTheme("class-1")).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("cancelClassRequest", () => {
  it("memakai ID pengguna dari sesi", async () => {
    vi.mocked(requireAuth).mockResolvedValue(pengguna as never);
    vi.mocked(classModel.cancelRequest).mockResolvedValue(true);

    await expect(cancelClassRequest("class-1")).resolves.toBeNull();
    expect(classModel.cancelRequest).toHaveBeenCalledWith("class-1", "user-1");
  });

  it("melempar NotFoundError untuk pengajuan orang lain atau yang tidak ada", async () => {
    vi.mocked(requireAuth).mockResolvedValue(pengguna as never);
    vi.mocked(classModel.cancelRequest).mockResolvedValue(false);

    await expect(cancelClassRequest("class-1")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("menolak pengguna yang belum login", async () => {
    vi.mocked(requireAuth).mockRejectedValue(new UnauthorizedError());

    await expect(cancelClassRequest("class-1")).rejects.toBeInstanceOf(UnauthorizedError);
    expect(classModel.cancelRequest).not.toHaveBeenCalled();
  });
});
