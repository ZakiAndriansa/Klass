import { relations } from "drizzle-orm";

import { accounts, sessions, users } from "./auth";
import { classAdminInvites, classBans, classMembers, classes } from "./class";
import { userAvatars, userProfiles } from "./profile";
import { assignmentProgress, assignments, materials, subclassPj, subclasses } from "./subclass";
import { pushSubscriptions } from "./website";

/**
 * Relasi lintas-berkas dipusatkan di sini agar antarskemanya tetap satu arah
 * (tidak menimbulkan circular import antara `auth`, `class`, `profile`, dan `subclass`).
 */
export const classesRelations = relations(classes, ({ one, many }) => ({
  creator: one(users, {
    fields: [classes.createdBy],
    references: [users.id],
  }),

  members: many(classMembers),

  bans: many(classBans),

  adminInvites: many(classAdminInvites),

  subclasses: many(subclasses),
}));

export const userProfilesRelations = relations(userProfiles, ({ one }) => ({
  user: one(users, {
    fields: [userProfiles.userId],
    references: [users.id],
  }),
}));

export const userAvatarsRelations = relations(userAvatars, ({ one }) => ({
  user: one(users, {
    fields: [userAvatars.userId],
    references: [users.id],
  }),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  sessions: many(sessions),
  accounts: many(accounts),
  // Opsional 1:1 tanpa argumen `fields/references` di sisi induk agar bertipe nullable.
  profile: one(userProfiles),
  avatar: one(userAvatars),
  createdClasses: many(classes),
  classMemberships: many(classMembers),
  classBans: many(classBans),
  sentAdminInvites: many(classAdminInvites),
  subclassPjs: many(subclassPj),
  uploadedMaterials: many(materials),
  createdAssignments: many(assignments),
  assignmentProgress: many(assignmentProgress),
  pushSubscriptions: many(pushSubscriptions),
}));
