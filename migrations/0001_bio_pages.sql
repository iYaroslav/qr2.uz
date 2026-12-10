CREATE TABLE `bio_pages` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`draft` text NOT NULL,
	`dirty` integer DEFAULT true NOT NULL,
	`slug` text,
	`slug_key` text,
	`published` text,
	`published_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bio_pages_slug_key` ON `bio_pages` (`slug_key`);--> statement-breakpoint
CREATE INDEX `bio_pages_user` ON `bio_pages` (`user_id`);