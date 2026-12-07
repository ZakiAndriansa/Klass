ALTER TABLE `schedules` ADD `status` enum('offline','online','hybrid') DEFAULT 'offline' NOT NULL;--> statement-breakpoint
ALTER TABLE `schedules` ADD `note` text;--> statement-breakpoint
ALTER TABLE `schedules` ADD CONSTRAINT `schedules_note_length_check` CHECK (CHAR_LENGTH(`schedules`.`note`) <= 250);