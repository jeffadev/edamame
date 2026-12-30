CREATE TABLE `problems` (
	`id` text PRIMARY KEY NOT NULL,
	`fingerprint` text NOT NULL,
	`first_seen_at` integer NOT NULL,
	`last_seen_at` integer NOT NULL,
	`count` integer DEFAULT 1 NOT NULL,
	`source` text NOT NULL,
	`level` text NOT NULL,
	`kind` text NOT NULL,
	`where` text NOT NULL,
	`error_name` text,
	`message` text,
	`message_is_ours` integer DEFAULT false NOT NULL,
	`stack` text,
	`stderr` text,
	`context` text NOT NULL,
	`pea_id` text,
	`turn_id` text,
	`shared_at` integer
);
--> statement-breakpoint
CREATE INDEX `problems_fingerprint` ON `problems` (`fingerprint`,`first_seen_at`);--> statement-breakpoint
CREATE INDEX `problems_last_seen` ON `problems` (`last_seen_at`);--> statement-breakpoint
ALTER TABLE `settings` ADD `share_diagnostics` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `settings` ADD `install_id` text;--> statement-breakpoint
ALTER TABLE `settings` ADD `sharing_since` integer;