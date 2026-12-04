import { beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";

import { ForbiddenError, NotFoundError, ValidationError } from "@/server/http";
import { posterModel } from "@/server/models/poster";
import { requireSuperadmin } from "@/server/permissions";

import { createPoster, deletePoster, listPosters, reorderPosters, updatePoster } from "./poster";

vi.mock("@/server/permissions", () => ({ requireSuperadmin: vi.fn() }));
vi.mock("@/server/models/poster", () => ({
  posterModel: {
    findById: vi.fn(),
    list: vi.fn(),
    listActive: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    reorder: vi.fn(),
    remove: vi.fn(),
  },
}));

const waktu = new Date("2026-11-22T03:00:00Z");

const superadmin = {
  id: "user-admin",
  name: "Zaki",
  email: "zaki@example.com",
  image: null as string | null,
  isSuperadmin: true,
};

function barisPoster(ubah: Record<string, unknown> = {}) {
  return {
    id: "poster-1",
    title: "Selamat Datang",
    imageUrl: "https://example.test/poster.png",
    isActive: true,
    sortOrder: 0,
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
  vi.mocked(requireSuperadmin).mockResolvedValue(superadmin as never);
});

describe("listPosters", () => {
  it("menampilkan poster aktif tanpa meminta login", async () => {
    vi.mocked(posterModel.listActive).mockResolvedValue({ rows: [barisPoster()], total: 1 } as never);

    const hasil = await listPosters(kueri());

    expect(requireSuperadmin).not.toHaveBeenCalled();
    expect(posterModel.listActive).toHaveBeenCalledWith({ page: 1, limit: 20 });
    expect(posterModel.list).not.toHaveBeenCalled();
    expect(hasil.meta).toEqual({ page: 1, limit: 20, total: 1 });
    expect(hasil.items[0]).toEqual({
      id: "poster-1",
      title: "Selamat Datang",
      imageUrl: "https://example.test/poster.png",
      isActive: true,
      sortOrder: 0,
      createdAt: waktu.toISOString(),
      updatedAt: waktu.toISOString(),
    });
  });

  it("meminta superadmin dan memakai daftar lengkap saat status all", async () => {
    vi.mocked(posterModel.list).mockResolvedValue({
      rows: [barisPoster({ isActive: false })],
      total: 1,
    } as never);

    const hasil = await listPosters(kueri("status=all"));

    expect(requireSuperadmin).toHaveBeenCalled();
    expect(posterModel.list).toHaveBeenCalledWith({ page: 1, limit: 20 });
    expect(posterModel.listActive).not.toHaveBeenCalled();
    expect(hasil.items[0]).toMatchObject({ id: "poster-1", isActive: false });
  });

  it("membaca page dan limit dari query", async () => {
    vi.mocked(posterModel.listActive).mockResolvedValue({ rows: [], total: 0 } as never);

    await listPosters(kueri("page=3&limit=5"));

    expect(posterModel.listActive).toHaveBeenCalledWith({ page: 3, limit: 5 });
  });

  it("menolak limit di atas 100 sebelum memanggil model", async () => {
    await expect(listPosters(kueri("limit=101"))).rejects.toBeInstanceOf(ZodError);
    expect(posterModel.listActive).not.toHaveBeenCalled();
    expect(posterModel.list).not.toHaveBeenCalled();
  });

  it("menolak status di luar active dan all", async () => {
    await expect(listPosters(kueri("status=draft"))).rejects.toBeInstanceOf(ZodError);
    expect(posterModel.listActive).not.toHaveBeenCalled();
  });

  it("meneruskan penolakan izin saat status all", async () => {
    vi.mocked(requireSuperadmin).mockRejectedValue(new ForbiddenError());

    await expect(listPosters(kueri("status=all"))).rejects.toBeInstanceOf(ForbiddenError);
    expect(posterModel.list).not.toHaveBeenCalled();
  });
});

describe("createPoster", () => {
  it("menyimpan poster setelah izin superadmin lolos", async () => {
    vi.mocked(posterModel.create).mockResolvedValue(barisPoster() as never);

    const hasil = await createPoster({
      title: "  Selamat Datang  ",
      imageUrl: "https://example.test/poster.png",
    });

    expect(posterModel.create).toHaveBeenCalledWith({
      title: "Selamat Datang",
      imageUrl: "https://example.test/poster.png",
      isActive: undefined,
      sortOrder: undefined,
    });
    expect(requireSuperadmin).toHaveBeenCalled();
    expect(hasil).toMatchObject({ id: "poster-1", sortOrder: 0 });
  });

  it("meneruskan isActive dan sortOrder bila dikirim", async () => {
    vi.mocked(posterModel.create).mockResolvedValue(
      barisPoster({ isActive: false, sortOrder: 3 }) as never,
    );

    await createPoster({
      title: "Poster Lama",
      imageUrl: "https://example.test/lama.png",
      isActive: false,
      sortOrder: 3,
    });

    expect(posterModel.create).toHaveBeenCalledWith({
      title: "Poster Lama",
      imageUrl: "https://example.test/lama.png",
      isActive: false,
      sortOrder: 3,
    });
  });

  it("menolak judul kosong sebelum memanggil model", async () => {
    await expect(
      createPoster({ title: "   ", imageUrl: "https://example.test/poster.png" }),
    ).rejects.toBeInstanceOf(ZodError);
    expect(posterModel.create).not.toHaveBeenCalled();
  });

  it("menolak judul lebih dari 150 karakter", async () => {
    await expect(
      createPoster({ title: "a".repeat(151), imageUrl: "https://example.test/poster.png" }),
    ).rejects.toBeInstanceOf(ZodError);
    expect(posterModel.create).not.toHaveBeenCalled();
  });

  it("menolak imageUrl yang bukan http atau https", async () => {
    await expect(
      createPoster({ title: "Selamat Datang", imageUrl: "ftp://example.test/poster.png" }),
    ).rejects.toBeInstanceOf(ZodError);
    expect(posterModel.create).not.toHaveBeenCalled();
  });

  it("menolak sortOrder negatif", async () => {
    await expect(
      createPoster({
        title: "Selamat Datang",
        imageUrl: "https://example.test/poster.png",
        sortOrder: -1,
      }),
    ).rejects.toBeInstanceOf(ZodError);
    expect(posterModel.create).not.toHaveBeenCalled();
  });

  it("menolak yang bukan superadmin tanpa memanggil model", async () => {
    vi.mocked(requireSuperadmin).mockRejectedValue(new ForbiddenError());

    await expect(
      createPoster({ title: "Selamat Datang", imageUrl: "https://example.test/poster.png" }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(posterModel.create).not.toHaveBeenCalled();
  });
});

describe("updatePoster", () => {
  it("meneruskan hanya field yang dikirim ke model", async () => {
    vi.mocked(posterModel.update).mockResolvedValue(barisPoster({ title: "Judul Baru" }) as never);

    const hasil = await updatePoster("poster-1", { title: "Judul Baru" });

    expect(requireSuperadmin).toHaveBeenCalled();
    expect(posterModel.update).toHaveBeenCalledWith("poster-1", { title: "Judul Baru" });
    expect(hasil).toMatchObject({ id: "poster-1", title: "Judul Baru" });
  });

  it("meneruskan body kosong apa adanya ke model", async () => {
    vi.mocked(posterModel.update).mockResolvedValue(barisPoster() as never);

    await updatePoster("poster-1", {});

    expect(posterModel.update).toHaveBeenCalledWith("poster-1", {});
  });

  it("mengubah keadaan aktif poster", async () => {
    vi.mocked(posterModel.update).mockResolvedValue(barisPoster({ isActive: false }) as never);

    await updatePoster("poster-1", { isActive: false });

    expect(posterModel.update).toHaveBeenCalledWith("poster-1", { isActive: false });
  });

  it("menolak imageUrl yang bukan http atau https", async () => {
    await expect(
      updatePoster("poster-1", { imageUrl: "javascript:alert(1)" }),
    ).rejects.toBeInstanceOf(ZodError);
    expect(posterModel.update).not.toHaveBeenCalled();
  });

  it("melempar NotFoundError bila model mengembalikan null", async () => {
    vi.mocked(posterModel.update).mockResolvedValue(null as never);

    await expect(updatePoster("poster-1", { title: "Judul Baru" })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it("menolak yang bukan superadmin tanpa memanggil model", async () => {
    vi.mocked(requireSuperadmin).mockRejectedValue(new ForbiddenError());

    await expect(updatePoster("poster-1", { title: "Judul Baru" })).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    expect(posterModel.update).not.toHaveBeenCalled();
  });
});

describe("deletePoster", () => {
  it("menghapus poster lalu mengembalikan null", async () => {
    vi.mocked(posterModel.remove).mockResolvedValue(true);

    await expect(deletePoster("poster-1")).resolves.toBeNull();
    expect(requireSuperadmin).toHaveBeenCalled();
    expect(posterModel.remove).toHaveBeenCalledWith("poster-1");
  });

  it("melempar NotFoundError bila poster tidak ada", async () => {
    vi.mocked(posterModel.remove).mockResolvedValue(false);

    await expect(deletePoster("poster-1")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("menolak yang bukan superadmin tanpa memanggil model", async () => {
    vi.mocked(requireSuperadmin).mockRejectedValue(new ForbiddenError());

    await expect(deletePoster("poster-1")).rejects.toBeInstanceOf(ForbiddenError);
    expect(posterModel.remove).not.toHaveBeenCalled();
  });
});

describe("reorderPosters", () => {
  it("mengubah urutan sesuai kiriman lalu mengembalikan null", async () => {
    vi.mocked(posterModel.reorder).mockResolvedValue(true);

    await expect(
      reorderPosters({
        items: [
          { id: "poster-1", sortOrder: 2 },
          { id: "poster-2", sortOrder: 1 },
        ],
      }),
    ).resolves.toBeNull();
    expect(requireSuperadmin).toHaveBeenCalled();
    expect(posterModel.reorder).toHaveBeenCalledWith([
      { id: "poster-1", sortOrder: 2 },
      { id: "poster-2", sortOrder: 1 },
    ]);
  });

  it("melempar NotFoundError bila model mengembalikan false", async () => {
    vi.mocked(posterModel.reorder).mockResolvedValue(false);

    await expect(
      reorderPosters({ items: [{ id: "poster-hilang", sortOrder: 1 }] }),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(posterModel.reorder).toHaveBeenCalled();
  });

  it("meneruskan ValidationError ID berulang dari model apa adanya", async () => {
    vi.mocked(posterModel.reorder).mockRejectedValue(
      new ValidationError("Satu poster hanya boleh muncul sekali dalam perubahan urutan."),
    );

    await expect(
      reorderPosters({
        items: [
          { id: "poster-1", sortOrder: 1 },
          { id: "poster-1", sortOrder: 2 },
        ],
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("menolak daftar kosong sebelum memanggil model", async () => {
    await expect(reorderPosters({ items: [] })).rejects.toBeInstanceOf(ZodError);
    expect(posterModel.reorder).not.toHaveBeenCalled();
  });

  it("menolak sortOrder negatif sebelum memanggil model", async () => {
    await expect(reorderPosters({ items: [{ id: "poster-1", sortOrder: -1 }] })).rejects.toBeInstanceOf(
      ZodError,
    );
    expect(posterModel.reorder).not.toHaveBeenCalled();
  });

  it("menolak yang bukan superadmin tanpa memanggil model", async () => {
    vi.mocked(requireSuperadmin).mockRejectedValue(new ForbiddenError());

    await expect(
      reorderPosters({ items: [{ id: "poster-1", sortOrder: 1 }] }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(posterModel.reorder).not.toHaveBeenCalled();
  });
});
