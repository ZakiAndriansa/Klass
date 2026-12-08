import "server-only";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { accessModel } from "./access";
import {
  executedSql,
  query,
  queueResults,
  readResult,
  resetMysqlMock,
  sampleTime,
} from "./testing/mysql";

vi.mock("mysql2/promise", async () => (await import("./testing/mysql")).driver);
vi.mock("@/env", () => ({ env: { DATABASE_URL: "mysql://localhost/klass_test" } }));

// Kolom tabel classes, lalu kolom gabungan yang diminta.
const kelas = [
  "kelas",
  "Kelas A",
  "pengaju",
  "active",
  null,
  1,
  "K7QM-4XPT",
  null,
  null,
  sampleTime,
  sampleTime,
];
const subkelas = ["sub", "kelas", "Basis Data", null, "#3B82F6", sampleTime, sampleTime];

describe("accessModel", () => {
  beforeEach(resetMysqlMock);

  it("membaca kelas dan peran pengguna dalam satu query", async () => {
    queueResults(readResult([...kelas, "admin"]));

    await expect(accessModel.forClass("kelas", "u1")).resolves.toMatchObject({
      classData: { id: "kelas", status: "active" },
      role: "admin",
    });
    expect(query).toHaveBeenCalledOnce();
    expect(executedSql()[0]).toContain("left join `class_members`");
    expect(query.mock.calls[0][1]).toEqual(["u1", "kelas", 1]);
  });

  it("memberi role null bila pengguna bukan anggota, dan null bila kelas tidak ada", async () => {
    queueResults(readResult([...kelas, null]), readResult());

    await expect(accessModel.forClass("kelas", "u2")).resolves.toMatchObject({ role: null });
    await expect(accessModel.forClass("tidak-ada", "u2")).resolves.toBeNull();
  });

  it("membaca subkelas, kelas, peran, dan status PJ dalam satu query", async () => {
    queueResults(
      readResult([...subkelas, ...kelas, "member", "u1"]),
      readResult([...subkelas, ...kelas, "member", null]),
    );

    await expect(accessModel.forSubclass("sub", "u1")).resolves.toMatchObject({
      subclass: { id: "sub", classId: "kelas" },
      classData: { id: "kelas" },
      role: "member",
      isPj: true,
    });
    await expect(accessModel.forSubclass("sub", "u2")).resolves.toMatchObject({ isPj: false });
    expect(executedSql()[0]).toContain("left join `subclass_pj`");
  });
});
