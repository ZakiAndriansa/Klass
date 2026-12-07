import "server-only";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { materialModel } from "./material";
import {
  readResult,
  countResult,
  writeResult,
  query,
  resetMysqlMock,
  queueResults,
  executedSql,
  sampleTime,
} from "./testing/mysql";

vi.mock("mysql2/promise", async () => (await import("./testing/mysql")).driver);
vi.mock("@/env", () => ({ env: { DATABASE_URL: "mysql://localhost/klass_test" } }));

const link = "https://example.test/materi";
const barisMateri = [
  "materi",
  "subkelas",
  "pj",
  "Bab 1",
  null,
  link,
  null,
  null,
  null,
  sampleTime,
  sampleTime,
];

const kelasAktif = readResult(["active"]);

describe("materialModel", () => {
  beforeEach(resetMysqlMock);

  it("tidak membaca isi foto saat mengambil daftar materi", async () => {
    queueResults(countResult(1), readResult(barisMateri));

    await materialModel.listBySubclass("subkelas", { page: 1, limit: 10 });

    expect(executedSql().some((sql) => sql.includes("`file_data`"))).toBe(false);
  });

  it("menyimpan isi foto beserta jenisnya", async () => {
    queueResults(writeResult, kelasAktif, writeResult);
    query.mockImplementationOnce(async (_, [, id]) => readResult([id, ...barisMateri.slice(1)]));
    queueResults(writeResult);

    await materialModel.create({
      subclassId: "subkelas",
      uploadedBy: "pj",
      title: "Foto papan",
      fileName: "papan.png",
      fileSize: 3,
      fileType: "image/png",
      fileData: Buffer.from("png"),
    });

    expect(executedSql()[2]).toContain("`file_data`");
    expect(query.mock.calls[2][1]).toContainEqual(Buffer.from("png"));
  });

  it("mengembalikan isi foto, atau null untuk materi tautan", async () => {
    queueResults(readResult([Buffer.from("png"), "image/png", "papan.png", 3]));
    await expect(materialModel.findPhoto("subkelas", "materi")).resolves.toMatchObject({
      fileType: "image/png",
      fileName: "papan.png",
    });

    queueResults(readResult([null, null, null, null]));
    await expect(materialModel.findPhoto("subkelas", "materi")).resolves.toBeNull();
  });

  it("menyimpan materi berupa tautan dan membaca baris hasilnya", async () => {
    queueResults(writeResult, kelasAktif, writeResult);
    query.mockImplementationOnce(async (_, [, id]) => readResult([id, ...barisMateri.slice(1)]));
    queueResults(writeResult);

    const materi = await materialModel.create({
      subclassId: "subkelas",
      uploadedBy: "pj",
      title: "Bab 1",
      linkUrl: link,
    });

    expect(materi).toMatchObject({ subclassId: "subkelas", title: "Bab 1", linkUrl: link });
    expect(query.mock.calls[2][1][0]).toBe(materi?.id);
    expect(executedSql().at(-1)).toBe("commit");
  });

  it("mengambil daftar materi dari subkelas dalam kelas terkait", async () => {
    queueResults(countResult(1), readResult(barisMateri));

    await expect(materialModel.listByClass("kelas", { page: 1, limit: 10 })).resolves.toMatchObject(
      { rows: [{ id: "materi" }], total: 1 },
    );
    expect(executedSql().every((sql) => sql.includes("select `id` from `subclasses`"))).toBe(true);
  });

  it("mengembalikan null untuk materi di luar subkelas yang diminta", async () => {
    queueResults(readResult());

    await expect(materialModel.findById("subkelas-lain", "materi")).resolves.toBeNull();
    expect(query.mock.calls[0][1]).toEqual(["subkelas-lain", "materi", 1]);
  });

  it("membatalkan perubahan jika tautan satu-satunya dihapus", async () => {
    queueResults(writeResult, kelasAktif, readResult(barisMateri), writeResult);

    await expect(
      materialModel.update("subkelas", "materi", { linkUrl: null }),
    ).rejects.toMatchObject({
      status: 400,
      message: "Materi harus memiliki file atau tautan.",
    });
    expect(executedSql().at(-1)).toBe("rollback");
  });

  it("menolak menambah materi bila kelas sudah diarsipkan saat transaksi berjalan", async () => {
    queueResults(writeResult, readResult(["archived"]), writeResult);

    await expect(
      materialModel.create({
        subclassId: "subkelas",
        uploadedBy: "pj",
        title: "Bab 1",
        linkUrl: link,
      }),
    ).rejects.toMatchObject({ status: 409 });
    expect(executedSql()[1]).toContain("for share");
    expect(executedSql().some((sql) => sql.startsWith("insert"))).toBe(false);
    expect(executedSql().at(-1)).toBe("rollback");
  });

  it("mengembalikan null bila subkelasnya sudah dihapus saat materi ditambahkan", async () => {
    queueResults(writeResult, readResult(), writeResult);

    await expect(
      materialModel.create({
        subclassId: "subkelas",
        uploadedBy: "pj",
        title: "Bab 1",
        linkUrl: link,
      }),
    ).resolves.toBeNull();
  });

  it("menghapus materi di dalam transaksi yang mengunci subkelasnya", async () => {
    queueResults(writeResult, kelasAktif, writeResult, writeResult);

    await expect(materialModel.remove("subkelas", "materi")).resolves.toBe(true);
    expect(executedSql()[2]).toContain("delete from `materials`");
  });
});
