import { beforeEach, describe, expect, it, vi } from "vitest";

import { profileModel } from "./profile";

// Membuat database tiruan agar tidak mengubah MySQL asli
const mock = vi.hoisted(() => ({
  transaction: vi.fn(),
  select: vi.fn(),
  from: vi.fn(),
  leftJoin: vi.fn(),
  whereBaca: vi.fn(),
  limit: vi.fn(),
  update: vi.fn(),
  set: vi.fn(),
  whereUbah: vi.fn(),
  insert: vi.fn(),
  values: vi.fn(),
  onDuplicateKeyUpdate: vi.fn(),
}));

vi.mock("@/server/db", () => ({
  db: {
    transaction: mock.transaction,
    select: mock.select,
    update: mock.update,
    insert: mock.insert,
  },
}));

const pengguna = {
  id: "user-1",
  name: "Fadlan",
  email: "fadlan@example.com",
  image: null,
  nim: null,
  bio: null,
  isSuperadmin: false,
};

describe("profileModel", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mock.transaction.mockImplementation(async (callback) =>
      callback({
        select: mock.select,
        update: mock.update,
        insert: mock.insert,
      }),
    );

    mock.select.mockReturnValue({ from: mock.from });
    mock.from.mockReturnValue({ leftJoin: mock.leftJoin, where: mock.whereBaca });
    mock.leftJoin.mockReturnValue({ where: mock.whereBaca });
    mock.whereBaca.mockReturnValue({ limit: mock.limit });

    mock.update.mockReturnValue({ set: mock.set });
    mock.set.mockReturnValue({ where: mock.whereUbah });
    mock.whereUbah.mockResolvedValue([]);

    mock.insert.mockReturnValue({ values: mock.values });
    mock.values.mockReturnValue({ onDuplicateKeyUpdate: mock.onDuplicateKeyUpdate });
    mock.onDuplicateKeyUpdate.mockResolvedValue([]);
  });

  it("mengambil profil berdasarkan ID", async () => {
    mock.limit.mockResolvedValue([pengguna]);

    const hasil = await profileModel.findById("user-1");

    expect(hasil).toEqual(pengguna);
  });

  it("hanya membaca kolom profil, termasuk nim, bio, dan penanda superadmin", async () => {
    mock.limit.mockResolvedValue([pengguna]);

    await profileModel.findById("user-1");

    const kolom = Object.keys(mock.select.mock.calls[0][0]);
    expect(kolom).toEqual(["id", "name", "email", "image", "nim", "bio", "isSuperadmin"]);
  });

  it("mengembalikan null jika pengguna tidak ada", async () => {
    mock.limit.mockResolvedValue([]);

    const hasil = await profileModel.findById("tidak-ada");

    expect(hasil).toBeNull();
  });

  it("mengubah nama pengguna", async () => {
    mock.limit.mockResolvedValue([{ ...pengguna, name: "Fadlan Baru" }]);

    const hasil = await profileModel.update("user-1", {
      name: "Fadlan Baru",
    });

    expect(mock.update).toHaveBeenCalledTimes(1);
    expect(mock.set).toHaveBeenCalledWith({
      name: "Fadlan Baru",
    });
    expect(hasil?.name).toBe("Fadlan Baru");
  });

  it("mengubah nim dan bio lewat upsert user_profiles", async () => {
    mock.limit
      .mockResolvedValueOnce([pengguna])
      .mockResolvedValueOnce([{ ...pengguna, nim: "230101001", bio: "Mahasiswa TI" }]);

    const hasil = await profileModel.update("user-1", {
      nim: "230101001",
      bio: "Mahasiswa TI",
    });

    expect(mock.insert).toHaveBeenCalledTimes(1);
    expect(mock.values).toHaveBeenCalledWith({
      userId: "user-1",
      nim: "230101001",
      bio: "Mahasiswa TI",
    });
    expect(hasil?.nim).toBe("230101001");
    expect(hasil?.bio).toBe("Mahasiswa TI");
  });

  it("menghapus foto bila image diisi null", async () => {
    mock.limit.mockResolvedValue([pengguna]);

    await profileModel.update("user-1", { image: null });

    expect(mock.set).toHaveBeenCalledWith({ image: null });
  });

  it("tidak menyimpan kunci selain name dan image ke tabel users", async () => {
    mock.limit.mockResolvedValue([pengguna]);

    // Meniru controller yang keliru meneruskan objek berisi kunci tambahan.
    const masukan = { name: "Fadlan", isSuperadmin: true, email: "lain@example.com" };
    await profileModel.update("user-1", masukan);

    expect(mock.set).toHaveBeenCalledWith({ name: "Fadlan" });
  });

  it("tidak menjalankan UPDATE bila tidak ada yang diubah", async () => {
    mock.limit.mockResolvedValue([pengguna]);

    const hasil = await profileModel.update("user-1", {});

    expect(mock.transaction).not.toHaveBeenCalled();
    expect(mock.update).not.toHaveBeenCalled();
    expect(mock.insert).not.toHaveBeenCalled();
    expect(hasil).toEqual(pengguna);
  });

  it("menjalankan perubahan users dan user_profiles dalam satu transaksi serta membatalkan bila detail gagal", async () => {
    mock.limit.mockResolvedValueOnce([pengguna]);
    mock.onDuplicateKeyUpdate.mockRejectedValueOnce(new Error("gagal simpan user_profiles"));

    await expect(
      profileModel.update("user-1", {
        name: "Nama Baru",
        nim: "230101001",
      }),
    ).rejects.toThrow("gagal simpan user_profiles");

    expect(mock.transaction).toHaveBeenCalledTimes(1);
    expect(mock.update).toHaveBeenCalledTimes(1);
    expect(mock.insert).toHaveBeenCalledTimes(1);
  });

  it("menolak masukan nama, nim, atau bio di luar batas sebelum menyentuh database", async () => {
    await expect(profileModel.update("user-1", { name: "ab" })).rejects.toMatchObject({
      status: 400,
    });
    await expect(profileModel.update("user-1", { nim: "1".repeat(41) })).rejects.toMatchObject({
      status: 400,
    });
    await expect(profileModel.update("user-1", { bio: "b".repeat(281) })).rejects.toMatchObject({
      status: 400,
    });

    expect(mock.transaction).not.toHaveBeenCalled();
    expect(mock.select).not.toHaveBeenCalled();
  });
});
