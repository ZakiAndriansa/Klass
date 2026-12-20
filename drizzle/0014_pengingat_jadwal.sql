CREATE TABLE `schedule_reminders` (
	`schedule_id` varchar(36) NOT NULL,
	`starts_at` timestamp NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `schedule_reminders_schedule_id_starts_at_pk` PRIMARY KEY(`schedule_id`,`starts_at`)
);
--> statement-breakpoint
ALTER TABLE `schedule_reminders` ADD CONSTRAINT `schedule_reminders_schedule_id_schedules_id_fk` FOREIGN KEY (`schedule_id`) REFERENCES `schedules`(`id`) ON DELETE cascade ON UPDATE no action;