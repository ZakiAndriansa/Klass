import { describe, expect, it } from "vitest";

import {
  createScheduleSchema,
  scheduleCalendarQuerySchema,
  updateScheduleSchema,
  upsertScheduleExceptionSchema,
  weekdayOf,
} from "./schedule";
import { createSubclassSchema, updateSubclassSchema } from "./subclass";

const jam = { startTime: "08:00", endTime: "10:00" };

describe("weekdayOf", () => {
  it("mengubah tanggal menjadi hari 1 (Senin) sampai 7 (Minggu)", () => {
    expect(weekdayOf("2026-12-07")).toBe(1);
    expect(weekdayOf("2026-12-08")).toBe(2);
    expect(weekdayOf("2026-12-13")).toBe(7);
  });
});

describe("createScheduleSchema", () => {
  it("membuat jadwal mingguan dari weekday dengan date null", () => {
    expect(createScheduleSchema.parse({ weekday: 3, ...jam })).toMatchObject({
      weekday: 3,
      date: null,
    });
  });

  it("mengisi weekday dari tanggal untuk jadwal satu tanggal", () => {
    expect(createScheduleSchema.parse({ date: "2026-12-08", ...jam })).toMatchObject({
      weekday: 2,
      date: "2026-12-08",
    });
  });

  it("menolak jadwal tanpa weekday dan date, hari yang tidak cocok, dan tanggal yang tidak ada", () => {
    expect(() => createScheduleSchema.parse(jam)).toThrow("Isi hari (weekday)");
    expect(() => createScheduleSchema.parse({ weekday: 1, date: "2026-12-08", ...jam })).toThrow(
      "Hari jadwal tidak sama",
    );
    expect(() => createScheduleSchema.parse({ date: "2026-02-30", ...jam })).toThrow(
      "tanggal yang benar",
    );
  });
});

describe("updateScheduleSchema", () => {
  it("menolak date null, karena jenis jadwal tidak bisa diubah", () => {
    expect(() => updateScheduleSchema.parse({ date: null })).toThrow();
  });
});

describe("upsertScheduleExceptionSchema", () => {
  it("menerima pembatalan tanpa field lain", () => {
    expect(upsertScheduleExceptionSchema.parse({ cancelled: true })).toMatchObject({
      cancelled: true,
    });
  });

  it("mewajibkan tanggal dan jam pengganti bila tidak dibatalkan", () => {
    const hasil = upsertScheduleExceptionSchema.safeParse({});
    expect(hasil.success).toBe(false);
    expect(hasil.error?.issues.map((isu) => isu.path[0])).toEqual(["date", "startTime", "endTime"]);
    expect(() =>
      upsertScheduleExceptionSchema.parse({
        date: "2026-12-08",
        startTime: "10:00",
        endTime: "09:00",
      }),
    ).toThrow("Jam selesai harus setelah jam mulai");
  });
});

describe("scheduleCalendarQuerySchema", () => {
  it("menerima rentang sampai 62 hari dan menolak yang lebih panjang atau terbalik", () => {
    expect(
      scheduleCalendarQuerySchema.parse({ from: "2026-12-01", to: "2027-01-31" }),
    ).toMatchObject({ from: "2026-12-01", to: "2027-01-31" });
    expect(() =>
      scheduleCalendarQuerySchema.parse({ from: "2026-12-01", to: "2027-02-01" }),
    ).toThrow("maksimal 62 hari");
    expect(() =>
      scheduleCalendarQuerySchema.parse({ from: "2026-12-10", to: "2026-12-09" }),
    ).toThrow("tidak boleh sebelum");
  });
});

describe("warna subkelas", () => {
  it("menyimpan kode hex dengan huruf besar dan menolak yang bukan hex 6 digit", () => {
    expect(createSubclassSchema.parse({ name: "Basis Data", color: "#3b82f6" }).color).toBe(
      "#3B82F6",
    );
    expect(createSubclassSchema.parse({ name: "Basis Data" }).color).toBeUndefined();
    expect(() => updateSubclassSchema.parse({ color: "biru" })).toThrow("kode hex 6 digit");
    expect(() => updateSubclassSchema.parse({ color: "#FFF" })).toThrow("kode hex 6 digit");
  });
});
