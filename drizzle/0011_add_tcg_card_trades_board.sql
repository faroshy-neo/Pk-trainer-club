CREATE TABLE `tcg_card_trades` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`want_card_id` text NOT NULL,
	`want_card_name` text NOT NULL,
	`want_set_id` text NOT NULL,
	`want_set_name` text NOT NULL,
	`want_rarity` text NOT NULL,
	`have_card_id` text NOT NULL,
	`have_card_name` text NOT NULL,
	`have_set_id` text NOT NULL,
	`have_set_name` text NOT NULL,
	`have_rarity` text NOT NULL,
	`have_copies` integer DEFAULT 1 NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'aberta' NOT NULL,
	`created_at` integer NOT NULL
);
