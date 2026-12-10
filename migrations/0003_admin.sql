CREATE TABLE `admin_audit` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`admin_id` text NOT NULL,
	`ts` integer NOT NULL,
	`action` text NOT NULL,
	`target_type` text DEFAULT '' NOT NULL,
	`target_id` text DEFAULT '' NOT NULL,
	`before` text,
	`after` text
);
--> statement-breakpoint
CREATE INDEX `admin_audit_ts` ON `admin_audit` (`ts`);--> statement-breakpoint
CREATE INDEX `admin_audit_target` ON `admin_audit` (`target_type`,`target_id`);--> statement-breakpoint
CREATE TABLE `admin_backup_codes` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`code_hash` text NOT NULL,
	`used_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `admin_backup_codes_user` ON `admin_backup_codes` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `admin_backup_codes_hash` ON `admin_backup_codes` (`code_hash`);--> statement-breakpoint
CREATE TABLE `admin_totp` (
	`user_id` text PRIMARY KEY NOT NULL,
	`secret_enc` text NOT NULL,
	`confirmed_at` integer,
	`last_step` integer DEFAULT 0 NOT NULL,
	`failed` integer DEFAULT 0 NOT NULL,
	`locked_until` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `user_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` text NOT NULL,
	`ts` integer NOT NULL,
	`type` text NOT NULL,
	`meta` text DEFAULT '{}' NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `user_events_user_ts` ON `user_events` (`user_id`,`ts`);--> statement-breakpoint
CREATE INDEX `user_events_ts` ON `user_events` (`ts`);--> statement-breakpoint
CREATE TABLE `user_segments` (
	`user_id` text PRIMARY KEY NOT NULL,
	`segment` text NOT NULL,
	`paying` integer DEFAULT false NOT NULL,
	`expiring` integer DEFAULT false NOT NULL,
	`at_limit` integer DEFAULT false NOT NULL,
	`last_active_at` integer,
	`events7` integer DEFAULT 0 NOT NULL,
	`events30` integer DEFAULT 0 NOT NULL,
	`clicks30` integer DEFAULT 0 NOT NULL,
	`clicks_prev30` integer DEFAULT 0 NOT NULL,
	`computed_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `user_segments_segment` ON `user_segments` (`segment`);--> statement-breakpoint
ALTER TABLE `sessions` ADD `kind` text DEFAULT 'site' NOT NULL;--> statement-breakpoint
ALTER TABLE `sessions` ADD `mfa_at` integer;--> statement-breakpoint
ALTER TABLE `users` ADD `blocked_at` integer;--> statement-breakpoint
ALTER TABLE `users` ADD `blocked_reason` text;--> statement-breakpoint
ALTER TABLE `users` ADD `last_seen_at` integer;--> statement-breakpoint
CREATE INDEX `users_created` ON `users` (`created_at`);--> statement-breakpoint
CREATE INDEX `clicks_ts` ON `clicks` (`ts`);