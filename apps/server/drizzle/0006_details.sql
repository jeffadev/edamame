CREATE TABLE `details` (
	`id` text PRIMARY KEY NOT NULL,
	`label` text NOT NULL,
	`sealed` text NOT NULL,
	`sites` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
