import { relations, sql } from "drizzle-orm";

import {
  boolean,
  check,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  primaryKey,
  text,
  timestamp,
  varchar,
  uniqueIndex,
} from "drizzle-orm/mysql-core";

import { users } from "./auth";

export const classes = mysqlTable(
  "classes",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),

    name: varchar("name", { length: 150 }).notNull(),

    createdBy: varchar("created_by", { length: 36 }).references(() => users.id, {
      onDelete: "set null",
    }),

    status: mysqlEnum("status", ["pending", "active", "rejected", "archived"])
      .notNull()
      .default("pending"),

    // alasan kenapa kelas ditolak sama superadmin (boleh kosong)
    rejectionReason: text("rejection_reason"),

    isListed: boolean("is_listed").notNull().default(true),

    inviteCode: varchar("invite_code", { length: 32 }).unique(),

    memberLimit: int("member_limit"),

    style: json("style"),

    createdAt: timestamp("created_at").notNull().defaultNow(),

    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  (table) => [
    // Indeks berurutan sama dengan saringan lalu urutan query-nya, jadi MySQL tidak perlu
    // mengurutkan ulang (filesort) atau membaca seluruh tabel:
    // riwayat pengajuan sendiri (`createdBy`, terbaru dulu),
    index("classes_created_by_created_idx").on(table.createdBy, table.createdAt),
    // daftar kelas terdaftar (`status`, `isListed`, urut nama),
    index("classes_status_listed_name_idx").on(table.status, table.isListed, table.name),
    // antrean pengajuan superadmin (`status`, terbaru dulu).
    index("classes_status_created_idx").on(table.status, table.createdAt),

    // biar alasan penolakan maksimal 500 karakter
    check(
      "classes_rejection_reason_length_check",
      sql`CHAR_LENGTH(${table.rejectionReason}) <= 500`,
    ),

    // Batas anggota harus kosong (tanpa batas) atau sesuai rentang API (1-10.000).
    check(
      "classes_member_limit_check",
      sql`${table.memberLimit} IS NULL OR (${table.memberLimit} >= 1 AND ${table.memberLimit} <= 10000)`,
    ),
  ],
);

export const classesRelations = relations(classes, ({ one, many }) => ({
  creator: one(users, {
    fields: [classes.createdBy],
    references: [users.id],
  }),

  members: many(classMembers),

  bans: many(classBans),

  adminInvites: many(classAdminInvites),
}));

export const classMembers = mysqlTable(
  "class_members",
  {
    classId: varchar("class_id", { length: 36 })
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),

    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),

    role: mysqlEnum("role", ["admin", "member"]).notNull().default("member"),

    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({
      columns: [table.classId, table.userId],
    }),

    index("class_members_user_id_idx").on(table.userId),

    // Daftar anggota satu kelas, urut waktu bergabung.
    index("class_members_class_created_idx").on(table.classId, table.createdAt),
  ],
);

export const classMembersRelations = relations(classMembers, ({ one }) => ({
  class: one(classes, {
    fields: [classMembers.classId],
    references: [classes.id],
  }),

  user: one(users, {
    fields: [classMembers.userId],
    references: [users.id],
  }),
}));

export const classBans = mysqlTable(
  "class_bans",
  {
    classId: varchar("class_id", { length: 36 })
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),

    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),

    reason: text("reason"),

    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({
      columns: [table.classId, table.userId],
    }),

    index("class_bans_user_id_idx").on(table.userId),

    // Daftar blokir satu kelas, urut waktu diblokir.
    index("class_bans_class_created_idx").on(table.classId, table.createdAt),

    check("class_bans_reason_length_check", sql`CHAR_LENGTH(${table.reason}) <= 500`),
  ],
);

export const classBansRelations = relations(classBans, ({ one }) => ({
  class: one(classes, {
    fields: [classBans.classId],
    references: [classes.id],
  }),

  user: one(users, {
    fields: [classBans.userId],
    references: [users.id],
  }),
}));

export const classAdminInvites = mysqlTable(
  "class_admin_invites",
  {
    id: varchar("id", { length: 36 })
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),

    classId: varchar("class_id", { length: 36 })
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),

    email: varchar("email", { length: 255 }).notNull(),

    status: mysqlEnum("status", ["pending", "accepted", "revoked"]).notNull().default("pending"),

    invitedBy: varchar("invited_by", { length: 36 }).references(() => users.id, {
      onDelete: "set null",
    }),

    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("class_admin_invites_email_class_uidx").on(table.email, table.classId),

    index("class_admin_invites_invited_by_idx").on(table.invitedBy),

    // Daftar undangan satu kelas, urut waktu diundang.
    index("class_admin_invites_class_created_idx").on(table.classId, table.createdAt),
  ],
);

export const classAdminInvitesRelations = relations(classAdminInvites, ({ one }) => ({
  class: one(classes, {
    fields: [classAdminInvites.classId],
    references: [classes.id],
  }),

  inviter: one(users, {
    fields: [classAdminInvites.invitedBy],
    references: [users.id],
  }),
}));
