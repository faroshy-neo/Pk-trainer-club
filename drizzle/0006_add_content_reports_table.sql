CREATE TABLE `content_reports` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`reporter_id` integer,
	`target_user_id` integer,
	`target_username` text NOT NULL,
	`content_type` text NOT NULL,
	`reason` text NOT NULL,
	`details` text NOT NULL DEFAULT '',
	`status` text NOT NULL DEFAULT 'pendente',
	`created_at` integer NOT NULL
);
