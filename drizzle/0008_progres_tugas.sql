CREATE TABLE `assignment_progress` (
	`assignment_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`status` enum('todo','doing','done') NOT NULL DEFAULT 'todo',
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `assignment_progress_assignment_id_user_id_pk` PRIMARY KEY(`assignment_id`,`user_id`)
);
--> statement-breakpoint
ALTER TABLE `assignment_progress` ADD CONSTRAINT `assignment_progress_assignment_id_assignments_id_fk` FOREIGN KEY (`assignment_id`) REFERENCES `assignments`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `assignment_progress` ADD CONSTRAINT `assignment_progress_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `assignment_progress_user_id_idx` ON `assignment_progress` (`user_id`);