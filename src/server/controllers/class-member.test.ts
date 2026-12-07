import { beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";

import { requireAuth } from "@/server/auth";
import { ConflictError, ForbiddenError, NotFoundError, UnauthorizedError } from "@/server/http";
import { classMemberModel } from "@/server/models/class-member";
import { classModel } from "@/server/models/class";
import { requireClassAdmin, requireClassMember } from "@/server/permissions";

import {
  banClassMember,
  joinClass,
  joinClassByCode,
  listClassBans,
  kickClassMember,
  leaveClass,
  listClassMembers,
  unbanClassMember,
} from "./class-member";

vi.mock("@/server/auth", () => ({ requireAuth: vi.fn() }));
vi.mock("@/server/permissions", () => ({
  requireClassAdmin: vi.fn(),
  requireClassMember: vi.fn(),
}));
vi.mock("@/server/models/class-member", () => ({
  classMemberModel: {
    join: vi.fn(),
    listMembers: vi.fn(),
    removeMember: vi.fn(),
    findBan: vi.fn(),
    listBans: vi.fn(),
    unban: vi.fn(),
  },
}));
vi.mock("@/server/models/class", () => ({ classModel: { findByInviteCode: vi.fn() } }));

const waktu = new Date("2026-11-22T03:00:00Z");

const pengguna = {
  id: "user-1",
  name: "Ahmad",
  email: "ahmad@example.com",
  image: null as string | null,
  isSuperadmin: false,
};

function barisAnggota(ubah: Record<string, unknown> = {}) {
  return {
    classId: "class-1",
    userId: "user-1",
    role: "member" as const,
    createdAt: waktu,
    ...ubah,
  };
}

function barisBlokir(ubah: Record<string, unknown> = {}) {
  return {
    classId: "class-1",
    userId: "user-2",
    reason: "Spam di materi" as string | null,
    createdAt: waktu,
    ...ubah,
  };
}

function kueri(isi = "") {
  return new URLSearchParams(isi);
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(requireAuth).mockResolvedValue(pengguna as never);
  vi.mocked(requireClassMember).mockResolvedValue({
    user: pengguna,
    classData: { id: "class-1", status: "active" },
    role: "member",
  } as never);
  vi.mocked(requireClassAdmin).mockResolvedValue({
    user: pengguna,
    classData: { id: "class-1", status: "active" },
    role: "admin",
  } as never);
});

describe("joinClass", () => {
  it("memakai id dari sesi dan mengembalikan MembershipDto", async () => {
    vi.mocked(classMemberModel.join).mockResolvedValue(barisAnggota() as never);

    await expect(joinClass("class-1", { inviteCode: "IF-A-2025" })).resolves.toEqual({
      classId: "class-1",
      userId: "user-1",
      role: "member",
      createdAt: waktu.toISOString(),
    });
    expect(classMemberModel.join).toHaveBeenCalledWith("class-1", "user-1", "IF-A-2025");
  });

  it("meneruskan inviteCode yang tidak dikirim sebagai undefined", async () => {
    vi.mocked(classMemberModel.join).mockResolvedValue(barisAnggota() as never);

    await joinClass("class-1", {});

    expect(classMemberModel.join).toHaveBeenCalledWith("class-1", "user-1", undefined);
  });

  it("mengabaikan userId yang diselipkan di body", async () => {
    vi.mocked(classMemberModel.join).mockResolvedValue(barisAnggota() as never);

    await joinClass("class-1", { inviteCode: "IF-A-2025", userId: "penyusup" });

    expect(classMemberModel.join).toHaveBeenCalledWith("class-1", "user-1", "IF-A-2025");
  });

  it("menolak kode undangan terlalu pendek sebelum memanggil model", async () => {
    await expect(joinClass("class-1", { inviteCode: "abc" })).rejects.toBeInstanceOf(ZodError);
    expect(classMemberModel.join).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila model mengembalikan null", async () => {
    vi.mocked(classMemberModel.join).mockResolvedValue(null);

    await expect(joinClass("class-1", {})).rejects.toBeInstanceOf(NotFoundError);
  });

  it("meneruskan ConflictError dari model tanpa mengubahnya", async () => {
    vi.mocked(classMemberModel.join).mockRejectedValue(
      new ConflictError("Pengguna sudah menjadi anggota kelas ini."),
    );

    await expect(joinClass("class-1", {})).rejects.toBeInstanceOf(ConflictError);
  });

  it("meneruskan UnauthorizedError tanpa memanggil model", async () => {
    vi.mocked(requireAuth).mockRejectedValue(new UnauthorizedError());

    await expect(joinClass("class-1", {})).rejects.toBeInstanceOf(UnauthorizedError);
    expect(classMemberModel.join).not.toHaveBeenCalled();
  });
});

describe("joinClassByCode", () => {
  it("mencari kelas dari kode, lalu bergabung memakai id dari sesi", async () => {
    vi.mocked(classModel.findByInviteCode).mockResolvedValue({ id: "class-1" } as never);
    vi.mocked(classMemberModel.join).mockResolvedValue(barisAnggota() as never);

    await expect(joinClassByCode({ inviteCode: " IF-A-2025 ", userId: "palsu" })).resolves.toEqual({
      classId: "class-1",
      userId: "user-1",
      role: "member",
      createdAt: waktu.toISOString(),
    });
    expect(classModel.findByInviteCode).toHaveBeenCalledWith("IF-A-2025");
    expect(classMemberModel.join).toHaveBeenCalledWith("class-1", "user-1", "IF-A-2025");
  });

  it("menjawab 404 bila kodenya tidak cocok dengan kelas aktif mana pun", async () => {
    vi.mocked(classModel.findByInviteCode).mockResolvedValue(null);

    await expect(joinClassByCode({ inviteCode: "SALAH-123" })).rejects.toThrow(NotFoundError);
    expect(classMemberModel.join).not.toHaveBeenCalled();
  });

  it("menjawab 404 bila kodenya diganti admin sebelum sempat bergabung", async () => {
    vi.mocked(classModel.findByInviteCode).mockResolvedValue({ id: "class-1" } as never);
    vi.mocked(classMemberModel.join).mockResolvedValue(null);

    await expect(joinClassByCode({ inviteCode: "IF-A-2025" })).rejects.toThrow(NotFoundError);
  });

  it("meneruskan ConflictError dari model, misalnya pengguna yang diblokir", async () => {
    vi.mocked(classModel.findByInviteCode).mockResolvedValue({ id: "class-1" } as never);
    vi.mocked(classMemberModel.join).mockRejectedValue(
      new ConflictError("Pengguna diblokir dari kelas ini."),
    );

    await expect(joinClassByCode({ inviteCode: "IF-A-2025" })).rejects.toThrow(ConflictError);
  });

  it.each([{}, { inviteCode: "" }, { inviteCode: "abc" }, { inviteCode: "x".repeat(33) }])(
    "menolak kode yang kosong atau panjangnya salah: %o",
    async (body) => {
      await expect(joinClassByCode(body)).rejects.toThrow(ZodError);
      expect(requireAuth).not.toHaveBeenCalled();
      expect(classModel.findByInviteCode).not.toHaveBeenCalled();
    },
  );

  it("menolak yang belum login sebelum mencari kelas", async () => {
    vi.mocked(requireAuth).mockRejectedValue(new UnauthorizedError());

    await expect(joinClassByCode({ inviteCode: "IF-A-2025" })).rejects.toThrow(UnauthorizedError);
    expect(classModel.findByInviteCode).not.toHaveBeenCalled();
  });
});

describe("listClassBans", () => {
  it("mengembalikan daftar blokir beserta nama dan meta halaman", async () => {
    vi.mocked(classMemberModel.listBans).mockResolvedValue({
      rows: [{ ban: barisBlokir(), name: "Budi" }],
      total: 1,
    } as never);

    await expect(listClassBans("class-1", kueri("page=1&limit=10"))).resolves.toEqual({
      items: [
        {
          classId: "class-1",
          userId: "user-2",
          reason: "Spam di materi",
          createdAt: waktu.toISOString(),
          name: "Budi",
        },
      ],
      meta: { page: 1, limit: 10, total: 1 },
    });
    expect(requireClassAdmin).toHaveBeenCalledWith("class-1", { allowArchived: true });
    expect(classMemberModel.listBans).toHaveBeenCalledWith("class-1", { page: 1, limit: 10 });
  });

  it("menolak bukan admin sebelum membaca model", async () => {
    vi.mocked(requireClassAdmin).mockRejectedValue(new ForbiddenError());

    await expect(listClassBans("class-1", kueri())).rejects.toThrow(ForbiddenError);
    expect(classMemberModel.listBans).not.toHaveBeenCalled();
  });

  it("menolak query halaman yang tidak valid", async () => {
    await expect(listClassBans("class-1", kueri("limit=101"))).rejects.toThrow(ZodError);
    expect(classMemberModel.listBans).not.toHaveBeenCalled();
  });
});

describe("listClassMembers", () => {
  it("memakai halaman baku dan mengembalikan nama serta avatar", async () => {
    vi.mocked(classMemberModel.listMembers).mockResolvedValue({
      rows: [{ member: barisAnggota(), name: "Ahmad", image: "https://example.com/a.png" }],
      total: 1,
    } as never);

    await expect(listClassMembers("class-1", kueri())).resolves.toEqual({
      items: [
        {
          classId: "class-1",
          userId: "user-1",
          role: "member",
          createdAt: waktu.toISOString(),
          name: "Ahmad",
          image: "https://example.com/a.png",
        },
      ],
      meta: { page: 1, limit: 20, total: 1 },
    });
    expect(requireClassMember).toHaveBeenCalledWith("class-1");
    expect(classMemberModel.listMembers).toHaveBeenCalledWith("class-1", { page: 1, limit: 20 });
  });

  it("membaca page dan limit dari query", async () => {
    vi.mocked(classMemberModel.listMembers).mockResolvedValue({ rows: [], total: 0 } as never);

    await listClassMembers("class-1", kueri("page=3&limit=5"));

    expect(classMemberModel.listMembers).toHaveBeenCalledWith("class-1", { page: 3, limit: 5 });
  });

  it("mengubah image kosong menjadi null", async () => {
    vi.mocked(classMemberModel.listMembers).mockResolvedValue({
      rows: [{ member: barisAnggota(), name: "Ahmad", image: "" }],
      total: 1,
    } as never);

    const { items } = await listClassMembers("class-1", kueri());

    expect(items[0].image).toBeNull();
  });

  it("menolak limit di atas 100 sebelum memanggil model", async () => {
    await expect(listClassMembers("class-1", kueri("limit=101"))).rejects.toBeInstanceOf(ZodError);
    expect(classMemberModel.listMembers).not.toHaveBeenCalled();
  });

  it("meneruskan penolakan izin tanpa memanggil model", async () => {
    vi.mocked(requireClassMember).mockRejectedValue(new ForbiddenError());

    await expect(listClassMembers("class-1", kueri())).rejects.toBeInstanceOf(ForbiddenError);
    expect(classMemberModel.listMembers).not.toHaveBeenCalled();
  });
});

describe("kickClassMember", () => {
  it("memeriksa izin admin lalu mengeluarkan anggota", async () => {
    vi.mocked(classMemberModel.removeMember).mockResolvedValue(barisAnggota() as never);

    await expect(kickClassMember("class-1", "user-2")).resolves.toBeNull();
    expect(requireClassAdmin).toHaveBeenCalledWith("class-1");
    expect(classMemberModel.removeMember).toHaveBeenCalledWith("class-1", "user-2", {
      onlyMembers: true,
    });
  });

  it("melempar NotFoundError bila sasaran bukan anggota kelas", async () => {
    vi.mocked(classMemberModel.removeMember).mockResolvedValue(null);

    await expect(kickClassMember("class-1", "user-2")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("meneruskan ConflictError admin terakhir dari model", async () => {
    vi.mocked(classMemberModel.removeMember).mockRejectedValue(
      new ConflictError("Kelas harus memiliki minimal satu admin."),
    );

    await expect(kickClassMember("class-1", "user-2")).rejects.toBeInstanceOf(ConflictError);
  });

  it("menolak bukan admin tanpa memanggil model", async () => {
    vi.mocked(requireClassAdmin).mockRejectedValue(new ForbiddenError());

    await expect(kickClassMember("class-1", "user-2")).rejects.toBeInstanceOf(ForbiddenError);
    expect(classMemberModel.removeMember).not.toHaveBeenCalled();
  });
});

describe("banClassMember", () => {
  it("mengeluarkan sasaran sekaligus memblokir dengan alasannya", async () => {
    vi.mocked(classMemberModel.removeMember).mockResolvedValue(
      barisAnggota({ userId: "user-2" }) as never,
    );
    vi.mocked(classMemberModel.findBan).mockResolvedValue(barisBlokir() as never);

    await expect(
      banClassMember("class-1", { userId: "user-2", reason: "Spam di materi" }),
    ).resolves.toEqual({
      classId: "class-1",
      userId: "user-2",
      reason: "Spam di materi",
      createdAt: waktu.toISOString(),
    });
    expect(requireClassAdmin).toHaveBeenCalledWith("class-1");
    expect(classMemberModel.removeMember).toHaveBeenCalledWith("class-1", "user-2", {
      ban: { reason: "Spam di materi" },
      onlyMembers: true,
    });
  });

  it("menyimpan alasan yang hanya berisi spasi sebagai null", async () => {
    vi.mocked(classMemberModel.removeMember).mockResolvedValue(
      barisAnggota({ userId: "user-2" }) as never,
    );
    vi.mocked(classMemberModel.findBan).mockResolvedValue(barisBlokir({ reason: null }) as never);

    const hasil = await banClassMember("class-1", { userId: "user-2", reason: "   " });

    expect(classMemberModel.removeMember).toHaveBeenCalledWith("class-1", "user-2", {
      ban: { reason: null },
      onlyMembers: true,
    });
    expect(hasil.reason).toBeNull();
  });

  it("memakai userId dari body, bukan pengguna yang sedang login", async () => {
    vi.mocked(classMemberModel.removeMember).mockResolvedValue(
      barisAnggota({ userId: "user-2" }) as never,
    );
    vi.mocked(classMemberModel.findBan).mockResolvedValue(barisBlokir() as never);

    await banClassMember("class-1", { userId: "user-2" });

    expect(classMemberModel.removeMember).toHaveBeenCalledWith("class-1", "user-2", {
      ban: { reason: undefined },
      onlyMembers: true,
    });
  });

  it("menolak body tanpa userId sebelum memanggil model", async () => {
    await expect(banClassMember("class-1", {})).rejects.toBeInstanceOf(ZodError);
    expect(classMemberModel.removeMember).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila sasaran bukan anggota kelas", async () => {
    vi.mocked(classMemberModel.removeMember).mockResolvedValue(null);

    await expect(banClassMember("class-1", { userId: "user-2" })).rejects.toBeInstanceOf(
      NotFoundError,
    );
    expect(classMemberModel.findBan).not.toHaveBeenCalled();
  });

  it("menolak bukan admin tanpa memanggil model", async () => {
    vi.mocked(requireClassAdmin).mockRejectedValue(new ForbiddenError());

    await expect(banClassMember("class-1", { userId: "user-2" })).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    expect(classMemberModel.removeMember).not.toHaveBeenCalled();
  });
});

describe("unbanClassMember", () => {
  it("membuka blokir lalu mengembalikan null", async () => {
    vi.mocked(classMemberModel.unban).mockResolvedValue(true);

    await expect(unbanClassMember("class-1", "user-2")).resolves.toBeNull();
    expect(requireClassAdmin).toHaveBeenCalledWith("class-1");
    expect(classMemberModel.unban).toHaveBeenCalledWith("class-1", "user-2");
  });

  it("melempar NotFoundError bila tidak ada blokir yang bisa dibuka", async () => {
    vi.mocked(classMemberModel.unban).mockResolvedValue(false);

    await expect(unbanClassMember("class-1", "user-2")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("menolak bukan admin tanpa memanggil model", async () => {
    vi.mocked(requireClassAdmin).mockRejectedValue(new ForbiddenError());

    await expect(unbanClassMember("class-1", "user-2")).rejects.toBeInstanceOf(ForbiddenError);
    expect(classMemberModel.unban).not.toHaveBeenCalled();
  });
});

describe("leaveClass", () => {
  it("mengeluarkan pengguna yang login tanpa perlindungan admin", async () => {
    vi.mocked(classMemberModel.removeMember).mockResolvedValue(barisAnggota() as never);

    await expect(leaveClass("class-1")).resolves.toBeNull();
    expect(classMemberModel.removeMember).toHaveBeenCalledWith("class-1", pengguna.id);
  });

  it("melempar NotFoundError bila pengguna bukan anggota kelas", async () => {
    vi.mocked(classMemberModel.removeMember).mockResolvedValue(null);

    await expect(leaveClass("class-1")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("meneruskan ConflictError untuk admin terakhir", async () => {
    vi.mocked(classMemberModel.removeMember).mockRejectedValue(
      new ConflictError("Kelas harus memiliki minimal satu admin."),
    );

    await expect(leaveClass("class-1")).rejects.toBeInstanceOf(ConflictError);
  });

  it("menolak pengguna yang belum login", async () => {
    vi.mocked(requireAuth).mockRejectedValue(new UnauthorizedError());

    await expect(leaveClass("class-1")).rejects.toBeInstanceOf(UnauthorizedError);
    expect(classMemberModel.removeMember).not.toHaveBeenCalled();
  });
});
