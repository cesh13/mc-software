CREATE TABLE `core_secrets` (
	`empresa_id` text NOT NULL,
	`name` text NOT NULL,
	`value` text NOT NULL,
	`updated_by` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`empresa_id`, `name`),
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
ALTER TABLE `core_empresa_profile` ADD `district_code` text DEFAULT '' NOT NULL;