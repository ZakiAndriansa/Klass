import { beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";
import { requireAuth } from "@/server/auth";
import { NotFoundError, UnauthorizedError, ValidationError } from "@/server/http";
import { profileModel } from "@/server/models/profile";
import { MAX_AVATAR_SIZE } from "@/types/api/profile";
import {
  getProfile,
  getUserAvatar,
  removeProfileAvatar,
  updateProfile,
  uploadProfileAvatar,
} from "./profile";

vi.mock("@/server/auth", () => ({
  requireAuth: vi.fn(),
}));

vi.mock("@/server/models/profile", () => ({
  profileModel: {
    findById: vi.fn(),
    update: vi.fn(),
    findAvatar: vi.fn(),
    upsertAvatar: vi.fn(),
    removeAvatar: vi.fn(),
  },
}));

const pengguna = {
  id: "user-1",
  name: "Ahmad",
  email: "ahmad@example.com",
  image: null as string | null,
  nim: null as string | null,
  bio: null as string | null,
  isSuperadmin: false,
};

function buatFormFile(file?: File | string): () => Promise<FormData> {
  return async () => {
    const form = new FormData();
    if (file !== undefined) {
      form.append("file", file);
    }
    return form;
  };
}

beforeEach(() => {
  vi.mocked(requireAuth).mockReset();
  vi.mocked(profileModel.findById).mockReset();
  vi.mocked(profileModel.update).mockReset();
  vi.mocked(profileModel.findAvatar).mockReset();
  vi.mocked(profileModel.upsertAvatar).mockReset();
  vi.mocked(profileModel.removeAvatar).mockReset();

  vi.mocked(requireAuth).mockResolvedValue(pengguna as never);
});

describe("getProfile", () => {
  it("memetakan baris model menjadi ProfileDto", async () => {
    vi.mocked(profileModel.findById).mockResolvedValue(pengguna);

    await expect(getProfile()).resolves.toEqual({
      id: "user-1",
      name: "Ahmad",
      email: "ahmad@example.com",
      image: null,
      nim: null,
      bio: null,
      isSuperadmin: false,
    });
    expect(profileModel.findById).toHaveBeenCalledWith("user-1");
  });

  it("meneruskan image dan isSuperadmin dari model", async () => {
    vi.mocked(profileModel.findById).mockResolvedValue({
      ...pengguna,
      image: "https://example.com/avatar.png",
      isSuperadmin: true,
    });

    await expect(getProfile()).resolves.toMatchObject({
      image: "https://example.com/avatar.png",
      isSuperadmin: true,
    });
  });

  it("mengubah image kosong menjadi null", async () => {
    vi.mocked(profileModel.findById).mockResolvedValue({ ...pengguna, image: "" });

    await expect(getProfile()).resolves.toMatchObject({ image: null });
  });

  it("melempar NotFoundError bila baris tidak ada", async () => {
    vi.mocked(profileModel.findById).mockResolvedValue(null);

    await expect(getProfile()).rejects.toBeInstanceOf(NotFoundError);
  });

  it("meneruskan UnauthorizedError tanpa memanggil model", async () => {
    vi.mocked(requireAuth).mockRejectedValue(new UnauthorizedError());

    await expect(getProfile()).rejects.toBeInstanceOf(UnauthorizedError);
    expect(profileModel.findById).not.toHaveBeenCalled();
  });
});

describe("updateProfile", () => {
  beforeEach(() => {
    vi.mocked(profileModel.update).mockResolvedValue(pengguna);
  });

  it("memakai id dari sesi, bukan dari body", async () => {
    await updateProfile({ name: "Ahmad Baru", id: "penyusup" });

    expect(profileModel.update).toHaveBeenCalledWith("user-1", { name: "Ahmad Baru" });
  });

  it("mengubah name dan mengembalikan ProfileDto", async () => {
    vi.mocked(profileModel.update).mockResolvedValue({ ...pengguna, name: "Ahmad Baru" });

    await expect(updateProfile({ name: "Ahmad Baru" })).resolves.toMatchObject({
      name: "Ahmad Baru",
    });
  });

  it("mengirim image ke model bila diisi", async () => {
    await updateProfile({ name: "Ahmad Baru", image: "https://example.com/a.png" });

    expect(profileModel.update).toHaveBeenCalledWith("user-1", {
      name: "Ahmad Baru",
      image: "https://example.com/a.png",
    });
  });

  it("tidak mengirim image bila tidak disertakan", async () => {
    await updateProfile({ name: "Ahmad Baru" });

    expect(vi.mocked(profileModel.update).mock.calls[0][1]).not.toHaveProperty("image");
  });

  it("mengirim image null untuk menghapus avatar", async () => {
    await updateProfile({ name: "Ahmad Baru", image: null });

    expect(profileModel.update).toHaveBeenCalledWith("user-1", {
      name: "Ahmad Baru",
      image: null,
    });
  });

  it("mengirim nim dan bio ke model bila diisi, dan mengubah string kosong menjadi null", async () => {
    await updateProfile({ name: "Ahmad Baru", nim: " 230101001 ", bio: "" });

    expect(profileModel.update).toHaveBeenCalledWith("user-1", {
      name: "Ahmad Baru",
      nim: "230101001",
      bio: null,
    });
  });

  it("menolak name kurang dari 3 karakter sebelum memanggil model", async () => {
    await expect(updateProfile({ name: "ab" })).rejects.toBeInstanceOf(ZodError);
    expect(profileModel.update).not.toHaveBeenCalled();
  });

  it("menolak image yang bukan http atau https", async () => {
    await expect(
      updateProfile({ name: "Ahmad Baru", image: "ftp://example.com/a.png" }),
    ).rejects.toBeInstanceOf(ZodError);
  });

  it("meneruskan UnauthorizedError tanpa memanggil model", async () => {
    vi.mocked(requireAuth).mockRejectedValue(new UnauthorizedError());

    await expect(updateProfile({ name: "Ahmad Baru" })).rejects.toBeInstanceOf(UnauthorizedError);
    expect(profileModel.update).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila baris tidak ditemukan", async () => {
    vi.mocked(profileModel.update).mockResolvedValue(null);

    await expect(updateProfile({ name: "Ahmad Baru" })).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("uploadProfileAvatar", () => {
  it("memeriksa sesi sebelum membaca body multipart", async () => {
    vi.mocked(requireAuth).mockRejectedValue(new UnauthorizedError());
    const bacaForm = vi.fn();

    await expect(uploadProfileAvatar(bacaForm)).rejects.toBeInstanceOf(UnauthorizedError);
    expect(bacaForm).not.toHaveBeenCalled();
  });

  it("menyimpan foto valid dan mengembalikan ProfileDto dengan URL avatar internal", async () => {
    const file = new File([new Uint8Array([1, 2, 3, 4])], "avatar.png", { type: "image/png" });
    vi.mocked(profileModel.upsertAvatar).mockImplementation(async (_id, _avatar, imageUrl) => ({
      ...pengguna,
      image: imageUrl,
    }));

    const hasil = await uploadProfileAvatar(buatFormFile(file));

    expect(hasil.image).toMatch(/^\/api\/v1\/users\/user-1\/avatar\?v=\d+$/);
    expect(profileModel.upsertAvatar).toHaveBeenCalledWith(
      "user-1",
      expect.objectContaining({
        fileType: "image/png",
        fileSize: 4,
      }),
      expect.stringMatching(/^\/api\/v1\/users\/user-1\/avatar\?v=\d+$/),
    );
  });

  it("menolak bila field file tidak dikirim", async () => {
    await expect(uploadProfileAvatar(buatFormFile())).rejects.toBeInstanceOf(ValidationError);
    expect(profileModel.upsertAvatar).not.toHaveBeenCalled();
  });

  it("menolak file kosong", async () => {
    const file = new File([], "kosong.png", { type: "image/png" });
    await expect(uploadProfileAvatar(buatFormFile(file))).rejects.toBeInstanceOf(ValidationError);
  });

  it("menolak file lebih dari 2 MB", async () => {
    const file = new File([new Uint8Array(MAX_AVATAR_SIZE + 1)], "besar.png", {
      type: "image/png",
    });
    await expect(uploadProfileAvatar(buatFormFile(file))).rejects.toBeInstanceOf(ValidationError);
  });

  it("menolak tipe berkas selain JPG/PNG/WEBP/GIF", async () => {
    const file = new File([new Uint8Array([1, 2])], "dokumen.pdf", { type: "application/pdf" });
    await expect(uploadProfileAvatar(buatFormFile(file))).rejects.toBeInstanceOf(ValidationError);
  });
});

describe("removeProfileAvatar", () => {
  it("menghapus avatar dan mengembalikan image null", async () => {
    vi.mocked(profileModel.removeAvatar).mockResolvedValue({ ...pengguna, image: null });

    await expect(removeProfileAvatar()).resolves.toMatchObject({ image: null });
    expect(profileModel.removeAvatar).toHaveBeenCalledWith("user-1");
  });

  it("melempar NotFoundError bila profil tidak ditemukan", async () => {
    vi.mocked(profileModel.removeAvatar).mockResolvedValue(null);

    await expect(removeProfileAvatar()).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("getUserAvatar", () => {
  it("mengembalikan data biner avatar bila ditemukan", async () => {
    const avatar = {
      fileType: "image/webp",
      fileSize: 3,
      fileData: Buffer.from([1, 2, 3]),
    };
    vi.mocked(profileModel.findAvatar).mockResolvedValue(avatar);

    await expect(getUserAvatar("user-2")).resolves.toEqual(avatar);
    expect(profileModel.findAvatar).toHaveBeenCalledWith("user-2");
  });

  it("melempar NotFoundError bila pengguna belum mengunggah avatar", async () => {
    vi.mocked(profileModel.findAvatar).mockResolvedValue(null);

    await expect(getUserAvatar("user-2")).rejects.toBeInstanceOf(NotFoundError);
  });
});
