import "server-only";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ValidationError } from "@/server/http/errors";

import { classModel } from "./class";
import {
  getConnection,
  countResult,
  executedSql,
  queueResults,
  readResult,
  writeResult,
  query,
  release,
  resetMysqlMock,
  sampleTime,
} from "./testing/mysql";

// Drizzle tetap membangun SQL dan memetakan hasil. Hanya driver MySQL yang ditiru.
vi.mock("mysql2/promise", async () => (await import("./testing/mysql")).driver);
vi.mock("@/env", () => ({ env: { DATABASE_URL: "mysql://localhost/klass_test" } }));

const idKelas = "db7c8c93-3b38-4ab2-9997-f13d98a80580";
const dataKelas = { name: "Informatika A", createdBy: "pengguna-pengaju" };

function barisDariMySQL(id: string) {
  return [
    id,
    dataKelas.name,
    dataKelas.createdBy,
    "pending",
    null,
    1,
    null,
    null,
    null,
    sampleTime,
    sampleTime,
  ];
}

describe("classModel", () => {
  beforeEach(resetMysqlMock);

  it("mencari kelas berdasarkan ID dan mengembalikan data kelas", async () => {
    query.mockResolvedValueOnce([[barisDariMySQL(idKelas)], []]);

    await expect(classModel.findById(idKelas)).resolves.toMatchObject({
      id: idKelas,
      ...dataKelas,
    });
    expect(query).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ sql: expect.stringContaining("where `classes`.`id` = ?") }),
      [idKelas, 1],
    );
  });

  it("mengembalikan null bila ID kelas tidak ditemukan", async () => {
    query.mockResolvedValueOnce([[], []]);

    await expect(classModel.findById(idKelas)).resolves.toBeNull();
  });

  it("menyimpan kelas, membaca ID yang dibuat Drizzle, lalu mengembalikan baris lengkap", async () => {
    query
      .mockResolvedValueOnce(writeResult) // BEGIN
      .mockResolvedValueOnce(writeResult) // INSERT
      .mockImplementationOnce(async (_, [id]) => [[barisDariMySQL(String(id))], []])
      .mockResolvedValueOnce(writeResult); // COMMIT

    const kelas = await classModel.create(dataKelas);

    expect(kelas).toEqual({
      id: expect.stringMatching(/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/),
      ...dataKelas,
      status: "pending",
      rejectionReason: null,
      isListed: true,
      inviteCode: null,
      memberLimit: null,
      style: null,
      createdAt: new Date("2026-11-19T03:00:00Z"),
      updatedAt: new Date("2026-11-19T03:00:00Z"),
    });
    expect(query).toHaveBeenNthCalledWith(1, expect.objectContaining({ sql: "begin" }), []);
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ sql: expect.stringContaining("insert into `classes`") }),
      [
        kelas.id,
        dataKelas.name,
        dataKelas.createdBy,
        expect.stringMatching(/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/),
      ],
    );
    expect(query).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({ sql: expect.stringContaining("where `classes`.`id` = ?") }),
      [kelas.id, 1],
    );
    expect(query).toHaveBeenNthCalledWith(4, expect.objectContaining({ sql: "commit" }), []);
    expect(getConnection).toHaveBeenCalledTimes(1);
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("membatalkan penyimpanan bila kelas yang baru dibuat tidak bisa ditemukan", async () => {
    query
      .mockResolvedValueOnce(writeResult)
      .mockResolvedValueOnce(writeResult)
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce(writeResult);

    await expect(classModel.create(dataKelas)).rejects.toThrow(
      "Kelas yang baru dibuat tidak ditemukan.",
    );
    expect(query).toHaveBeenLastCalledWith(expect.objectContaining({ sql: "rollback" }), []);
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("membatasi daftar publik pada kelas aktif yang terdaftar", async () => {
    query.mockResolvedValueOnce(countResult(1));
    query.mockResolvedValueOnce([[["kelas", "Dasar 100%", null]], []]);

    await expect(classModel.listPublic({ page: 1, limit: 10 }, "100%")).resolves.toEqual({
      rows: [{ id: "kelas", name: "Dasar 100%", style: null }],
      total: 1,
    });
    expect(query.mock.calls[1][1]).toEqual(["active", true, "%100!%%", 10]);
  });

  it.each([
    { page: -1, limit: 20 },
    { page: 0, limit: 20 },
    { page: 1.5, limit: 20 },
    { page: Number.NaN, limit: 20 },
    { page: 1, limit: 0 },
    { page: 1, limit: 2.5 },
    { page: 1, limit: 101 },
    { page: Number.MAX_SAFE_INTEGER, limit: 100 },
  ])("menolak pagination $page/$limit sebelum menjalankan SQL", async (halaman) => {
    await expect(classModel.listPublic(halaman)).rejects.toThrow(ValidationError);
    expect(query).not.toHaveBeenCalled();
  });

  it("mengembalikan halaman kosong tanpa SELECT baris saat offset melebihi total", async () => {
    query.mockResolvedValueOnce(countResult(3));

    await expect(
      classModel.listPublic({ page: Number.MAX_SAFE_INTEGER, limit: 1 }),
    ).resolves.toEqual({ rows: [], total: 3 });
    expect(query).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ sql: expect.stringContaining("count(") }),
      ["active", true],
    );
  });

  it("menerima batas 100 baris sesuai kontrak API", async () => {
    query.mockResolvedValueOnce(countResult(1));
    query.mockResolvedValueOnce([[["kelas", "Kelas A", null]], []]);

    await expect(classModel.listPublic({ page: 1, limit: 100 })).resolves.toMatchObject({
      total: 1,
    });
    expect(query.mock.calls[1][1]).toEqual(["active", true, 100]);
  });

  it("menjadikan pengaju admin sebelum mengaktifkan kelas", async () => {
    const pending = barisDariMySQL(idKelas);
    const aktif = [...pending];
    aktif[3] = "active";
    query
      .mockResolvedValueOnce(writeResult)
      .mockResolvedValueOnce([[pending], []])
      .mockResolvedValueOnce(writeResult)
      .mockResolvedValueOnce(writeResult)
      .mockResolvedValueOnce([[aktif], []])
      .mockResolvedValueOnce(writeResult);

    await expect(classModel.approveRequest(idKelas)).resolves.toMatchObject({ status: "active" });
    expect(query.mock.calls[2][1]).toEqual([idKelas, dataKelas.createdBy, "admin", "admin"]);
    expect(query).toHaveBeenLastCalledWith(expect.objectContaining({ sql: "commit" }), []);
  });

  it("mengembalikan null jika pengajuan yang hendak ditolak tidak ada", async () => {
    query
      .mockResolvedValueOnce(writeResult)
      .mockResolvedValueOnce([[], []])
      .mockResolvedValueOnce(writeResult);

    await expect(classModel.rejectRequest(idKelas)).resolves.toBeNull();
    expect(query).toHaveBeenCalledTimes(3);
  });

  it("menyimpan alasan penolakan bersama status rejected", async () => {
    const alasan = "Nama kelas tidak sesuai mata kuliah.";

    // data kelas setelah ditolak (status sama alasan udah keisi)
    const ditolak = barisDariMySQL(idKelas);
    ditolak[3] = "rejected";
    ditolak[4] = alasan;

    query
      .mockResolvedValueOnce(writeResult) // begin
      .mockResolvedValueOnce([[barisDariMySQL(idKelas)], []]) // ambil kelas yang masih pending
      .mockResolvedValueOnce(writeResult) // update
      .mockResolvedValueOnce([[ditolak], []]) // ambil kelas yang udah ditolak
      .mockResolvedValueOnce(writeResult); // commit

    const hasil = await classModel.rejectRequest(idKelas, alasan);

    expect(hasil).toMatchObject({ status: "rejected", rejectionReason: alasan });
    // cek isi update nya: status, alasan, terus id kelas
    expect(query.mock.calls[2][1]).toEqual(["rejected", alasan, null, idKelas]);
  });

  it("mengosongkan alasan penolakan bila tidak diisi", async () => {
    query
      .mockResolvedValueOnce(writeResult)
      .mockResolvedValueOnce([[barisDariMySQL(idKelas)], []])
      .mockResolvedValueOnce(writeResult)
      .mockResolvedValueOnce([[barisDariMySQL(idKelas)], []])
      .mockResolvedValueOnce(writeResult);

    await classModel.rejectRequest(idKelas);

    // kalau alasannya gak dikirim, yang disimpen null
    expect(query.mock.calls[2][1]).toEqual(["rejected", null, null, idKelas]);
  });

  it("menolak alasan penolakan lebih dari 500 karakter sebelum menjalankan SQL", async () => {
    const alasanKepanjangan = "a".repeat(501);

    await expect(classModel.rejectRequest(idKelas, alasanKepanjangan)).rejects.toMatchObject({
      status: 400,
      message: "Alasan penolakan maksimal 500 karakter.",
    });
    // harusnya langsung error, jadi database gak dipanggil sama sekali
    expect(query).not.toHaveBeenCalled();
  });

  it("menolak persetujuan ulang tanpa menulis perubahan peran", async () => {
    const aktif = barisDariMySQL(idKelas);
    aktif[3] = "active";
    query
      .mockResolvedValueOnce(writeResult)
      .mockResolvedValueOnce([[aktif], []])
      .mockResolvedValueOnce(writeResult);

    await expect(classModel.approveRequest(idKelas)).rejects.toThrow("sudah diputuskan");
    expect(query).toHaveBeenCalledTimes(3);
    expect(query).toHaveBeenLastCalledWith(expect.objectContaining({ sql: "rollback" }), []);
  });

  it("membatalkan penetapan pengaju sebagai admin jika aktivasi gagal", async () => {
    query
      .mockResolvedValueOnce(writeResult)
      .mockResolvedValueOnce([[barisDariMySQL(idKelas)], []])
      .mockResolvedValueOnce(writeResult)
      .mockRejectedValueOnce(new Error("aktivasi gagal"))
      .mockResolvedValueOnce(writeResult);

    await expect(classModel.approveRequest(idKelas)).rejects.toHaveProperty(
      "cause.message",
      "aktivasi gagal",
    );
    expect(query).toHaveBeenLastCalledWith(expect.objectContaining({ sql: "rollback" }), []);
  });

  it("membuat kode baru saat kelas lama tanpa kode dijadikan tidak terdaftar", async () => {
    query
      .mockResolvedValueOnce(writeResult)
      .mockResolvedValueOnce([[barisDariMySQL(idKelas)], []])
      .mockResolvedValueOnce(writeResult)
      .mockResolvedValueOnce([[barisDariMySQL(idKelas)], []])
      .mockResolvedValueOnce(writeResult);

    await classModel.updateSettings(idKelas, { isListed: false });
    expect(query.mock.calls[2][1]).toEqual([
      false,
      expect.stringMatching(/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/),
      idKelas,
    ]);
  });

  it("tidak mengganti kode yang sudah ada saat hanya mengubah nama", async () => {
    const berkode = barisDariMySQL(idKelas);
    berkode[6] = "K7QM-4XPT";
    query
      .mockResolvedValueOnce(writeResult)
      .mockResolvedValueOnce([[berkode], []])
      .mockResolvedValueOnce(writeResult)
      .mockResolvedValueOnce([[berkode], []])
      .mockResolvedValueOnce(writeResult);

    await classModel.updateSettings(idKelas, { name: "Informatika B" });
    expect(query.mock.calls[2][0].sql).not.toContain("invite_code");
  });

  it("membuat kode undangan baru saat diminta", async () => {
    query
      .mockResolvedValueOnce(writeResult)
      .mockResolvedValueOnce([[barisDariMySQL(idKelas)], []])
      .mockResolvedValueOnce(writeResult)
      .mockResolvedValueOnce([[barisDariMySQL(idKelas)], []])
      .mockResolvedValueOnce(writeResult);

    await classModel.updateSettings(idKelas, { regenerateInviteCode: true });
    expect(query.mock.calls[2][0].sql).toContain("`invite_code` = ?");
    expect(query.mock.calls[2][1]).toEqual([
      expect.stringMatching(/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/),
      idKelas,
    ]);
  });

  it("menolak mengubah pengaturan bila kelas sudah diarsipkan saat transaksi berjalan", async () => {
    const arsip = barisDariMySQL(idKelas);
    arsip[3] = "archived";
    queueResults(writeResult, readResult(arsip), writeResult);

    await expect(classModel.updateSettings(idKelas, { name: "Baru" })).rejects.toMatchObject({
      status: 409,
    });
    expect(executedSql().some((sql) => sql.startsWith("update"))).toBe(false);
  });

  it("tetap boleh mengosongkan tema kelas yang diarsipkan bila allowArchived", async () => {
    const arsip = barisDariMySQL(idKelas);
    arsip[3] = "archived";
    queueResults(writeResult, readResult(arsip), writeResult, readResult(arsip), writeResult);

    await expect(
      classModel.updateSettings(idKelas, { style: null }, { allowArchived: true }),
    ).resolves.toMatchObject({ status: "archived" });
  });

  it("membuat pengajuan privat dengan kode buatan server dan batas anggota", async () => {
    const privat = barisDariMySQL(idKelas);
    privat[5] = 0;
    privat[6] = "K7QM-4XPT";
    privat[7] = 20;
    query
      .mockResolvedValueOnce(writeResult)
      .mockResolvedValueOnce(writeResult)
      .mockResolvedValueOnce([[privat], []])
      .mockResolvedValueOnce(writeResult);

    const opsi = { isListed: false, memberLimit: 20 };
    await expect(classModel.create({ ...dataKelas, ...opsi })).resolves.toMatchObject(opsi);
    expect(query.mock.calls[1][1]).toEqual([
      expect.any(String),
      dataKelas.name,
      dataKelas.createdBy,
      false,
      expect.stringMatching(/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/),
      20,
    ]);
  });

  it("mengulang dengan kode lain bila kode acak kebetulan sudah dipakai", async () => {
    const duplikat = Object.assign(new Error("duplicate"), { code: "ER_DUP_ENTRY" });
    query
      .mockResolvedValueOnce(writeResult)
      .mockRejectedValueOnce(duplikat)
      .mockResolvedValueOnce(writeResult)
      .mockImplementationOnce(async (_, [id]) => [[barisDariMySQL(String(id))], []])
      .mockResolvedValueOnce(writeResult);

    await expect(classModel.create(dataKelas)).resolves.toMatchObject({ name: dataKelas.name });
    expect(query.mock.calls[1][1][3]).not.toBe(query.mock.calls[2][1][3]);
  });

  it("menyerah setelah lima kali kode bentrok", async () => {
    const duplikat = Object.assign(new Error("duplicate"), { code: "ER_DUP_ENTRY" });
    query.mockResolvedValueOnce(writeResult);
    for (let i = 0; i < 5; i++) query.mockRejectedValueOnce(duplikat);
    query.mockResolvedValueOnce(writeResult);

    await expect(classModel.create(dataKelas)).rejects.toBeDefined();
    expect(query).toHaveBeenLastCalledWith(expect.objectContaining({ sql: "rollback" }), []);
  });

  it("mengarsipkan kelas aktif di dalam kunci kelas", async () => {
    const aktif = barisDariMySQL(idKelas);
    aktif[3] = "active";
    const arsip = barisDariMySQL(idKelas);
    arsip[3] = "archived";
    query
      .mockResolvedValueOnce(writeResult)
      .mockResolvedValueOnce([[aktif], []])
      .mockResolvedValueOnce(writeResult)
      .mockResolvedValueOnce([[arsip], []])
      .mockResolvedValueOnce(writeResult);

    await expect(classModel.archive(idKelas)).resolves.toMatchObject({ status: "archived" });
    expect(query.mock.calls[1][0].sql).toContain("for update");
    expect(query.mock.calls[2][1]).toEqual(["archived", idKelas]);
  });

  it("menolak mengarsipkan kelas yang tidak aktif", async () => {
    query
      .mockResolvedValueOnce(writeResult)
      .mockResolvedValueOnce([[barisDariMySQL(idKelas)], []])
      .mockResolvedValueOnce(writeResult);

    await expect(classModel.archive(idKelas)).rejects.toMatchObject({ status: 409 });
  });

  it("menghapus foto materi bertahap sebelum menghapus kelas", async () => {
    const penuh = [{ affectedRows: 20, insertId: 0 }, []];
    const sisa = [{ affectedRows: 3, insertId: 0 }, []];
    query
      .mockResolvedValueOnce(penuh)
      .mockResolvedValueOnce(sisa)
      .mockResolvedValueOnce([{ affectedRows: 1, insertId: 0 }, []]);

    await expect(classModel.deletePermanently(idKelas)).resolves.toBe(true);
    expect(query.mock.calls[0][0].sql).toContain("delete from `materials`");
    expect(query.mock.calls[0][0].sql).toContain("limit ?");
    expect(query.mock.calls[1][0].sql).toContain("delete from `materials`");
    expect(query.mock.calls[2][0].sql).toContain("delete from `classes`");
    expect(query).toHaveBeenCalledTimes(3);
  });

  it("membatalkan pengajuan pending milik sendiri", async () => {
    query
      .mockResolvedValueOnce(writeResult)
      .mockResolvedValueOnce([[barisDariMySQL(idKelas)], []])
      .mockResolvedValueOnce(writeResult)
      .mockResolvedValueOnce(writeResult);

    await expect(classModel.cancelRequest(idKelas, dataKelas.createdBy)).resolves.toBe(true);
    expect(query.mock.calls[2][0].sql).toContain("delete from `classes`");
  });

  it("menjawab false untuk pengajuan milik orang lain tanpa menghapus", async () => {
    query
      .mockResolvedValueOnce(writeResult)
      .mockResolvedValueOnce([[barisDariMySQL(idKelas)], []])
      .mockResolvedValueOnce(writeResult);

    await expect(classModel.cancelRequest(idKelas, "orang-lain")).resolves.toBe(false);
    expect(query).toHaveBeenCalledTimes(3);
  });

  it("menolak membatalkan pengajuan yang sudah diputuskan", async () => {
    const aktif = barisDariMySQL(idKelas);
    aktif[3] = "active";
    query
      .mockResolvedValueOnce(writeResult)
      .mockResolvedValueOnce([[aktif], []])
      .mockResolvedValueOnce(writeResult);

    await expect(classModel.cancelRequest(idKelas, dataKelas.createdBy)).rejects.toMatchObject({
      status: 409,
    });
  });

  it.each([0, -5, 10_001, 2.5])(
    "menolak memberLimit tidak valid (%s) pada create dan updateSettings sebelum SQL",
    async (memberLimit) => {
      await expect(classModel.create({ ...dataKelas, memberLimit })).rejects.toThrow(
        ValidationError,
      );
      await expect(classModel.updateSettings(idKelas, { memberLimit })).rejects.toThrow(
        ValidationError,
      );
      expect(query).not.toHaveBeenCalled();
    },
  );
});
