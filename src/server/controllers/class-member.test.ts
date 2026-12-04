import { beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";

import { requireAuth } from "@/server/auth";
import { ConflictError, ForbiddenError, NotFoundError, UnauthorizedError } from "@/server/http";
import { classMemberModel } from "@/server/models/class-member";
import { requireClassMember } from "@/server/permissions";

import { joinClass, listClassMembers } from "./class-member";

vi.mock("@/server/auth", () => ({ requireAuth: vi.fn() }));
vi.mock("@/server/permissions", () => ({ requireClassMember: vi.fn() }));
vi.mock("@/server/models/class-member", () => ({
  classMemberModel: {
    join: vi.fn(),
    listMembers: vi.fn(),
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

function barisAnggota(ubah: Record<string, unknown> = {}) {
  return {
    classId: "class-1",
    userId: "user-1",
    role: "member" as const,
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
      new ConflictError("Pengguna sudah menjadi anggota kelas ini.")
    );

    await expect(joinClass("class-1", {})).rejects.toBeInstanceOf(ConflictError);
  });

  it("meneruskan UnauthorizedError tanpa memanggil model", async () => {
    vi.mocked(requireAuth).mockRejectedValue(new UnauthorizedError());

    await expect(joinClass("class-1", {})).rejects.toBeInstanceOf(UnauthorizedError);
    expect(classMemberModel.join).not.toHaveBeenCalled();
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
    await expect(listClassMembers("class-1", kueri("limit=101"))).rejects.toBeInstanceOf(
      ZodError
    );
    expect(classMemberModel.listMembers).not.toHaveBeenCalled();
  });

  it("meneruskan penolakan izin tanpa memanggil model", async () => {
    vi.mocked(requireClassMember).mockRejectedValue(new ForbiddenError());

    await expect(listClassMembers("class-1", kueri())).rejects.toBeInstanceOf(ForbiddenError);
    expect(classMemberModel.listMembers).not.toHaveBeenCalled();
  });
});
