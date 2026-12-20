import { relations, sql } from "drizzle-orm";

import {
  bigint,
  boolean,
  check,
  date,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  primaryKey,
  time,
  timestamp,
  varchar,
  text,
  uniqueIndex,
} from "drizzle-orm/mysql-core";

import { mediumblob } from "./columns";
import { users } from "./auth";
import { classes } from "./class";

export const subclasses = mysqlTable(
  "subclasses",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),

    classId: varchar("class_id", { length: 36 })
      .notNull()
      .references(() => classes.id, {
        onDelete: "cascade",
      }),

    name: varchar("name", { length: 150 }).notNull(),

    // Penjelasan singkat subkelas. Boleh kosong.
    description: text("description"),

    // Warna penanda subkelas, kode hex huruf besar seperti #3B82F6.
    color: varchar("color", { length: 7 }).notNull().default("#3B82F6"),

    createdAt: timestamp("created_at").notNull().defaultNow(),

    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  // Daftar subkelas satu kelas, urut nama.
  (table) => [
    index("subclasses_class_name_idx").on(table.classId, table.name),

    check("subclasses_color_check", sql`REGEXP_LIKE(${table.color}, '^#[0-9A-F]{6}$', 'c')`),

    check("subclasses_description_length_check", sql`CHAR_LENGTH(${table.description}) <= 125`),
  ],
);

export const subclassesRelations = relations(subclasses, ({ one, many }) => ({
  class: one(classes, {
    fields: [subclasses.classId],
    references: [classes.id],
  }),

  pj: many(subclassPj),

  materials: many(materials),

  schedules: many(schedules),

  assignments: many(assignments),
}));

export const subclassPj = mysqlTable(
  "subclass_pj",
  {
    subclassId: varchar("subclass_id", { length: 36 })
      .notNull()
      .references(() => subclasses.id, {
        onDelete: "cascade",
      }),

    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => users.id, {
        onDelete: "restrict",
      }),

    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({
      columns: [table.subclassId, table.userId],
    }),

    index("subclass_pj_user_id_idx").on(table.userId),
  ],
);

export const subclassPjRelations = relations(subclassPj, ({ one }) => ({
  subclass: one(subclasses, {
    fields: [subclassPj.subclassId],
    references: [subclasses.id],
  }),

  user: one(users, {
    fields: [subclassPj.userId],
    references: [users.id],
  }),
}));

export const materials = mysqlTable(
  "materials",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),

    subclassId: varchar("subclass_id", { length: 36 })
      .notNull()
      .references(() => subclasses.id, {
        onDelete: "cascade",
      }),

    uploadedBy: varchar("uploaded_by", { length: 36 }).references(() => users.id, {
      onDelete: "set null",
    }),

    title: varchar("title", { length: 150 }).notNull(),

    fileUrl: varchar("file_url", { length: 2048 }),

    linkUrl: varchar("link_url", { length: 2048 }),

    fileName: varchar("file_name", { length: 255 }),

    fileSize: bigint("file_size", { mode: "number" }),

    // Foto yang diunggah langsung disimpan di sini. Video dan berkas lain memakai `link_url`.
    fileData: mediumblob("file_data"),

    fileType: varchar("file_type", { length: 64 }),

    createdAt: timestamp("created_at").notNull().defaultNow(),

    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  (table) => [
    // Daftar materi satu subkelas, terbaru dulu.
    index("materials_subclass_created_idx").on(table.subclassId, table.createdAt),

    index("materials_uploaded_by_idx").on(table.uploadedBy),

    check(
      "materials_source_check",
      sql`${table.fileUrl} IS NOT NULL OR ${table.linkUrl} IS NOT NULL OR ${table.fileData} IS NOT NULL`,
    ),

    check(
      "materials_file_size_check",
      sql`(${table.fileSize} IS NULL OR ${table.fileSize} > 0) AND (${table.fileData} IS NULL OR (${table.fileSize} IS NOT NULL AND ${table.fileSize} <= 5242880))`,
    ),
  ],
);

export const materialsRelations = relations(materials, ({ one }) => ({
  subclass: one(subclasses, {
    fields: [materials.subclassId],
    references: [subclasses.id],
  }),

  uploader: one(users, {
    fields: [materials.uploadedBy],
    references: [users.id],
  }),
}));

export const schedules = mysqlTable(
  "schedules",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),

    subclassId: varchar("subclass_id", { length: 36 })
      .notNull()
      .references(() => subclasses.id, {
        onDelete: "cascade",
      }),

    // 1 (Senin) sampai 7 (Minggu). Untuk jadwal satu tanggal, diisi otomatis dari `date`.
    weekday: int("weekday").notNull(),

    // Kosong: jadwal berulang tiap minggu. Terisi: jadwal hanya pada tanggal itu.
    date: date("date", { mode: "string" }),

    startTime: time("start_time").notNull(),

    endTime: time("end_time").notNull(),

    // Cara kuliah berlangsung. Jadwal lama dan jadwal yang dibuat tanpa status menjadi offline.
    status: mysqlEnum("status", ["offline", "online", "hybrid"]).notNull().default("offline"),

    // Keterangan bebas, misalnya nomor ruangan atau tautan rapat. Maksimal 250 karakter.
    note: text("note"),

    createdAt: timestamp("created_at").notNull().defaultNow(),

    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  (table) => [
    // Jadwal satu subkelas, urut hari lalu jam mulai.
    index("schedules_subclass_weekday_idx").on(table.subclassId, table.weekday, table.startTime),

    // Kalender menyaring jadwal satu tanggal per subkelas (`date IS NULL` atau rentang `date`).
    index("schedules_subclass_date_idx").on(table.subclassId, table.date),

    check("schedules_weekday_check", sql`${table.weekday} BETWEEN 1 AND 7`),

    check("schedules_time_check", sql`${table.endTime} > ${table.startTime}`),

    check(
      "schedules_date_weekday_check",
      sql`${table.date} IS NULL OR WEEKDAY(${table.date}) + 1 = ${table.weekday}`,
    ),

    check("schedules_note_length_check", sql`CHAR_LENGTH(${table.note}) <= 250`),
  ],
);

export const schedulesRelations = relations(schedules, ({ one, many }) => ({
  subclass: one(subclasses, {
    fields: [schedules.subclassId],
    references: [subclasses.id],
  }),
  exceptions: many(scheduleExceptions),
  reminders: many(scheduleReminders),
}));

/**
 * Pengingat pertemuan yang sudah dikirim worker. Kunci utamanya membuat satu pertemuan
 * hanya bisa diklaim sekali; pertemuan yang dipindah ke waktu lain dihitung baru.
 */
export const scheduleReminders = mysqlTable(
  "schedule_reminders",
  {
    scheduleId: varchar("schedule_id", { length: 36 })
      .notNull()
      .references(() => schedules.id, {
        onDelete: "cascade",
      }),

    // Waktu mulai pertemuan yang diingatkan, dalam UTC.
    startsAt: timestamp("starts_at").notNull(),

    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.scheduleId, table.startsAt] })],
);

export const scheduleRemindersRelations = relations(scheduleReminders, ({ one }) => ({
  schedule: one(schedules, {
    fields: [scheduleReminders.scheduleId],
    references: [schedules.id],
  }),
}));

/**
 * Pengecualian satu pertemuan dari jadwal mingguan: dipindah ke tanggal atau jam lain,
 * atau ditiadakan. Pertemuan minggu lain tidak ikut berubah.
 *
 * `originalDate` adalah tanggal pertemuan aslinya (harinya sama dengan `weekday` jadwal).
 * Bila `cancelled` false, kolom `date`, `startTime`, `endTime`, dan `status` wajib terisi
 * dan menjadi isi pertemuan pengganti. Bila `cancelled` true, kolom itu dikosongkan.
 */
export const scheduleExceptions = mysqlTable(
  "schedule_exceptions",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),

    scheduleId: varchar("schedule_id", { length: 36 })
      .notNull()
      .references(() => schedules.id, {
        onDelete: "cascade",
      }),

    originalDate: date("original_date", { mode: "string" }).notNull(),

    cancelled: boolean("cancelled").notNull().default(false),

    date: date("date", { mode: "string" }),

    startTime: time("start_time"),

    endTime: time("end_time"),

    status: mysqlEnum("status", ["offline", "online", "hybrid"]),

    note: text("note"),

    createdAt: timestamp("created_at").notNull().defaultNow(),

    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  (table) => [
    // Satu pertemuan hanya punya satu pengecualian.
    uniqueIndex("schedule_exceptions_schedule_original_unique").on(
      table.scheduleId,
      table.originalDate,
    ),

    // Kalender mencari pertemuan pengganti menurut tanggal barunya.
    index("schedule_exceptions_date_idx").on(table.date),

    check(
      "schedule_exceptions_fields_check",
      sql`${table.cancelled} OR (${table.date} IS NOT NULL AND ${table.startTime} IS NOT NULL AND ${table.endTime} IS NOT NULL AND ${table.status} IS NOT NULL)`,
    ),

    check(
      "schedule_exceptions_time_check",
      sql`${table.startTime} IS NULL OR ${table.endTime} IS NULL OR ${table.endTime} > ${table.startTime}`,
    ),

    check("schedule_exceptions_note_length_check", sql`CHAR_LENGTH(${table.note}) <= 250`),
  ],
);

export const scheduleExceptionsRelations = relations(scheduleExceptions, ({ one }) => ({
  schedule: one(schedules, {
    fields: [scheduleExceptions.scheduleId],
    references: [schedules.id],
  }),
}));

export const assignments = mysqlTable(
  "assignments",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),

    subclassId: varchar("subclass_id", { length: 36 })
      .notNull()
      .references(() => subclasses.id, {
        onDelete: "cascade",
      }),

    title: varchar("title", { length: 150 }).notNull(),

    description: text("description"),

    createdBy: varchar("created_by", { length: 36 }).references(() => users.id, {
      onDelete: "set null",
    }),

    dueAt: timestamp("due_at").notNull(),

    createdAt: timestamp("created_at").notNull().defaultNow(),

    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  (table) => [
    // Tugas satu subkelas, urut tenggat.
    index("assignments_subclass_due_idx").on(table.subclassId, table.dueAt),

    index("assignments_created_by_idx").on(table.createdBy),

    index("assignments_due_at_idx").on(table.dueAt),

    check("assignments_description_length_check", sql`CHAR_LENGTH(${table.description}) <= 250`),
  ],
);

export const assignmentsRelations = relations(assignments, ({ one, many }) => ({
  subclass: one(subclasses, {
    fields: [assignments.subclassId],
    references: [subclasses.id],
  }),

  creator: one(users, {
    fields: [assignments.createdBy],
    references: [users.id],
  }),

  reminders: many(assignmentReminders),

  progress: many(assignmentProgress),
}));

export const assignmentReminders = mysqlTable(
  "assignment_reminders",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),

    assignmentId: varchar("assignment_id", { length: 36 })
      .notNull()
      .references(() => assignments.id, {
        onDelete: "cascade",
      }),

    remindAt: timestamp("remind_at").notNull(),

    sentAt: timestamp("sent_at"),

    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("assignment_reminders_assignment_remind_uidx").on(
      table.assignmentId,
      table.remindAt,
    ),

    // Pengingat yang belum terkirim dan sudah waktunya, urut waktu: satu indeks untuk
    // saringan `sent_at IS NULL` dan `remind_at <= ?` sekaligus urutannya.
    index("assignment_reminders_due_idx").on(table.sentAt, table.remindAt),
  ],
);

export const assignmentRemindersRelations = relations(assignmentReminders, ({ one }) => ({
  assignment: one(assignments, {
    fields: [assignmentReminders.assignmentId],
    references: [assignments.id],
  }),
}));

/**
 * Status pengerjaan tugas milik tiap anggota kelas (`todo`, `doing`, `done`).
 * Tugas yang belum memiliki baris untuk seorang anggota otomatis dianggap `todo`.
 */
export const assignmentProgress = mysqlTable(
  "assignment_progress",
  {
    assignmentId: varchar("assignment_id", { length: 36 })
      .notNull()
      .references(() => assignments.id, {
        onDelete: "cascade",
      }),

    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => users.id, {
        onDelete: "restrict",
      }),

    status: mysqlEnum("status", ["todo", "doing", "done"]).notNull().default("todo"),

    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  (table) => [
    primaryKey({
      columns: [table.assignmentId, table.userId],
    }),

    index("assignment_progress_user_id_idx").on(table.userId),
  ],
);

export const assignmentProgressRelations = relations(assignmentProgress, ({ one }) => ({
  assignment: one(assignments, {
    fields: [assignmentProgress.assignmentId],
    references: [assignments.id],
  }),

  user: one(users, {
    fields: [assignmentProgress.userId],
    references: [users.id],
  }),
}));
