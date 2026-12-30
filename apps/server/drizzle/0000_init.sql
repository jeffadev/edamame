CREATE TABLE `attachments` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `auth_sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`passcode_hash` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `computer_commands` (
	`id` text PRIMARY KEY NOT NULL,
	`pea_id` text NOT NULL,
	`pea_name` text NOT NULL,
	`hue` integer NOT NULL,
	`command` text NOT NULL,
	`cwd` text NOT NULL,
	`status` text NOT NULL,
	`exit_code` integer,
	`duration_ms` integer,
	`output_preview` text DEFAULT '' NOT NULL,
	`started_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `computer_commands_pea` ON `computer_commands` (`pea_id`);--> statement-breakpoint
CREATE TABLE `memories` (
	`id` text PRIMARY KEY NOT NULL,
	`pea_id` text NOT NULL,
	`text` text NOT NULL,
	`kind` text NOT NULL,
	`pinned` integer DEFAULT false NOT NULL,
	`source` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `memories_pea` ON `memories` (`pea_id`);--> statement-breakpoint
CREATE TABLE `segments` (
	`id` text PRIMARY KEY NOT NULL,
	`pea_id` text NOT NULL,
	`text` text NOT NULL,
	`from_at` integer NOT NULL,
	`to_at` integer NOT NULL,
	`folded` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE INDEX `segments_pea` ON `segments` (`pea_id`);--> statement-breakpoint
CREATE TABLE `peas` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`tagline` text DEFAULT '' NOT NULL,
	`personality` text DEFAULT '' NOT NULL,
	`purpose` text DEFAULT '' NOT NULL,
	`model` text NOT NULL,
	`avatar_seed` text NOT NULL,
	`hue` integer NOT NULL,
	`parent_id` text,
	`created_by` text NOT NULL,
	`pinned` integer DEFAULT false NOT NULL,
	`unread_count` integer DEFAULT 0 NOT NULL,
	`last_message` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`epoch` integer DEFAULT 0 NOT NULL,
	`session_id` text,
	`segment_prompt` text,
	`context_tokens` integer DEFAULT 0 NOT NULL,
	`summarized_through_seq` integer DEFAULT 0 NOT NULL,
	`digest` text DEFAULT '' NOT NULL,
	`last_turn_at` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `peas_slug_unique` ON `peas` (`slug`);--> statement-breakpoint
CREATE TABLE `routines` (
	`id` text PRIMARY KEY NOT NULL,
	`pea_id` text NOT NULL,
	`title` text NOT NULL,
	`prompt` text NOT NULL,
	`schedule` text NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`created_by` text NOT NULL,
	`last_run_at` integer,
	`last_status` text,
	`next_run_at` integer,
	`run_count` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `routines_next_run` ON `routines` (`next_run_at`);--> statement-breakpoint
CREATE TABLE `settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`user_name` text,
	`timezone` text,
	`default_model` text,
	`first_pea_done` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE `thread_items` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`id` text NOT NULL,
	`pea_id` text NOT NULL,
	`type` text NOT NULL,
	`turn_id` text,
	`status` text NOT NULL,
	`created_at` integer NOT NULL,
	`role` text,
	`text` text DEFAULT '' NOT NULL,
	`attachments` text DEFAULT '[]' NOT NULL,
	`reactions` text DEFAULT '[]' NOT NULL,
	`note_kind` text,
	`delivered_at` integer,
	`kind` text,
	`tool` text,
	`title` text,
	`input` text,
	`output_preview` text,
	`image_url` text,
	`ended_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `thread_items_id_unique` ON `thread_items` (`id`);--> statement-breakpoint
CREATE INDEX `thread_items_pea_seq` ON `thread_items` (`pea_id`,`seq`);--> statement-breakpoint
CREATE TABLE `usage_events` (
	`id` text PRIMARY KEY NOT NULL,
	`pea_id` text NOT NULL,
	`pea_name` text NOT NULL,
	`hue` integer NOT NULL,
	`turn_id` text NOT NULL,
	`kind` text NOT NULL,
	`model` text NOT NULL,
	`input_tokens` integer NOT NULL,
	`output_tokens` integer NOT NULL,
	`cache_read_tokens` integer NOT NULL,
	`cache_write_tokens` integer NOT NULL,
	`est_cost_usd` real NOT NULL,
	`duration_ms` integer NOT NULL,
	`status` integer NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `usage_events_created` ON `usage_events` (`created_at`);