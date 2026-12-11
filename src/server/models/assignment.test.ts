import "server-only";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { assignmentModel } from "./assignment";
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

const dueAt = new Date("2026-11-25T12:00:00Z");
const remindAt = new Date("2026-11-24T12:00:00Z");
const data = { subclassId: "subkelas", title: "Makalah", createdBy: "pj", dueAt };
const barisTugas = [
  "tugas",
  "subkelas",
  "Makalah",
  null,
  "pj",
  "2026-11-25 12:00:00",
  sampleTime,
  sampleTime,
];

const kelasAktif = readResult(["active"]);

describe("assignmentModel", () => {
  beforeEach(resetMysqlMock);

  it("menyimpan tugas dan pengingat dalam transaksi yang sama", async () => {
    queueResults(writeResult, kelasAktif, writeResult, writeResult);
    query.mockImplementationOnce(async (_, [id]) => readResult([id, ...barisTugas.slice(1)]));
    queueResults(writeResult);

    const tugas = await assignmentModel.create(data, [remindAt, remindAt]);

    expect(tugas).toMatchObject({ title: "Makalah", dueAt });
    expect(executedSql()[1]).toContain("for share");
    expect(query.mock.calls[3][1]).toContain(tugas?.id);
    expect(executedSql()[3]).toContain("on duplicate key update");
    expect(executedSql().at(-1)).toBe("commit");
  });

  it("membatalkan tugas bila penulisan pengingat gagal", async () => {
    queueResults(writeResult, kelasAktif, writeResult, new Error("pengingat gagal"), writeResult);

    await expect(assignmentModel.create(data, [remindAt])).rejects.toHaveProperty(
      "cause.message",
      "pengingat gagal",
    );
    expect(executedSql().at(-1)).toBe("rollback");
  });

  it("menolak pengingat yang tidak sebelum tenggat sebagai salah masukan (400)", async () => {
    queueResults(writeResult, kelasAktif, writeResult, writeResult);

    await expect(assignmentModel.create(data, [dueAt])).rejects.toMatchObject({
      status: 400,
      message: "Waktu pengingat harus sebelum tenggat tugas.",
    });
    expect(executedSql().at(-1)).toBe("rollback");
  });

  it("mengembalikan null untuk tugas di kelas lain", async () => {
    queueResults(writeResult, kelasAktif, readResult(), writeResult);

    await expect(
      assignmentModel.update("kelas-lain", "tugas", { title: "Baru" }),
    ).resolves.toBeNull();
    expect(query.mock.calls[2][1]).toEqual(["tugas", "kelas-lain"]);
  });

  it("meminta jadwal pengganti bila tenggat berubah dan masih ada pengingat", async () => {
    queueResults(writeResult, kelasAktif, readResult(barisTugas), countResult(1), writeResult);

    await expect(
      assignmentModel.update("kelas", "tugas", { dueAt: new Date("2026-11-26T12:00:00Z") }),
    ).rejects.toThrow("jadwal pengingat baru");
    expect(executedSql().at(-1)).toBe("rollback");
  });

  it("mengganti pengingat yang belum terkirim dan mempertahankan riwayat kirim", async () => {
    queueResults(
      writeResult,
      kelasAktif,
      readResult(barisTugas),
      writeResult,
      writeResult,
      readResult(barisTugas),
      writeResult,
    );

    await expect(assignmentModel.update("kelas", "tugas", {}, [remindAt])).resolves.toMatchObject({
      id: "tugas",
    });
    expect(executedSql()[3]).toContain("`assignment_reminders`.`sent_at` is null");
  });

  it("menghindari penimpaan waktu kirim yang sudah tercatat", async () => {
    queueResults(noChange);

    await expect(assignmentModel.markReminderSent("pengingat", dueAt)).resolves.toBe(false);
    expect(executedSql()[0]).toContain("`assignment_reminders`.`sent_at` is null");
  });

  it("mengambil pengingat tugas termasuk yang sudah terkirim", async () => {
    queueResults(
      readResult(
        ["pengingat-1", "tugas", "2026-11-23 12:00:00", null, sampleTime],
        ["pengingat-2", "tugas", "2026-11-24 12:00:00", "2026-11-24 13:00:00", sampleTime],
      ),
    );

    const hasil = await assignmentModel.listReminders("tugas");

    expect(hasil).toHaveLength(2);
    expect(hasil.map((pengingat) => pengingat.id)).toEqual(["pengingat-1", "pengingat-2"]);

    expect(hasil[0].sentAt).toBeNull();
    expect(hasil[1].sentAt).not.toBeNull();
  });

  it("mengembalikan daftar kosong jika tugas tidak punya pengingat", async () => {
    queueResults(readResult());

    const hasil = await assignmentModel.listReminders("tugas");

    expect(hasil).toEqual([]);
  });

  it("hanya mencari pengingat berdasarkan ID tugas yang diberikan", async () => {
    queueResults(readResult());

    await assignmentModel.listReminders("tugas-123");

    expect(query.mock.calls[0][1]).toEqual(["tugas-123"]);

    const sql = executedSql()[0];

    expect(sql).toContain("`assignment_reminders`.`assignment_id` = ?");
    expect(sql).toContain("order by");
    expect(sql).not.toContain("`assignment_reminders`.`sent_at` is null");
  });

  it("menolak menghapus tugas bila kelas sudah diarsipkan saat transaksi berjalan", async () => {
    queueResults(writeResult, readResult(["archived"]), writeResult);

    await expect(assignmentModel.remove("kelas", "tugas")).rejects.toMatchObject({ status: 409 });
    expect(executedSql().some((sql) => sql.startsWith("delete"))).toBe(false);
  });

  it("mengambil pengingat jatuh tempo tanpa offset, supaya yang sudah dikirim tidak menggeser halaman", async () => {
    queueResults(readResult());

    await expect(
      assignmentModel.listDueReminders(new Date("2030-01-01T00:00:00Z"), 50),
    ).resolves.toEqual([]);
    const sql = executedSql()[0];
    expect(sql).toContain("`assignment_reminders`.`sent_at` is null");
    expect(sql).toContain("`classes`.`status` = ?");
    expect(sql).not.toContain("offset");
    expect(query.mock.calls[0][1].at(-1)).toBe(50);
  });

  it("menolak batas pengingat di luar 1 sampai 500", async () => {
    await expect(assignmentModel.listDueReminders(new Date(), 0)).rejects.toMatchObject({
      status: 400,
    });
    expect(query).not.toHaveBeenCalled();
  });

  it("menyimpan atau memperbarui progres tugas anggota dalam transaksi", async () => {
    queueResults(
      writeResult,
      kelasAktif,
      readResult(["anggota-1"]),
      readResult(barisTugas),
      writeResult,
      readResult(["tugas", "anggota-1", "doing", sampleTime]),
      writeResult,
    );

    const hasil = await assignmentModel.upsertProgress(
      "kelas",
      "subkelas",
      "tugas",
      "anggota-1",
      "doing",
    );

    expect(hasil).toMatchObject({
      assignmentId: "tugas",
      userId: "anggota-1",
      status: "doing",
    });
    expect(executedSql()[1]).toContain("for share");
    expect(executedSql()[2]).toContain("from `class_members`");
    expect(executedSql()[4]).toContain("on duplicate key update");
    expect(executedSql().at(-1)).toBe("commit");
  });

  it("menolak pembaruan progres jika pengguna bukan anggota kelas", async () => {
    queueResults(writeResult, kelasAktif, readResult(), writeResult);

    await expect(
      assignmentModel.upsertProgress("kelas", "subkelas", "tugas", "bukan-anggota", "doing"),
    ).rejects.toMatchObject({
      status: 409,
      message: "Pengguna bukan anggota kelas ini.",
    });
    expect(executedSql().some((sql) => sql.startsWith("insert"))).toBe(false);
    expect(executedSql().at(-1)).toBe("rollback");
  });

  it("mengembalikan null saat memperbarui progres tugas yang bukan milik subkelas", async () => {
    queueResults(writeResult, kelasAktif, readResult(["anggota-1"]), readResult(), writeResult);

    await expect(
      assignmentModel.upsertProgress("kelas", "sub-lain", "tugas", "anggota-1", "done"),
    ).resolves.toBeNull();
    expect(executedSql().some((sql) => sql.startsWith("insert"))).toBe(false);
  });

  it("menolak memperbarui progres bila kelas sudah diarsipkan saat transaksi", async () => {
    queueResults(writeResult, readResult(["archived"]), writeResult);

    await expect(
      assignmentModel.upsertProgress("kelas", "subkelas", "tugas", "anggota-1", "done"),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("mengambil daftar progres milik seorang anggota di satu kelas", async () => {
    queueResults(readResult(["tugas-1", "anggota-1", "done", sampleTime]));

    const hasil = await assignmentModel.listMyProgressByClass("kelas", "anggota-1");

    expect(hasil).toHaveLength(1);
    expect(hasil[0]).toMatchObject({ assignmentId: "tugas-1", status: "done" });
    expect(query.mock.calls[0][1]).toEqual(["kelas", "anggota-1"]);
  });

  it("mengembalikan kosong tanpa query saat listClassProgress menerima array subkelas kosong", async () => {
    const hasil = await assignmentModel.listClassProgress("kelas", []);

    expect(hasil).toEqual({ assignments: [], members: [], progress: [] });
    expect(query).not.toHaveBeenCalled();
  });

  it("mengambil tugas, anggota aktif, dan progres kelas secara paralel", async () => {
    queueResults(
      readResult(["tugas-1", "sub-1", "Makalah", "2026-11-25 12:00:00"]),
      readResult(["u-1", "member", "Budi", null]),
      readResult(["tugas-1", "u-1", "done"]),
    );

    const hasil = await assignmentModel.listClassProgress("kelas", ["sub-1"]);

    expect(hasil.assignments).toHaveLength(1);
    expect(hasil.members).toHaveLength(1);
    expect(hasil.progress).toEqual([{ assignmentId: "tugas-1", userId: "u-1", status: "done" }]);
    expect(executedSql()[2]).toContain("`class_members`");
  });
});
