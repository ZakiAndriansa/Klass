CREATE TABLE `schedule_exceptions` (
	`id` varchar(36) NOT NULL,
	`schedule_id` varchar(36) NOT NULL,
	`original_date` date NOT NULL,
	`cancelled` boolean NOT NULL DEFAULT false,
	`date` date,
	`start_time` time,
	`end_time` time,
	`status` enum('offline','online','hybrid'),
	`note` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `schedule_exceptions_id` PRIMARY KEY(`id`),
	CONSTRAINT `schedule_exceptions_schedule_original_unique` UNIQUE(`schedule_id`,`original_date`),
	CONSTRAINT `schedule_exceptions_fields_check` CHECK(`schedule_exceptions`.`cancelled` OR (`schedule_exceptions`.`date` IS NOT NULL AND `schedule_exceptions`.`start_time` IS NOT NULL AND `schedule_exceptions`.`end_time` IS NOT NULL AND `schedule_exceptions`.`status` IS NOT NULL)),
	CONSTRAINT `schedule_exceptions_time_check` CHECK(`schedule_exceptions`.`start_time` IS NULL OR `schedule_exceptions`.`end_time` IS NULL OR `schedule_exceptions`.`end_time` > `schedule_exceptions`.`start_time`),
	CONSTRAINT `schedule_exceptions_note_length_check` CHECK(CHAR_LENGTH(`schedule_exceptions`.`note`) <= 250)
);
--> statement-breakpoint
ALTER TABLE `schedules` ADD `date` date;--> statement-breakpoint
ALTER TABLE `subclasses` ADD `color` varchar(7) DEFAULT '#3B82F6' NOT NULL;--> statement-breakpoint
UPDATE `subclasses` AS `s` JOIN (SELECT `id`, ROW_NUMBER() OVER (PARTITION BY `class_id` ORDER BY `created_at`, `id`) - 1 AS `urutan` FROM `subclasses`) AS `u` ON `u`.`id` = `s`.`id` SET `s`.`color` = ELT(MOD(`u`.`urutan`, 8) + 1, '#3B82F6', '#EF4444', '#22C55E', '#F97316', '#8B5CF6', '#14B8A6', '#EC4899', '#EAB308');--> statement-breakpoint
ALTER TABLE `schedule_exceptions` ADD CONSTRAINT `schedule_exceptions_schedule_id_schedules_id_fk` FOREIGN KEY (`schedule_id`) REFERENCES `schedules`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `schedule_exceptions_date_idx` ON `schedule_exceptions` (`date`);--> statement-breakpoint
ALTER TABLE `subclasses` ADD CONSTRAINT `subclasses_color_check` CHECK (REGEXP_LIKE(`subclasses`.`color`, '^#[0-9A-F]{6}$', 'c'));