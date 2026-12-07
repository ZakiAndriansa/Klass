import "server-only";
import { and, eq } from "drizzle-orm";

import { db } from "@/server/db";
import { classMembers, classes } from "@/server/db/schema/class";
import { subclassPj, subclasses } from "@/server/db/schema/subclass";

type ClassAccessRow = {
  classData: typeof classes.$inferSelect;
  role: (typeof classMembers.$inferSelect)["role"] | null;
};

/**
 * Bahan pemeriksaan izin di `src/server/permissions`, dibaca dalam SATU query.
 *
 * Sebelumnya kelas, keanggotaan, subkelas, dan PJ dibaca satu per satu, jadi tiap
 * request ke materi, jadwal, atau tugas menjalankan sampai empat query sebelum
 * pekerjaan sebenarnya dimulai. Semua kolom yang digabung memakai kunci utama,
 * jadi satu query ini tetap ringan.
 */
export const accessModel = {
  /** Kelas beserta peran `userId` di dalamnya (`null` bila bukan anggota). */
  async forClass(classId: string, userId: string): Promise<ClassAccessRow | null> {
    const [baris] = await db
      .select({ classData: classes, role: classMembers.role })
      .from(classes)
      .leftJoin(
        classMembers,
        and(eq(classMembers.classId, classes.id), eq(classMembers.userId, userId)),
      )
      .where(eq(classes.id, classId))
      .limit(1);
    return baris ?? null;
  },

  /** Subkelas, kelasnya, peran `userId` di kelas itu, dan apakah ia PJ subkelas ini. */
  async forSubclass(subclassId: string, userId: string) {
    const [baris] = await db
      .select({
        subclass: subclasses,
        classData: classes,
        role: classMembers.role,
        pjUserId: subclassPj.userId,
      })
      .from(subclasses)
      .innerJoin(classes, eq(classes.id, subclasses.classId))
      .leftJoin(
        classMembers,
        and(eq(classMembers.classId, classes.id), eq(classMembers.userId, userId)),
      )
      .leftJoin(
        subclassPj,
        and(eq(subclassPj.subclassId, subclasses.id), eq(subclassPj.userId, userId)),
      )
      .where(eq(subclasses.id, subclassId))
      .limit(1);
    if (!baris) return null;
    const { pjUserId, ...sisa } = baris;
    return { ...sisa, isPj: pjUserId !== null };
  },
};
