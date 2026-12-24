ALTER TABLE `core_migration_runs` ADD `mode` text DEFAULT 'prueba' NOT NULL;--> statement-breakpoint
ALTER TABLE `core_migration_runs` ADD `trial_id` text;--> statement-breakpoint
ALTER TABLE `core_migration_runs` ADD `backup_id` text;