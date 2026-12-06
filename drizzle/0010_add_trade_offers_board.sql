CREATE TABLE `trade_offers` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `user_id` integer NOT NULL,
  `want_pokemon_id` integer NOT NULL,
  `want_pokemon_name` text NOT NULL,
  `have_pokemon_id` integer NOT NULL,
  `have_pokemon_name` text NOT NULL,
  `platform` text DEFAULT 'qualquer' NOT NULL,
  `note` text DEFAULT '' NOT NULL,
  `status` text DEFAULT 'aberta' NOT NULL,
  `created_at` integer NOT NULL
);
