CREATE TABLE `gl_statement_templates` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`lines` text NOT NULL,
	`base_key` text,
	`is_active` integer DEFAULT true NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `gl_statement_templates_empresa_idx` ON `gl_statement_templates` (`empresa_id`,`is_active`);