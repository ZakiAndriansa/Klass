import { beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";

import { requireAuth } from "@/server/auth";
import { ForbiddenError, NotFoundError, UnauthorizedError } from "@/server/http";
import { classMemberModel } from "@/server/models/class-member";
import { requireClassAdmin } from "@/server/permissions";

import {
  acceptMyAdminInvite,
  createAdminInvite,
  listClassAdminInvites,
  listMyAdminInvites,
  revokeClassAdminInvite,
} from "./admin-invite";

vi.mock("@/server/auth", () => ({ requireAuth: vi.fn() }));
vi.mock("@/server/permissions", () => ({ requireClassAdmin: vi.fn() }));
vi.mock("@/server/models/class-member", () => ({
  classMemberModel: {
    createAdminInvite: vi.fn(),
    listInvitesByClass: vi.fn(),
    listAdminInvites: vi.fn(),
    acceptAdminInvite: vi.fn(),
    revokeAdminInvite: vi.fn(),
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

function barisUndangan(ubah: Record<string, unknown> = {}) {
  return {
    id: "invite-1",
    classId: "class-1",
    email: "ahmad@example.com",
    status: "pending" as const,
    invitedBy: "user-1" as string | null,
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
  vi.mocked(requireClassAdmin).mockResolvedValue({
    user: pengguna,
    classData: { id: "class-1" },
    role: "admin",
  } as never);
});

describe("createAdminInvite", () => {
  it("memakai id admin yang login sebagai invitedBy, bukan dari body", async () => {
    vi.mocked(classMemberModel.createAdminInvite).mockResolvedValue(barisUndangan() as never);

    const hasil = await createAdminInvite("class-1", {
      email: "ahmad@example.com",
      invitedBy: "penyusup",
    });

    expect(classMemberModel.createAdminInvite).toHaveBeenCalledWith({
      classId: "class-1",
      email: "ahmad@example.com",
      invitedBy: "user-1",
    });
    expect(hasil).toEqual({
      id: "invite-1",
      classId: "class-1",
      email: "ahmad@example.com",
      status: "pending",
      invitedBy: "user-1",
      createdAt: waktu.toISOString(),
    });
  });

  it("menolak email yang tidak valid sebelum memanggil model", async () => {
    await expect(
      createAdminInvite("class-1", { email: "bukan-email" }),
    ).rejects.toBeInstanceOf(ZodError);
    expect(classMemberModel.createAdminInvite).not.toHaveBeenCalled();
  });

  it("menolak email yang lebih panjang dari 255 karakter", async () => {
    const panjang = `${"a".repeat(250)}@example.com`;

    await expect(createAdminInvite("class-1", { email: panjang })).rejects.toBeInstanceOf(
      ZodError,
    );
    expect(classMemberModel.createAdminInvite).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila kelas tidak ditemukan", async () => {
    vi.mocked(classMemberModel.createAdminInvite).mockResolvedValue(null);

    await expect(
      createAdminInvite("class-1", { email: "ahmad@example.com" }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("menolak yang bukan admin kelas", async () => {
    vi.mocked(requireClassAdmin).mockRejectedValue(new ForbiddenError());

    await expect(
      createAdminInvite("class-1", { email: "ahmad@example.com" }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(classMemberModel.createAdminInvite).not.toHaveBeenCalled();
  });
});

describe("listClassAdminInvites", () => {
  it("memakai halaman baku dan mengembalikan meta", async () => {
    vi.mocked(classMemberModel.listInvitesByClass).mockResolvedValue({
      rows: [barisUndangan()],
      total: 1,
    } as never);

    const hasil = await listClassAdminInvites("class-1", kueri());

    expect(requireClassAdmin).toHaveBeenCalledWith("class-1");
    expect(classMemberModel.listInvitesByClass).toHaveBeenCalledWith("class-1", {
      page: 1,
      limit: 20,
    });
    expect(hasil.meta).toEqual({ page: 1, limit: 20, total: 1 });
    expect(hasil.items[0]).toMatchObject({ id: "invite-1", status: "pending" });
  });

  it("membaca page dan limit dari query", async () => {
    vi.mocked(classMemberModel.listInvitesByClass).mockResolvedValue({
      rows: [],
      total: 0,
    } as never);

    await listClassAdminInvites("class-1", kueri("page=2&limit=5"));

    expect(classMemberModel.listInvitesByClass).toHaveBeenCalledWith("class-1", {
      page: 2,
      limit: 5,
    });
  });

  it("menolak limit di atas 100 sebelum memanggil model", async () => {
    await expect(
      listClassAdminInvites("class-1", kueri("limit=101")),
    ).rejects.toBeInstanceOf(ZodError);
    expect(classMemberModel.listInvitesByClass).not.toHaveBeenCalled();
  });

  it("meneruskan penolakan izin apa adanya", async () => {
    vi.mocked(requireClassAdmin).mockRejectedValue(new ForbiddenError());

    await expect(listClassAdminInvites("class-1", kueri())).rejects.toBeInstanceOf(ForbiddenError);
    expect(classMemberModel.listInvitesByClass).not.toHaveBeenCalled();
  });
});

describe("revokeClassAdminInvite", () => {
  it("mengembalikan null setelah undangan dicabut", async () => {
    vi.mocked(classMemberModel.revokeAdminInvite).mockResolvedValue(true);

    await expect(revokeClassAdminInvite("class-1", "invite-1")).resolves.toBeNull();
    expect(classMemberModel.revokeAdminInvite).toHaveBeenCalledWith("class-1", "invite-1");
  });

  it("melempar NotFoundError bila undangan tidak ada atau sudah diputuskan", async () => {
    vi.mocked(classMemberModel.revokeAdminInvite).mockResolvedValue(false);

    await expect(revokeClassAdminInvite("class-1", "invite-1")).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it("menolak yang bukan admin kelas", async () => {
    vi.mocked(requireClassAdmin).mockRejectedValue(new ForbiddenError());

    await expect(revokeClassAdminInvite("class-1", "invite-1")).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    expect(classMemberModel.revokeAdminInvite).not.toHaveBeenCalled();
  });
});

describe("listMyAdminInvites", () => {
  it("memakai email dari sesi, bukan dari query", async () => {
    vi.mocked(classMemberModel.listAdminInvites).mockResolvedValue({
      rows: [barisUndangan()],
      total: 1,
    } as never);

    const hasil = await listMyAdminInvites(kueri("email=penyusup@example.com"));

    expect(classMemberModel.listAdminInvites).toHaveBeenCalledWith("ahmad@example.com", {
      page: 1,
      limit: 20,
    });
    expect(hasil.items[0]).toMatchObject({ id: "invite-1", classId: "class-1" });
    expect(hasil.meta).toEqual({ page: 1, limit: 20, total: 1 });
  });

  it("menolak pengguna yang belum login", async () => {
    vi.mocked(requireAuth).mockRejectedValue(new UnauthorizedError());

    await expect(listMyAdminInvites(kueri())).rejects.toBeInstanceOf(UnauthorizedError);
    expect(classMemberModel.listAdminInvites).not.toHaveBeenCalled();
  });
});

describe("acceptMyAdminInvite", () => {
  it("memakai classId dari body, email dan id dari sesi", async () => {
    vi.mocked(classMemberModel.acceptAdminInvite).mockResolvedValue(
      barisUndangan({ status: "accepted" }) as never,
    );

    const hasil = await acceptMyAdminInvite("invite-1", {
      classId: "class-1",
      email: "penyusup@example.com",
      userId: "penyusup",
    });

    expect(classMemberModel.acceptAdminInvite).toHaveBeenCalledWith(
      "class-1",
      "invite-1",
      "ahmad@example.com",
      "user-1",
    );
    expect(hasil).toMatchObject({ id: "invite-1", status: "accepted" });
  });

  it("menolak body tanpa classId sebelum memanggil model", async () => {
    await expect(acceptMyAdminInvite("invite-1", {})).rejects.toBeInstanceOf(ZodError);
    expect(classMemberModel.acceptAdminInvite).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila undangan tidak cocok dengan kelas atau email", async () => {
    vi.mocked(classMemberModel.acceptAdminInvite).mockResolvedValue(null);

    await expect(acceptMyAdminInvite("invite-1", { classId: "class-lain" })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it("menolak pengguna yang belum login", async () => {
    vi.mocked(requireAuth).mockRejectedValue(new UnauthorizedError());

    await expect(acceptMyAdminInvite("invite-1", { classId: "class-1" })).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
    expect(classMemberModel.acceptAdminInvite).not.toHaveBeenCalled();
  });
});
