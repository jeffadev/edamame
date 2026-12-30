CREATE TABLE `cards` (
	`id` text PRIMARY KEY NOT NULL,
	`label` text NOT NULL,
	`brand` text NOT NULL,
	`last4` text NOT NULL,
	`exp_month` integer NOT NULL,
	`exp_year` integer NOT NULL,
	`asks_first` integer DEFAULT true NOT NULL,
	`sites` text DEFAULT '[]' NOT NULL,
	`sealed` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`last_used_at` integer
);
--> statement-breakpoint
ALTER TABLE `thread_items` ADD `approval` text;