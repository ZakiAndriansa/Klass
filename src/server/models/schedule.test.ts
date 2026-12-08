import "server-only";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ValidationError } from "@/server/http/errors";

import { scheduleModel } from "./schedule";
import {
  readResult,
  countResult,
  writeResult,
  query,
  resetMysqlMock,
  queueResults,
  executedSql,
  noChange,
  sampleTime,
} from "./testing/mysql";

vi.mock("mysql2/promise", async () => (await import("./testing/mysql")).driver);
vi.mock("@/env", () => ({ env: { DATABASE_URL: "mysql://localhost/klass_test" } }));

// Urutan kolom: id, subclass_id, weekday, date, start_time, end_time, status, note, created_at, updated_at.
const jadwal = [
  "jadwal",
  "subkelas",
  2,
  null,
  "08:00:00",
  "09:30:00",
  "offline",
  null,
  sampleTime,
  sampleTime,
];

const kelasAktif = readResult(["active"]);

describe("scheduleModel", () => {
  beforeEach(resetMysqlMock);

  it("menampilkan jadwal berurutan menurut hari dan jam mulai", async () => {
    queueResults(countResult(3), readResult(jadwal));

    await expect(scheduleModel.listByClass("kelas", { page: 1, limit: 10 })).resolves.toMatchObject(
      { rows: [{ weekday: 2, startTime: "08:00:00" }], total: 3 },
    );
    expect(executedSql()[1]).toContain(
      "order by `schedules`.`weekday` asc, `schedules`.`start_time` asc",
    );
  });

  it("mengubah jam tanpa mengganti hari dan mengembalikan baris yang sudah diubah", async () => {
    const sebelum = [...jadwal];
    sebelum[5] = "09:00:00";
    queueResults(
      writeResult,
      kelasAktif,
      readResult(sebelum),
      writeResult,
      readResult(jadwal),
      writeResult,
    );

    await expect(
      scheduleModel.update("subkelas", "jadwal", { endTime: "09:30:00" }),
    ).resolves.toMatchObject({ id: "jadwal", weekday: 2, endTime: "09:30:00" });
    expect(executedSql()[1]).toContain("for share");
    expect(executedSql()[2]).toContain("for update");
    expect(query.mock.calls[3][1]).toEqual(["09:30:00", "subkelas", "jadwal"]);
  });

  it.each([
    ["08:00", "08:00:00"],
    ["22:00", "06:00"],
    ["08:00", "24:00"],
    ["08:70", "09:00"],
  ])("menolak jadwal %s hingga %s sebelum menulis ke database", async (startTime, endTime) => {
    await expect(
      scheduleModel.create({ subclassId: "subkelas", weekday: 2, startTime, endTime }),
    ).rejects.toThrow(ValidationError);
    expect(query).not.toHaveBeenCalled();
  });

  it("menggunakan jam yang tersimpan ketika perubahan hanya berisi jam mulai", async () => {
    queueResults(writeResult, kelasAktif, readResult(jadwal), writeResult);

    await expect(
      scheduleModel.update("subkelas", "jadwal", { startTime: "10:00" }),
    ).rejects.toThrow("Jam selesai harus setelah jam mulai");
    expect(executedSql()).toEqual([
      "begin",
      expect.stringContaining("for share"),
      expect.stringContaining("for update"),
      "rollback",
    ]);
  });

  it("memvalidasi jam selesai baru terhadap jam mulai yang tersimpan", async () => {
    queueResults(writeResult, kelasAktif, readResult(jadwal), writeResult);

    await expect(scheduleModel.update("subkelas", "jadwal", { endTime: "07:00" })).rejects.toThrow(
      ValidationError,
    );
    expect(executedSql().at(-1)).toBe("rollback");
  });

  it("mengembalikan false jika jadwal yang akan dihapus tidak ada di subkelas", async () => {
    queueResults(writeResult, kelasAktif, noChange, writeResult);

    await expect(scheduleModel.remove("subkelas-lain", "jadwal")).resolves.toBe(false);
    expect(query.mock.calls[2][1]).toEqual(["subkelas-lain", "jadwal"]);
  });

  it("melakukan rollback bila penulisan jadwal gagal", async () => {
    queueResults(writeResult, kelasAktif, new Error("subkelas tidak ada"), writeResult);

    await expect(
      scheduleModel.create({
        subclassId: "subkelas",
        weekday: 2,
        startTime: "08:00",
        endTime: "09:00",
      }),
    ).rejects.toHaveProperty("cause.message", "subkelas tidak ada");
    expect(executedSql().at(-1)).toBe("rollback");
  });

  it.each([0, 8, 9, 2.5])("menolak hari %s sebagai salah masukan (400)", async (weekday) => {
    await expect(
      scheduleModel.create({
        subclassId: "subkelas",
        weekday,
        startTime: "08:00",
        endTime: "09:00",
      }),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(scheduleModel.update("subkelas", "jadwal", { weekday })).rejects.toBeInstanceOf(
      ValidationError,
    );
    // Ditolak sebelum database disentuh.
    expect(query).not.toHaveBeenCalled();
  });

  it("menolak mengubah jadwal bila kelas sudah diarsipkan saat transaksi berjalan", async () => {
    queueResults(writeResult, readResult(["archived"]), writeResult);

    await expect(scheduleModel.update("subkelas", "jadwal", { weekday: 3 })).rejects.toMatchObject({
      status: 409,
    });
    expect(executedSql().at(-1)).toBe("rollback");
  });
});

describe("scheduleModel - jadwal satu tanggal dan pengecualian", () => {
  beforeEach(resetMysqlMock);

  // Jadwal satu tanggal: Selasa 8 Desember 2026.
  const jadwalSatuTanggal = [...jadwal];
  jadwalSatuTanggal[3] = "2026-12-08";

  // Pengecualian yang tersimpan: pertemuan Selasa 8 Desember dipindah ke Rabu 9 Desember.
  const pengecualian = [
    "pgc-1",
    "jadwal",
    "2026-12-08",
    0,
    "2026-12-09",
    "13:00:00",
    "15:00:00",
    "offline",
    null,
    sampleTime,
    sampleTime,
  ];

  it("menolak pengecualian untuk jadwal satu tanggal", async () => {
    queueResults(writeResult, kelasAktif, readResult(jadwalSatuTanggal), writeResult);

    await expect(
      scheduleModel.upsertException("subkelas", "jadwal", "2026-12-08", { cancelled: true }),
    ).rejects.toThrow("Pengecualian hanya untuk jadwal mingguan");
    expect(executedSql().at(-1)).toBe("rollback");
  });

  it("menolak tanggal pertemuan yang harinya bukan hari jadwal", async () => {
    queueResults(writeResult, kelasAktif, readResult(jadwal), writeResult);

    // Jadwal hari Selasa, 7 Desember 2026 hari Senin.
    await expect(
      scheduleModel.upsertException("subkelas", "jadwal", "2026-12-07", { cancelled: true }),
    ).rejects.toThrow("harinya berbeda");
    expect(executedSql().at(-1)).toBe("rollback");
  });

  it("memindah satu pertemuan dengan status dan catatan dari jadwalnya bila tidak dikirim", async () => {
    queueResults(
      writeResult,
      kelasAktif,
      readResult(jadwal),
      writeResult,
      readResult(pengecualian),
      writeResult,
    );

    await expect(
      scheduleModel.upsertException("subkelas", "jadwal", "2026-12-08", {
        cancelled: false,
        date: "2026-12-09",
        startTime: "13:00",
        endTime: "15:00",
      }),
    ).resolves.toMatchObject({ originalDate: "2026-12-08", date: "2026-12-09", cancelled: false });

    const [perintahSimpan, isiSimpan] = query.mock.calls[3];
    expect(perintahSimpan.sql).toContain("on duplicate key update");
    expect(isiSimpan).toEqual(expect.arrayContaining(["2026-12-08", "2026-12-09", "offline"]));
    expect(executedSql().at(-1)).toBe("commit");
  });

  it("menolak mengubah jadwal mingguan menjadi jadwal satu tanggal", async () => {
    queueResults(writeResult, kelasAktif, readResult(jadwal), writeResult);

    await expect(
      scheduleModel.update("subkelas", "jadwal", { date: "2026-12-08" }),
    ).rejects.toThrow("Jadwal mingguan tidak bisa diubah menjadi jadwal satu tanggal");
  });

  it("menghapus pengecualian lama saat hari jadwal mingguan diganti", async () => {
    const sesudah = [...jadwal];
    sesudah[2] = 3;
    queueResults(
      writeResult,
      kelasAktif,
      readResult(jadwal),
      writeResult,
      writeResult,
      readResult(sesudah),
      writeResult,
    );

    await expect(scheduleModel.update("subkelas", "jadwal", { weekday: 3 })).resolves.toMatchObject(
      { weekday: 3 },
    );
    expect(executedSql()[3]).toContain("delete from `schedule_exceptions`");
  });

  it("mengisi hari dari tanggal baru saat jadwal satu tanggal dipindah", async () => {
    queueResults(
      writeResult,
      kelasAktif,
      readResult(jadwalSatuTanggal),
      writeResult,
      readResult(jadwalSatuTanggal),
      writeResult,
    );

    await scheduleModel.update("subkelas", "jadwal", { date: "2026-12-10" });
    // 10 Desember 2026 hari Kamis (4).
    expect(query.mock.calls[3][1]).toEqual(expect.arrayContaining([4, "2026-12-10"]));
    expect(executedSql().join(" ")).not.toContain("schedule_exceptions");
  });

  it("mengembalikan null bila subkelas yang diminta kalender tidak ada di kelas", async () => {
    queueResults(readResult());

    await expect(
      scheduleModel.listCalendar("kelas", "2026-12-07", "2026-12-13", "subkelas-lain"),
    ).resolves.toBeNull();
  });
});
