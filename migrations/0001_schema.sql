CREATE TABLE `rankings` (
	`day` text NOT NULL,
	`board` text NOT NULL,
	`at` integer NOT NULL,
	`source` text NOT NULL,
	`items` text NOT NULL,
	PRIMARY KEY(`day`, `board`)
);
--> statement-breakpoint
CREATE TABLE `refreshes` (
	`key` text PRIMARY KEY NOT NULL,
	`at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `series` (
	`name` text PRIMARY KEY NOT NULL,
	`at` integer NOT NULL,
	`points` text NOT NULL
);
