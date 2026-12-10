CREATE TABLE `auth_identities` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`provider` text NOT NULL,
	`subject` text NOT NULL,
	`email` text,
	`label` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `auth_identities_provider_subject` ON `auth_identities` (`provider`,`subject`);--> statement-breakpoint
CREATE INDEX `auth_identities_user` ON `auth_identities` (`user_id`);--> statement-breakpoint
CREATE INDEX `auth_identities_email` ON `auth_identities` (`email`);--> statement-breakpoint
CREATE TABLE `email_tokens` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`purpose` text NOT NULL,
	`user_id` text,
	`consent` integer DEFAULT false NOT NULL,
	`lang` text DEFAULT 'ru' NOT NULL,
	`next` text DEFAULT '/app' NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`used_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `email_tokens_expires` ON `email_tokens` (`expires_at`);--> statement-breakpoint
-- users.password_hash → nullable без пересоздания таблицы: DROP TABLE users сработал бы как DELETE
-- и каскадом стёр бы ссылки, сессии и счета (в D1 PRAGMA foreign_keys внутри миграции не выключить).
ALTER TABLE `users` ADD `password_hash_new` text;--> statement-breakpoint
UPDATE `users` SET `password_hash_new` = `password_hash`;--> statement-breakpoint
ALTER TABLE `users` DROP COLUMN `password_hash`;--> statement-breakpoint
ALTER TABLE `users` RENAME COLUMN `password_hash_new` TO `password_hash`;--> statement-breakpoint
-- перенос: у каждого пользователя с телефоном — способ входа phone
INSERT INTO `auth_identities` (`id`, `user_id`, `provider`, `subject`, `email`, `label`, `created_at`)
SELECT 'ph_' || `id`, `id`, 'phone', `phone`, NULL, `phone`, `created_at` FROM `users` WHERE `phone` IS NOT NULL;
