import "server-only";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { posterModel } from "./poster";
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

describe("posterModel", () => {
  beforeEach(resetMysqlMock);

  it("menampilkan hanya poster aktif dengan urutan tampilan dan total", async () => {
    queueResults(
      countResult(1),
      readResult([
        "poster",
        "Selamat Datang",
        "https://example.test/poster",
        1,
        2,
        sampleTime,
        sampleTime,
      ]),
    );

    await expect(posterModel.listActive({ page: 1, limit: 10 })).resolves.toMatchObject({
      rows: [{ id: "poster", isActive: true, sortOrder: 2 }],
      total: 1,
    });
    expect(executedSql()[1]).toContain("`posters`.`is_active` = ?");
    expect(executedSql()[1]).toContain("order by `posters`.`sort_order` asc");
  });

  it("mengubah semua posisi dalam satu transaksi", async () => {
    queueResults(writeResult, readResult(["satu"], ["dua"]), writeResult, writeResult, writeResult);

    await expect(
      posterModel.reorder([
        { id: "satu", sortOrder: 2 },
        { id: "dua", sortOrder: 1 },
      ]),
    ).resolves.toBe(true);
    // Semua urutan diubah dengan satu UPDATE.
    expect(executedSql().filter((sql) => sql.startsWith("update"))).toHaveLength(1);
    expect(executedSql()[2]).toContain("case `posters`.`id` when ? then ? when ? then ? end");
    expect(query.mock.calls[2][1]).toEqual(["satu", 2, "dua", 1, "satu", "dua"]);
    expect(executedSql().at(-1)).toBe("commit");
  });

  it("mengembalikan false tanpa menulis jika ada poster yang tidak ditemukan", async () => {
    queueResults(writeResult, readResult(["satu"]), writeResult);

    await expect(
      posterModel.reorder([
        { id: "satu", sortOrder: 2 },
        { id: "hilang", sortOrder: 1 },
      ]),
    ).resolves.toBe(false);
    expect(query).toHaveBeenCalledTimes(3);
  });

  it("menolak ID berulang sebelum membuka transaksi", async () => {
    await expect(
      posterModel.reorder([
        { id: "satu", sortOrder: 1 },
        { id: "satu", sortOrder: 2 },
      ]),
    ).rejects.toMatchObject({ status: 400 });
    expect(query).not.toHaveBeenCalled();
  });

  it("membatalkan transaksi jika penulisan urutan gagal", async () => {
    queueResults(writeResult, readResult(["satu"], ["dua"]), new Error("gagal"), writeResult);

    await expect(
      posterModel.reorder([
        { id: "satu", sortOrder: 2 },
        { id: "dua", sortOrder: 1 },
      ]),
    ).rejects.toThrow();
    expect(executedSql().at(-1)).toBe("rollback");
  });
});
