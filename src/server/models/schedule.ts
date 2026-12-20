import "server-only";
import { and, asc, between, eq, inArray, isNull, or, sql, type SQL } from "drizzle-orm";

import { db } from "@/server/db";
import { classes } from "@/server/db/schema/class";
import {
  scheduleExceptions,
  scheduleReminders,
  schedules,
  subclasses,
} from "@/server/db/schema/subclass";
import { ValidationError } from "@/server/http/errors";
import { weekdayOf } from "@/types/api/schedule";

import { lockSubclassForContent } from "./membership";
import { paginate, type Pagination } from "./query";
import { expandCalendar } from "./schedule-calendar";

type NewSchedule = Pick<
  typeof schedules.$inferInsert,
  "subclassId" | "weekday" | "date" | "startTime" | "endTime" | "status" | "note"
>;
type ScheduleChanges = Partial<Omit<NewSchedule, "subclassId">>;
type ExceptionValues = Pick<
  typeof scheduleExceptions.$inferInsert,
  "cancelled" | "date" | "startTime" | "endTime" | "status" | "note"
>;
type Koneksi = Pick<typeof db, "select">;

const scheduleFilter = (subclassId: string, id: string) =>
  and(eq(schedules.subclassId, subclassId), eq(schedules.id, id));

const exceptionFilter = (scheduleId: string, originalDate: string) =>
  and(
    eq(scheduleExceptions.scheduleId, scheduleId),
    eq(scheduleExceptions.originalDate, originalDate),
  );

function secondsInDay(waktu: string) {
  if (!/^(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(waktu)) {
    throw new ValidationError("Jam jadwal harus berupa waktu dalam satu hari.");
  }
  const [jam, menit, detik = 0] = waktu.split(":").map(Number);
  return jam * 3600 + menit * 60 + detik;
}

// 1 = Senin sampai 7 = Minggu, sama dengan CHECK `schedules_weekday_check` di database.
function ensureWeekday(weekday: number) {
  if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) {
    throw new ValidationError("Hari jadwal harus antara 1 (Senin) dan 7 (Minggu).");
  }
}

function ensureTimeOrder(startTime: string, endTime: string) {
  if (secondsInDay(endTime) <= secondsInDay(startTime)) {
    throw new ValidationError("Jam selesai harus setelah jam mulai pada hari yang sama.");
  }
}

// Jadwal satu tanggal: hari harus sama dengan hari pada tanggalnya.
function ensureWeekdayMatchesDate(weekday: number, date: string | null | undefined) {
  if (date && weekdayOf(date) !== weekday) {
    throw new ValidationError("Hari jadwal tidak sama dengan hari pada tanggal yang dipilih.");
  }
}

async function readSchedule(koneksi: Koneksi, subclassId: string, id: string) {
  const [jadwal] = await koneksi
    .select()
    .from(schedules)
    .where(scheduleFilter(subclassId, id))
    .limit(1);
  return jadwal ?? null;
}

async function readException(koneksi: Koneksi, scheduleId: string, originalDate: string) {
  const [pengecualian] = await koneksi
    .select()
    .from(scheduleExceptions)
    .where(exceptionFilter(scheduleId, originalDate))
    .limit(1);
  return pengecualian ?? null;
}

/** Pengecualian jadwal mingguan yang tanggal asli atau tanggal barunya di dalam rentang. */
async function listExceptionsInRange(
  daftarJadwal: (typeof schedules.$inferSelect)[],
  from: string,
  to: string,
) {
  const idJadwalMingguan = daftarJadwal.filter((j) => j.date === null).map(({ id }) => id);
  if (idJadwalMingguan.length === 0) return [];
  return db
    .select()
    .from(scheduleExceptions)
    .where(
      and(
        inArray(scheduleExceptions.scheduleId, idJadwalMingguan),
        or(
          between(scheduleExceptions.originalDate, from, to),
          between(scheduleExceptions.date, from, to),
        ),
      ),
    );
}

/** Tanggal `YYYY-MM-DD` menurut WIB (UTC+7, tanpa waktu musim panas). */
function jakartaDate(waktu: Date) {
  return new Date(waktu.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

async function listSchedules(filter: SQL, halaman: Pagination) {
  return paginate(halaman, db.$count(schedules, filter), (limit, offset) =>
    db
      .select()
      .from(schedules)
      .where(filter)
      .orderBy(asc(schedules.weekday), asc(schedules.startTime), asc(schedules.id))
      .limit(limit)
      .offset(offset),
  );
}

export const scheduleModel = {
  findById(subclassId: string, id: string) {
    return readSchedule(db, subclassId, id);
  },

  listBySubclass(subclassId: string, halaman: Pagination) {
    return listSchedules(eq(schedules.subclassId, subclassId), halaman);
  },

  listByClass(classId: string, halaman: Pagination) {
    const subkelasDiKelas = db
      .select({ id: subclasses.id })
      .from(subclasses)
      .where(eq(subclasses.classId, classId));
    return listSchedules(inArray(schedules.subclassId, subkelasDiKelas), halaman);
  },

  /** `date` null: jadwal mingguan. `date` terisi: jadwal hanya pada tanggal itu. */
  async create({ subclassId, weekday, date, startTime, endTime, status, note }: NewSchedule) {
    ensureWeekday(weekday);
    ensureWeekdayMatchesDate(weekday, date);
    ensureTimeOrder(startTime, endTime);
    return db.transaction(async (transaksi) => {
      if (!(await lockSubclassForContent(transaksi, subclassId))) return null;
      const [hasil] = await transaksi
        .insert(schedules)
        .values({ subclassId, weekday, date: date ?? null, startTime, endTime, status, note })
        .$returningId();
      if (!hasil) throw new Error("ID jadwal yang baru dibuat tidak tersedia.");
      const jadwal = await readSchedule(transaksi, subclassId, hasil.id);
      if (!jadwal) throw new Error("Jadwal yang baru dibuat tidak ditemukan.");
      return jadwal;
    });
  },

  /**
   * Mengubah jadwal untuk semua minggu. Jenis jadwal tidak bisa berganti:
   * jadwal mingguan tidak menerima `date`, dan jadwal satu tanggal diubah lewat `date`.
   * Mengganti hari jadwal mingguan menghapus semua pengecualiannya, karena tanggal
   * pertemuan lamanya tidak berlaku lagi.
   */
  async update(
    subclassId: string,
    id: string,
    { weekday, date, startTime, endTime, status, note }: ScheduleChanges,
  ) {
    const perubahan = { weekday, date, startTime, endTime, status, note };
    if (Object.values(perubahan).every((nilai) => nilai === undefined))
      return readSchedule(db, subclassId, id);
    if (weekday !== undefined) ensureWeekday(weekday);
    if (date === null) {
      throw new ValidationError("Jadwal satu tanggal tidak bisa diubah menjadi jadwal mingguan.");
    }

    return db.transaction(async (transaksi) => {
      if (!(await lockSubclassForContent(transaksi, subclassId))) return null;
      const filter = scheduleFilter(subclassId, id);
      const [jadwal] = await transaksi.select().from(schedules).where(filter).for("update");
      if (!jadwal) return null;

      if (jadwal.date === null && date !== undefined) {
        throw new ValidationError(
          "Jadwal mingguan tidak bisa diubah menjadi jadwal satu tanggal. Pakai pengecualian untuk memindah satu pertemuan.",
        );
      }
      if (jadwal.date !== null) {
        if (weekday !== undefined && date === undefined && weekday !== jadwal.weekday) {
          throw new ValidationError(
            "Untuk jadwal satu tanggal, ubah tanggalnya (date), bukan harinya.",
          );
        }
        if (date !== undefined) {
          perubahan.weekday = weekdayOf(date);
          ensureWeekdayMatchesDate(weekday ?? perubahan.weekday, date);
        }
      }
      ensureTimeOrder(startTime ?? jadwal.startTime, endTime ?? jadwal.endTime);

      if (jadwal.date === null && weekday !== undefined && weekday !== jadwal.weekday) {
        await transaksi.delete(scheduleExceptions).where(eq(scheduleExceptions.scheduleId, id));
      }
      await transaksi.update(schedules).set(perubahan).where(filter);
      return readSchedule(transaksi, subclassId, id);
    });
  },

  async remove(subclassId: string, id: string) {
    return db.transaction(async (transaksi) => {
      if (!(await lockSubclassForContent(transaksi, subclassId))) return false;
      const [hasil] = await transaksi.delete(schedules).where(scheduleFilter(subclassId, id));
      return hasil.affectedRows > 0;
    });
  },

  /** Pengecualian satu jadwal, urut tanggal pertemuan asli. `null` bila jadwalnya tidak ada. */
  async listExceptions(subclassId: string, scheduleId: string, halaman: Pagination) {
    if (!(await readSchedule(db, subclassId, scheduleId))) return null;
    const filter = eq(scheduleExceptions.scheduleId, scheduleId);
    return paginate(halaman, db.$count(scheduleExceptions, filter), (limit, offset) =>
      db
        .select()
        .from(scheduleExceptions)
        .where(filter)
        .orderBy(asc(scheduleExceptions.originalDate))
        .limit(limit)
        .offset(offset),
    );
  },

  /**
   * Membuat atau mengganti pengecualian pertemuan `originalDate` dari jadwal mingguan.
   * `status` dan `note` yang tidak dikirim (undefined) diambil dari jadwalnya.
   * Mengembalikan `null` bila subkelas atau jadwal tidak ditemukan.
   */
  async upsertException(
    subclassId: string,
    scheduleId: string,
    originalDate: string,
    { cancelled, date, startTime, endTime, status, note }: Partial<ExceptionValues>,
  ) {
    return db.transaction(async (transaksi) => {
      if (!(await lockSubclassForContent(transaksi, subclassId))) return null;
      const [jadwal] = await transaksi
        .select()
        .from(schedules)
        .where(scheduleFilter(subclassId, scheduleId))
        .for("update");
      if (!jadwal) return null;

      if (jadwal.date !== null) {
        throw new ValidationError(
          "Pengecualian hanya untuk jadwal mingguan. Ubah langsung tanggal jadwal ini.",
        );
      }
      if (weekdayOf(originalDate) !== jadwal.weekday) {
        throw new ValidationError(
          `Tidak ada pertemuan jadwal ini pada ${originalDate}, karena harinya berbeda.`,
        );
      }

      const isi = cancelled
        ? { cancelled: true, date: null, startTime: null, endTime: null, status: null, note: null }
        : {
            cancelled: false,
            date: date ?? null,
            startTime: startTime ?? null,
            endTime: endTime ?? null,
            status: status ?? jadwal.status,
            note: note === undefined ? jadwal.note : note,
          };
      if (!isi.cancelled) {
        if (!isi.date || !isi.startTime || !isi.endTime) {
          throw new ValidationError("Tanggal, jam mulai, dan jam selesai pengganti wajib diisi.");
        }
        ensureTimeOrder(isi.startTime, isi.endTime);
      }

      await transaksi
        .insert(scheduleExceptions)
        .values({ scheduleId, originalDate, ...isi })
        .onDuplicateKeyUpdate({ set: { ...isi, updatedAt: sql`CURRENT_TIMESTAMP` } });

      const pengecualian = await readException(transaksi, scheduleId, originalDate);
      if (!pengecualian) throw new Error("Pengecualian jadwal yang baru disimpan tidak ditemukan.");
      return pengecualian;
    });
  },

  /** Menghapus pengecualian, sehingga pertemuan kembali mengikuti jadwal mingguannya. */
  async removeException(subclassId: string, scheduleId: string, originalDate: string) {
    return db.transaction(async (transaksi) => {
      if (!(await lockSubclassForContent(transaksi, subclassId))) return false;
      if (!(await readSchedule(transaksi, subclassId, scheduleId))) return false;
      const [hasil] = await transaksi
        .delete(scheduleExceptions)
        .where(exceptionFilter(scheduleId, originalDate));
      return hasil.affectedRows > 0;
    });
  },

  /**
   * Pertemuan nyata semua subkelas di satu kelas (atau satu subkelas saja) antara
   * `from` dan `to`. Mengembalikan `null` bila `subclassId` tidak ada di kelas itu.
   */
  async listCalendar(classId: string, from: string, to: string, subclassId?: string) {
    const daftarSubkelas = await db
      .select({ id: subclasses.id, name: subclasses.name, color: subclasses.color })
      .from(subclasses)
      .where(
        and(
          eq(subclasses.classId, classId),
          subclassId === undefined ? undefined : eq(subclasses.id, subclassId),
        ),
      );
    if (subclassId !== undefined && daftarSubkelas.length === 0) return null;
    if (daftarSubkelas.length === 0) return [];

    const idSubkelas = daftarSubkelas.map(({ id }) => id);
    const daftarJadwal = await db
      .select()
      .from(schedules)
      .where(
        and(
          inArray(schedules.subclassId, idSubkelas),
          or(isNull(schedules.date), between(schedules.date, from, to)),
        ),
      );

    const exceptions = await listExceptionsInRange(daftarJadwal, from, to);

    return expandCalendar({
      from,
      to,
      subclasses: daftarSubkelas,
      schedules: daftarJadwal,
      exceptions,
    });
  },

  /**
   * Pertemuan kelas aktif yang mulai setelah `dari` sampai `sampai` dan belum diingatkan.
   * Pertemuan yang ditiadakan tidak ikut, dan yang dipindah memakai waktu barunya.
   */
  async listUpcoming(dari: Date, sampai: Date) {
    const tanggalDari = jakartaDate(dari);
    const tanggalSampai = jakartaDate(sampai);
    const dipindahKeRentang = db
      .select({ id: scheduleExceptions.scheduleId })
      .from(scheduleExceptions)
      .where(between(scheduleExceptions.date, tanggalDari, tanggalSampai));
    const baris = await db
      .select({
        jadwal: schedules,
        subkelas: {
          id: subclasses.id,
          name: subclasses.name,
          color: subclasses.color,
          classId: subclasses.classId,
        },
      })
      .from(schedules)
      .innerJoin(subclasses, eq(schedules.subclassId, subclasses.id))
      .innerJoin(classes, eq(subclasses.classId, classes.id))
      .where(
        and(
          eq(classes.status, "active"),
          or(
            between(schedules.date, tanggalDari, tanggalSampai),
            and(
              isNull(schedules.date),
              inArray(schedules.weekday, [weekdayOf(tanggalDari), weekdayOf(tanggalSampai)]),
            ),
            inArray(schedules.id, dipindahKeRentang),
          ),
        ),
      );
    if (baris.length === 0) return [];

    const daftarJadwal = baris.map(({ jadwal }) => jadwal);
    const subkelasMenurutId = new Map(baris.map(({ subkelas }) => [subkelas.id, subkelas]));
    const pertemuan = expandCalendar({
      from: tanggalDari,
      to: tanggalSampai,
      subclasses: [...subkelasMenurutId.values()],
      schedules: daftarJadwal,
      exceptions: await listExceptionsInRange(daftarJadwal, tanggalDari, tanggalSampai),
    }).flatMap((p) => {
      const startsAt = new Date(`${p.date}T${p.startTime}+07:00`);
      const subkelas = subkelasMenurutId.get(p.subclassId);
      if (!subkelas || p.cancelled || startsAt <= dari || startsAt > sampai) return [];
      return [{ ...p, classId: subkelas.classId, startsAt }];
    });
    if (pertemuan.length === 0) return [];

    const terkirim = await db
      .select({ scheduleId: scheduleReminders.scheduleId, startsAt: scheduleReminders.startsAt })
      .from(scheduleReminders)
      .where(
        and(
          inArray(
            scheduleReminders.scheduleId,
            pertemuan.map(({ scheduleId }) => scheduleId),
          ),
          between(scheduleReminders.startsAt, dari, sampai),
        ),
      );
    const kunci = (p: { scheduleId: string; startsAt: Date }) =>
      `${p.scheduleId}:${p.startsAt.getTime()}`;
    const sudahDikirim = new Set(terkirim.map(kunci));
    return pertemuan.filter((p) => !sudahDikirim.has(kunci(p)));
  },

  /**
   * Klaim pengingat satu pertemuan sebelum dikirim. Hanya satu pemanggil yang mendapat `true`.
   * `INSERT IGNORE` juga memberi `false` bila jadwalnya baru saja dihapus.
   */
  async claimReminder(scheduleId: string, startsAt: Date) {
    const [hasil] = await db.insert(scheduleReminders).ignore().values({ scheduleId, startsAt });
    return hasil.affectedRows > 0;
  },
};
