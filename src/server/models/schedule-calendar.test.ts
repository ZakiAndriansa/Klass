import "server-only";
import { describe, expect, it } from "vitest";

import { expandCalendar } from "./schedule-calendar";

const waktu = new Date("2026-12-01T00:00:00Z");
const subkelas = [
  { id: "sub-a", name: "Basis Data", color: "#3B82F6" },
  { id: "sub-b", name: "Algoritma", color: "#EF4444" },
];

function jadwal(isi: Partial<Parameters<typeof expandCalendar>[0]["schedules"][number]>) {
  return {
    id: "jad-senin",
    subclassId: "sub-a",
    weekday: 1,
    date: null,
    startTime: "08:00:00",
    endTime: "10:00:00",
    status: "offline" as const,
    note: "Ruang C.302",
    createdAt: waktu,
    updatedAt: waktu,
    ...isi,
  };
}

function pengecualian(isi: Partial<Parameters<typeof expandCalendar>[0]["exceptions"][number]>) {
  return {
    id: "pgc-1",
    scheduleId: "jad-senin",
    originalDate: "2026-12-07",
    cancelled: false,
    date: null,
    startTime: null,
    endTime: null,
    status: null,
    note: null,
    createdAt: waktu,
    updatedAt: waktu,
    ...isi,
  };
}

// 7 Desember 2026 hari Senin, 13 Desember hari Minggu.
const satuMinggu = { from: "2026-12-07", to: "2026-12-13", subclasses: subkelas };

describe("expandCalendar", () => {
  it("menjabarkan jadwal mingguan ke setiap tanggal dengan hari yang sama", () => {
    const hasil = expandCalendar({
      from: "2026-12-01",
      to: "2026-12-31",
      subclasses: subkelas,
      schedules: [jadwal({})],
      exceptions: [],
    });

    expect(hasil.map((p) => p.date)).toEqual([
      "2026-12-07",
      "2026-12-14",
      "2026-12-21",
      "2026-12-28",
    ]);
    expect(hasil[0]).toMatchObject({
      repeat: "weekly",
      originalDate: "2026-12-07",
      subclassName: "Basis Data",
      subclassColor: "#3B82F6",
      note: "Ruang C.302",
      isException: false,
      cancelled: false,
    });
  });

  it("memindah satu pertemuan Senin ke Selasa tanpa mengubah minggu lain", () => {
    const hasil = expandCalendar({
      from: "2026-12-07",
      to: "2026-12-20",
      subclasses: subkelas,
      schedules: [jadwal({})],
      exceptions: [
        pengecualian({
          date: "2026-12-08",
          startTime: "13:00:00",
          endTime: "15:00:00",
          status: "online",
          note: "Pindah karena dosen dinas",
        }),
      ],
    });

    expect(hasil).toEqual([
      expect.objectContaining({
        date: "2026-12-08",
        originalDate: "2026-12-07",
        startTime: "13:00:00",
        status: "online",
        note: "Pindah karena dosen dinas",
        isException: true,
        cancelled: false,
      }),
      expect.objectContaining({ date: "2026-12-14", startTime: "08:00:00", isException: false }),
    ]);
  });

  it("tetap menampilkan pertemuan yang ditiadakan dengan tanda cancelled", () => {
    const hasil = expandCalendar({
      ...satuMinggu,
      schedules: [jadwal({})],
      exceptions: [pengecualian({ cancelled: true })],
    });

    expect(hasil).toEqual([
      expect.objectContaining({ date: "2026-12-07", cancelled: true, isException: true }),
    ]);
  });

  it("menampilkan pertemuan pengganti dari luar rentang dan menyembunyikan yang dipindah keluar", () => {
    const masuk = expandCalendar({
      ...satuMinggu,
      schedules: [jadwal({})],
      exceptions: [
        // Senin minggu lalu dipindah ke Rabu minggu ini.
        pengecualian({
          id: "pgc-masuk",
          originalDate: "2026-11-30",
          date: "2026-12-09",
          startTime: "08:00:00",
          endTime: "10:00:00",
          status: "offline",
        }),
        // Senin minggu ini dipindah ke minggu depan.
        pengecualian({
          id: "pgc-keluar",
          date: "2026-12-15",
          startTime: "08:00:00",
          endTime: "10:00:00",
          status: "offline",
        }),
      ],
    });

    expect(masuk.map((p) => [p.originalDate, p.date])).toEqual([["2026-11-30", "2026-12-09"]]);
  });

  it("menampilkan jadwal satu tanggal hanya bila tanggalnya di dalam rentang", () => {
    const hasil = expandCalendar({
      ...satuMinggu,
      schedules: [
        jadwal({ id: "jad-uts", weekday: 4, date: "2026-12-10", subclassId: "sub-b" }),
        jadwal({ id: "jad-lain", weekday: 4, date: "2026-12-17" }),
      ],
      exceptions: [],
    });

    expect(hasil).toEqual([
      expect.objectContaining({
        scheduleId: "jad-uts",
        repeat: "once",
        date: "2026-12-10",
        subclassName: "Algoritma",
      }),
    ]);
  });

  it("mengurutkan menurut tanggal, lalu jam mulai", () => {
    const hasil = expandCalendar({
      ...satuMinggu,
      schedules: [
        jadwal({ id: "jad-siang", startTime: "13:00:00", endTime: "14:00:00" }),
        jadwal({ id: "jad-rabu", weekday: 3 }),
        jadwal({ id: "jad-pagi", subclassId: "sub-b" }),
      ],
      exceptions: [],
    });

    expect(hasil.map((p) => p.scheduleId)).toEqual(["jad-pagi", "jad-siang", "jad-rabu"]);
  });
});
