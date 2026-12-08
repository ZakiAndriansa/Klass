import "server-only";

import type { scheduleExceptions, schedules, subclasses } from "@/server/db/schema/subclass";
import { addDays, weekdayOf } from "@/types/api/schedule";

type Subkelas = Pick<typeof subclasses.$inferSelect, "id" | "name" | "color">;
type Jadwal = typeof schedules.$inferSelect;
type Pengecualian = typeof scheduleExceptions.$inferSelect;

export type Occurrence = {
  scheduleId: string;
  subclassId: string;
  subclassName: string;
  subclassColor: string;
  repeat: "weekly" | "once";
  date: string;
  originalDate: string;
  startTime: string;
  endTime: string;
  status: Jadwal["status"];
  note: string | null;
  isException: boolean;
  cancelled: boolean;
};

/**
 * Menjabarkan jadwal menjadi daftar pertemuan nyata antara `from` dan `to` (keduanya ikut).
 *
 * 1. Jadwal satu tanggal muncul sekali, bila tanggalnya di dalam rentang.
 * 2. Jadwal mingguan muncul di setiap tanggal yang harinya sama dengan `weekday`.
 * 3. Pertemuan yang punya pengecualian diganti isinya: ditandai `cancelled`, atau
 *    dipindah ke tanggal dan jam pengganti. Pertemuan yang dipindah ke luar rentang
 *    tidak muncul, sedangkan pertemuan dari luar rentang yang dipindah ke dalam rentang muncul.
 *
 * Fungsi ini tidak membaca database, jadi mudah diuji.
 */
export function expandCalendar({
  from,
  to,
  subclasses: daftarSubkelas,
  schedules: daftarJadwal,
  exceptions,
}: {
  from: string;
  to: string;
  subclasses: Subkelas[];
  schedules: Jadwal[];
  exceptions: Pengecualian[];
}): Occurrence[] {
  const subkelasMenurutId = new Map(daftarSubkelas.map((subkelas) => [subkelas.id, subkelas]));
  const pengecualianMenurutJadwal = new Map<string, Map<string, Pengecualian>>();
  for (const pengecualian of exceptions) {
    const milikJadwal = pengecualianMenurutJadwal.get(pengecualian.scheduleId) ?? new Map();
    milikJadwal.set(pengecualian.originalDate, pengecualian);
    pengecualianMenurutJadwal.set(pengecualian.scheduleId, milikJadwal);
  }

  const diDalamRentang = (tanggal: string) => tanggal >= from && tanggal <= to;
  const hasil: Occurrence[] = [];

  for (const jadwal of daftarJadwal) {
    const subkelas = subkelasMenurutId.get(jadwal.subclassId);
    if (!subkelas) continue;

    const dasar = {
      scheduleId: jadwal.id,
      subclassId: jadwal.subclassId,
      subclassName: subkelas.name,
      subclassColor: subkelas.color,
    };

    if (jadwal.date !== null) {
      if (diDalamRentang(jadwal.date)) {
        hasil.push({
          ...dasar,
          repeat: "once",
          date: jadwal.date,
          originalDate: jadwal.date,
          startTime: jadwal.startTime,
          endTime: jadwal.endTime,
          status: jadwal.status,
          note: jadwal.note,
          isException: false,
          cancelled: false,
        });
      }
      continue;
    }

    const milikJadwal = pengecualianMenurutJadwal.get(jadwal.id) ?? new Map<string, Pengecualian>();
    const asli = (tanggal: string) => ({
      ...dasar,
      repeat: "weekly" as const,
      date: tanggal,
      originalDate: tanggal,
      startTime: jadwal.startTime,
      endTime: jadwal.endTime,
      status: jadwal.status,
      note: jadwal.note,
    });

    // Pertemuan menurut jadwal mingguan di dalam rentang.
    const geser = (jadwal.weekday - weekdayOf(from) + 7) % 7;
    for (let tanggal = addDays(from, geser); tanggal <= to; tanggal = addDays(tanggal, 7)) {
      const pengecualian = milikJadwal.get(tanggal);
      if (!pengecualian) {
        hasil.push({ ...asli(tanggal), isException: false, cancelled: false });
      } else if (pengecualian.cancelled) {
        hasil.push({ ...asli(tanggal), isException: true, cancelled: true });
      }
      // Pertemuan yang dipindah ditambahkan di putaran berikutnya menurut tanggal barunya.
    }

    // Pertemuan pengganti yang tanggal barunya di dalam rentang.
    for (const pengecualian of milikJadwal.values()) {
      if (pengecualian.cancelled || pengecualian.date === null) continue;
      if (!diDalamRentang(pengecualian.date)) continue;
      hasil.push({
        ...asli(pengecualian.originalDate),
        date: pengecualian.date,
        startTime: pengecualian.startTime ?? jadwal.startTime,
        endTime: pengecualian.endTime ?? jadwal.endTime,
        status: pengecualian.status ?? jadwal.status,
        note: pengecualian.note,
        isException: true,
        cancelled: false,
      });
    }
  }

  return hasil.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.startTime.localeCompare(b.startTime) ||
      a.subclassName.localeCompare(b.subclassName) ||
      a.scheduleId.localeCompare(b.scheduleId),
  );
}
