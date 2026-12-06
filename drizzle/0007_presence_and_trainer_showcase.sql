ALTER TABLE `users` ADD COLUMN `last_seen_at` integer;
--> statement-breakpoint
ALTER TABLE `users` ADD COLUMN `presence_hidden` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
CREATE TABLE `user_profiles` (
	`user_id` integer PRIMARY KEY NOT NULL,
	`currently_playing` text DEFAULT '' NOT NULL,
	`completed_games` text DEFAULT '[]' NOT NULL,
	`pkvault_saves` text DEFAULT '[]' NOT NULL,
	`favorite_pokemon_id` integer,
	`favorite_pokemon_name` text DEFAULT '' NOT NULL
);
