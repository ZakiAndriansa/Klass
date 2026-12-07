-- Indeks gabungan untuk daftar berhalaman: kolom saringan lalu kolom urutan, jadi MySQL
-- tidak perlu membaca seluruh tabel atau mengurutkan ulang (filesort).
-- Indeks baru dibuat lebih dulu. Indeks lama dipakai foreign key, jadi MySQL menolak
-- menghapusnya sebelum ada indeks pengganti yang diawali kolom yang sama.
CREATE INDEX `class_admin_invites_class_created_idx` ON `class_admin_invites` (`class_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `class_bans_class_created_idx` ON `class_bans` (`class_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `class_members_class_created_idx` ON `class_members` (`class_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `classes_created_by_created_idx` ON `classes` (`created_by`,`created_at`);--> statement-breakpoint
CREATE INDEX `classes_status_listed_name_idx` ON `classes` (`status`,`is_listed`,`name`);--> statement-breakpoint
CREATE INDEX `classes_status_created_idx` ON `classes` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `assignment_reminders_due_idx` ON `assignment_reminders` (`sent_at`,`remind_at`);--> statement-breakpoint
CREATE INDEX `assignments_subclass_due_idx` ON `assignments` (`subclass_id`,`due_at`);--> statement-breakpoint
CREATE INDEX `materials_subclass_created_idx` ON `materials` (`subclass_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `schedules_subclass_weekday_idx` ON `schedules` (`subclass_id`,`weekday`,`start_time`);--> statement-breakpoint
CREATE INDEX `subclasses_class_name_idx` ON `subclasses` (`class_id`,`name`);--> statement-breakpoint
CREATE INDEX `posters_active_sort_idx` ON `posters` (`is_active`,`sort_order`);--> statement-breakpoint
DROP INDEX `classes_created_by_idx` ON `classes`;--> statement-breakpoint
DROP INDEX `assignment_reminders_remind_at_idx` ON `assignment_reminders`;--> statement-breakpoint
DROP INDEX `assignment_reminders_sent_at_idx` ON `assignment_reminders`;--> statement-breakpoint
DROP INDEX `assignments_subclass_id_idx` ON `assignments`;--> statement-breakpoint
DROP INDEX `materials_subclass_id_idx` ON `materials`;--> statement-breakpoint
DROP INDEX `schedules_subclass_id_idx` ON `schedules`;--> statement-breakpoint
DROP INDEX `subclasses_class_id_idx` ON `subclasses`;--> statement-breakpoint
-- Endpoint push peka huruf besar dan kecil (berisi token), jadi kunci uniknya harus
-- membandingkan per byte. Drizzle tidak mencatat collation, maka baris ini ditulis manual.
ALTER TABLE `push_subscriptions` MODIFY `endpoint` varchar(512) COLLATE utf8mb4_bin NOT NULL;
