import "server-only";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ConflictError } from "@/server/http/errors";

import { classMemberModel } from "./class-member";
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

const kelas = [
  "kelas",
  "Kelas A",
  "pengaju",
  "active",
  null,
  1,
  null,
  null,
  null,
  sampleTime,
  sampleTime,
];
const member = ["kelas", "pengguna", "member", sampleTime];
const admin = ["kelas", "pengguna", "admin", sampleTime];

describe("classMemberModel", () => {
  beforeEach(resetMysqlMock);

  it("mengembalikan null untuk kelas privat dengan kode yang salah", async () => {
    const privat = [...kelas];
    privat[5] = 0;
    privat[6] = "kode-benar";
    queueResults(writeResult, readResult(privat), writeResult);

    await expect(classMemberModel.join("kelas", "pengguna", "salah")).resolves.toBeNull();
    expect(executedSql()).toEqual(["begin", expect.stringContaining("for update"), "commit"]);
  });

  it("menerima kode undangan tanpa membedakan huruf besar dan kecil", async () => {
    const privat = [...kelas];
    privat[5] = 0;
    privat[6] = "K7QM-4XPT";
    queueResults(
      writeResult,
      readResult(privat),
      readResult(),
      readResult(),
      writeResult,
      readResult(member),
      writeResult,
    );

    await expect(classMemberModel.join("kelas", "pengguna", "k7qm-4xpt")).resolves.toMatchObject({
      role: "member",
    });
  });

  it("menolak admin mengeluarkan sesama admin tanpa mengubah apa pun", async () => {
    queueResults(writeResult, readResult(kelas), readResult(admin), writeResult);

    await expect(
      classMemberModel.removeMember("kelas", "pengguna", { onlyMembers: true }),
    ).rejects.toMatchObject({ status: 403 });
    expect(executedSql().some((sql) => sql.startsWith("delete"))).toBe(false);
    expect(executedSql().at(-1)).toBe("rollback");
  });

  it("tetap mengizinkan admin keluar sendiri bila masih ada admin lain", async () => {
    queueResults(
      writeResult,
      readResult(kelas),
      readResult(admin),
      countResult(2),
      writeResult,
      writeResult,
      writeResult,
      writeResult,
    );

    await expect(classMemberModel.removeMember("kelas", "pengguna")).resolves.toMatchObject({
      role: "admin",
    });
    expect(executedSql()).toContainEqual(
      expect.stringContaining("delete from `assignment_progress`"),
    );
    expect(executedSql()).toContainEqual(expect.stringContaining("delete from `subclass_pj`"));
    expect(executedSql()).toContainEqual(expect.stringContaining("delete from `class_members`"));
    expect(executedSql().at(-1)).toBe("commit");
  });

  it("menambahkan anggota setelah mengunci kelas dan memeriksa ban", async () => {
    queueResults(
      writeResult,
      readResult(kelas),
      readResult(),
      readResult(),
      writeResult,
      readResult(member),
      writeResult,
    );

    await expect(classMemberModel.join("kelas", "pengguna")).resolves.toMatchObject({
      role: "member",
    });
    expect(executedSql()).toContainEqual(expect.stringContaining("insert into `class_members`"));
  });

  it("menolak keanggotaan duplikat", async () => {
    queueResults(writeResult, readResult(kelas), readResult(), readResult(member), writeResult);

    await expect(classMemberModel.join("kelas", "pengguna")).rejects.toThrow(ConflictError);
    expect(executedSql().at(-1)).toBe("rollback");
  });

  it("menolak pengguna yang diblokir sebelum mencoba menulis anggota", async () => {
    queueResults(
      writeResult,
      readResult(kelas),
      readResult(["kelas", "pengguna", null, sampleTime]),
      writeResult,
    );

    await expect(classMemberModel.join("kelas", "pengguna")).rejects.toThrow("diblokir");
    expect(executedSql()).not.toContainEqual(expect.stringContaining("insert into"));
  });

  it("menolak anggota baru ketika kelas penuh", async () => {
    const terbatas = [...kelas];
    terbatas[7] = 2;
    queueResults(
      writeResult,
      readResult(terbatas),
      readResult(),
      readResult(),
      countResult(2),
      writeResult,
    );

    await expect(classMemberModel.join("kelas", "pengguna")).rejects.toThrow("sudah penuh");
    expect(executedSql().at(-1)).toBe("rollback");
  });

  it.each(["keluarkan", "ubah peran"])("melindungi admin terakhir saat %s", async (aksi) => {
    queueResults(writeResult, readResult(kelas), readResult(admin), countResult(1), writeResult);
    const operasi =
      aksi === "keluarkan"
        ? classMemberModel.removeMember("kelas", "pengguna")
        : classMemberModel.updateRole("kelas", "pengguna", "member");

    await expect(operasi).rejects.toThrow("minimal satu admin");
    expect(executedSql().at(-1)).toBe("rollback");
  });

  it("membatalkan kick dan penghapusan progres/PJ jika penulisan ban gagal", async () => {
    queueResults(
      writeResult,
      readResult(kelas),
      readResult(member),
      writeResult,
      writeResult,
      writeResult,
      new Error("insert ban gagal"),
      writeResult,
    );

    await expect(
      classMemberModel.removeMember("kelas", "pengguna", { ban: { reason: "Melanggar aturan" } }),
    ).rejects.toHaveProperty("cause.message", "insert ban gagal");
    expect(executedSql().slice(-5)).toEqual([
      expect.stringContaining("delete from `assignment_progress`"),
      expect.stringContaining("delete from `subclass_pj`"),
      expect.stringContaining("delete from `class_members`"),
      expect.stringContaining("insert into `class_bans`"),
      "rollback",
    ]);
  });

  it("membersihkan progres hanya untuk tugas di kelas yang ditinggalkan saat kick", async () => {
    queueResults(
      writeResult,
      readResult(kelas),
      readResult(member),
      writeResult,
      writeResult,
      writeResult,
      writeResult,
    );

    await expect(
      classMemberModel.removeMember("kelas-a", "pengguna", { onlyMembers: true }),
    ).resolves.toMatchObject({
      classId: "kelas",
      userId: "pengguna",
    });

    const queryHapusProgres = query.mock.calls.find(([perintah]) =>
      perintah.sql.startsWith("delete from `assignment_progress`"),
    );
    expect(queryHapusProgres).toBeDefined();
    expect(queryHapusProgres?.[0].sql).toContain("`assignments`.`subclass_id` in");
    expect(queryHapusProgres?.[0].sql).toContain("`subclasses`.`class_id` = ?");
    expect(queryHapusProgres?.[1]).toEqual(["pengguna", "kelas-a"]);
    expect(executedSql().at(-1)).toBe("commit");
  });

  it("menolak undangan admin ulang jika status masih pending", async () => {
    const email = "uji@example.test";
    const undanganPending = ["undangan", "kelas", email, "pending", "pengundang-lama", sampleTime];
    queueResults(writeResult, readResult(kelas), readResult(undanganPending), writeResult);

    await expect(
      classMemberModel.createAdminInvite({
        classId: "kelas",
        email,
        invitedBy: "pengundang-baru",
      }),
    ).rejects.toThrow(ConflictError);
    expect(executedSql().at(-1)).toBe("rollback");
  });

  it.each(["revoked", "accepted"])(
    "mengaktifkan kembali undangan %s menjadi pending dan mengganti pengundang",
    async (status) => {
      const email = "uji@example.test";
      const undanganLama = ["undangan", "kelas", email, status, "pengundang-lama", sampleTime];
      queueResults(
        writeResult,
        readResult(kelas),
        readResult(undanganLama),
        writeResult,
        writeResult,
      );

      await expect(
        classMemberModel.createAdminInvite({
          classId: "kelas",
          email,
          invitedBy: "pengundang-baru",
        }),
      ).resolves.toMatchObject({
        id: "undangan",
        status: "pending",
        invitedBy: "pengundang-baru",
      });
      expect(query.mock.calls[3][1]).toEqual(["pending", "pengundang-baru", "undangan"]);
      expect(executedSql()[3]).toContain("update `class_admin_invites`");
      expect(executedSql().at(-1)).toBe("commit");
    },
  );

  it("menolak penerimaan undangan jika akan menambah keanggotaan melebihi kuota", async () => {
    const email = "uji@example.test";
    const terbatas = [...kelas];
    terbatas[7] = 1;
    queueResults(
      writeResult,
      readResult(terbatas),
      readResult(["undangan", "kelas", email, "pending", null, sampleTime]),
      readResult(),
      readResult(),
      countResult(1),
      writeResult,
    );

    await expect(
      classMemberModel.acceptAdminInvite("kelas", "undangan", email, "pengguna"),
    ).rejects.toThrow("sudah penuh");
    expect(executedSql().at(-1)).toBe("rollback");
  });

  it("mencabut undangan yang masih pending", async () => {
    queueResults(writeResult, readResult(kelas), readResult(["pending"]), writeResult, writeResult);

    await expect(classMemberModel.revokeAdminInvite("kelas", "undangan")).resolves.toBe("revoked");
    expect(executedSql()[3]).toContain("update `class_admin_invites`");
    expect(executedSql().at(-1)).toBe("commit");
  });

  it("menjawab decided untuk undangan yang sudah diterima tanpa mengubahnya", async () => {
    queueResults(writeResult, readResult(kelas), readResult(["accepted"]), writeResult);

    await expect(classMemberModel.revokeAdminInvite("kelas", "undangan")).resolves.toBe("decided");
    expect(executedSql().some((sql) => sql.startsWith("update"))).toBe(false);
  });

  it("menjawab not_found bila undangan tidak ada di kelas itu", async () => {
    queueResults(writeResult, readResult(kelas), readResult(), writeResult);

    await expect(classMemberModel.revokeAdminInvite("kelas", "undangan")).resolves.toBe(
      "not_found",
    );
  });

  it("tidak memberi peran admin jika ID pengguna tidak cocok dengan akun pemilik email", async () => {
    const email = "uji@example.test";
    queueResults(writeResult, readResult(kelas), readResult(), writeResult);

    await expect(
      classMemberModel.acceptAdminInvite("kelas", "undangan", email, "akun-lain"),
    ).resolves.toBeNull();
    expect(executedSql()[2]).toContain("inner join `users`");
    expect(executedSql()[2]).toContain("`users`.`email` = `class_admin_invites`.`email`");
    expect(query.mock.calls[2][1]).toEqual(["akun-lain", "undangan", "kelas", email, "pending"]);
    expect(executedSql().at(-1)).toBe("commit");
    expect(query).toHaveBeenCalledTimes(4);
  });

  it("menerima undangan pending dan menaikkan anggota menjadi admin dalam satu transaksi", async () => {
    const email = "uji@example.test";
    queueResults(
      writeResult,
      readResult(kelas),
      readResult(["undangan", "kelas", email, "pending", null, sampleTime]),
      readResult(),
      writeResult,
      writeResult,
      writeResult,
    );

    await expect(
      classMemberModel.acceptAdminInvite("kelas", "undangan", email, "pengguna"),
    ).resolves.toMatchObject({ status: "accepted" });
    expect(executedSql().slice(-3)).toEqual([
      expect.stringContaining("on duplicate key update"),
      expect.stringContaining("update `class_admin_invites`"),
      "commit",
    ]);
  });

  it("menampilkan semua status undangan admin dalam satu kelas", async () => {
    // kolom terakhir itu nama kelas (className)
    const undanganPending = [
      "undangan-1",
      "kelas",
      "a@example.com",
      "pending",
      null,
      sampleTime,
      "Kelas A",
    ];
    const undanganAccepted = [
      "undangan-2",
      "kelas",
      "b@example.com",
      "accepted",
      null,
      sampleTime,
      "Kelas A",
    ];
    const undanganRevoked = [
      "undangan-3",
      "kelas",
      "c@example.com",
      "revoked",
      null,
      sampleTime,
      "Kelas A",
    ];

    queueResults(countResult(3), readResult(undanganPending, undanganAccepted, undanganRevoked));

    const hasil = await classMemberModel.listInvitesByClass("kelas", { page: 1, limit: 10 });

    expect(hasil.total).toBe(3);
    expect(hasil.rows).toHaveLength(3);
    expect(hasil.rows.map((undangan) => undangan.status)).toEqual([
      "pending",
      "accepted",
      "revoked",
    ]);
    // nama kelasnya harus ikut kebawa
    expect(hasil.rows[0].className).toBe("Kelas A");
    expect(executedSql()[1]).toContain("inner join `classes`");

    expect(query.mock.calls[1][1]).toEqual(["kelas", 10]);
  });

  it("mengembalikan daftar kosong jika kelas tidak punya undangan", async () => {
    queueResults(countResult(0));

    const hasil = await classMemberModel.listInvitesByClass("kelas", { page: 1, limit: 10 });

    expect(hasil).toEqual({
      rows: [],
      total: 0,
    });

    // Tidak perlu menjalankan SELECT ketika jumlah undangan nol.
    expect(query).toHaveBeenCalledTimes(1);
  });

  it("menggunakan ID kelas yang benar saat mencari undangan", async () => {
    queueResults(
      countResult(1),
      readResult([
        "undangan-1",
        "kelas-a",
        "a@example.com",
        "pending",
        null,
        sampleTime,
        "Kelas A",
      ]),
    );

    await classMemberModel.listInvitesByClass("kelas-a", { page: 1, limit: 5 });

    // Query perhitungan dan pengambilan data harus memakai kelas yang sama.
    expect(query.mock.calls[0][1]).toEqual(["kelas-a"]);
    expect(query.mock.calls[1][1]).toEqual(["kelas-a", 5]);
  });

  it("menolak nomor halaman yang tidak valid", async () => {
    await expect(
      classMemberModel.listInvitesByClass("kelas", { page: 0, limit: 10 }),
    ).rejects.toThrow("Halaman harus berupa bilangan bulat positif.");
  });

  it("menolak limit lebih dari 100", async () => {
    await expect(
      classMemberModel.listInvitesByClass("kelas", { page: 1, limit: 101 }),
    ).rejects.toThrow("Jumlah baris per halaman harus antara 1 dan 100.");
  });
  it("mengambil undangan pada halaman kedua", async () => {
    queueResults(
      countResult(6),
      readResult(["undangan-3", "kelas", "c@example.com", "revoked", null, sampleTime, "Kelas A"]),
    );

    const hasil = await classMemberModel.listInvitesByClass("kelas", { page: 2, limit: 2 });

    expect(hasil.total).toBe(6);
    expect(hasil.rows).toHaveLength(1);
    expect(query.mock.calls[1][1]).toEqual(["kelas", 2, 2]);
  });

  it("menampilkan undangan admin milik user beserta nama kelasnya", async () => {
    queueResults(
      countResult(1),
      readResult(["undangan-1", "kelas", "a@example.com", "pending", null, sampleTime, "Kelas A"]),
    );

    const hasil = await classMemberModel.listAdminInvites("a@example.com", { page: 1, limit: 10 });

    expect(hasil.total).toBe(1);
    expect(hasil.rows[0]).toMatchObject({
      id: "undangan-1",
      email: "a@example.com",
      status: "pending",
      className: "Kelas A",
    });
    // harus digabung sama tabel classes biar dapet nama kelasnya
    expect(executedSql()[1]).toContain("inner join `classes`");
    // undangan ke kelas yang diarsipkan tidak ikut, karena tidak bisa diterima
    expect(executedSql()[0]).toContain("select `id` from `classes` where `classes`.`status` = ?");
    expect(query.mock.calls[1][1]).toEqual(["a@example.com", "pending", "active", 10]);
  });
});
