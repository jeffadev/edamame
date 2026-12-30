CREATE TABLE `logins` (
	`id` text PRIMARY KEY NOT NULL,
	`site` text NOT NULL,
	`fields` text NOT NULL,
	`sealed` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`last_used_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `logins_site_unique` ON `logins` (`site`);--> statement-breakpoint
ALTER TABLE `thread_items` ADD `help_done_at` integer;--> statement-breakpoint
ALTER TABLE `thread_items` ADD `login` text;