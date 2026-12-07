import { relations, sql } from "drizzle-orm";

import {
  bigint,
  check,
  customType,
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

import { users } from "./auth";
import { classes } from "./class";

/** Isi foto materi (MEDIUMBLOB, maksimal 16 MB per baris). Batas unggahan aplikasi 5 MB. */
const mediumblob = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "mediumblob";
  },
});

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

    createdAt: timestamp("created_at").notNull().defaultNow(),

    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  // Daftar subkelas satu kelas, urut nama.
  (table) => [index("subclasses_class_name_idx").on(table.classId, table.name)],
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

    weekday: int("weekday").notNull(),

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

    check("schedules_weekday_check", sql`${table.weekday} BETWEEN 1 AND 7`),

    check("schedules_note_length_check", sql`CHAR_LENGTH(${table.note}) <= 250`),
  ],
);

export const schedulesRelations = relations(schedules, ({ one }) => ({
  subclass: one(subclasses, {
    fields: [schedules.subclassId],
    references: [subclasses.id],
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
