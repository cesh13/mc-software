CREATE TABLE `fa_assets` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`category_id` text NOT NULL,
	`location_id` text,
	`custodian_id` text,
	`cost_center_id` text,
	`supplier_id` text,
	`model` text,
	`serial` text,
	`warranty` text,
	`notes` text,
	`acquisition_date` text NOT NULL,
	`in_service_date` text,
	`acquisition_cost` text NOT NULL,
	`salvage_value` text DEFAULT '0.00' NOT NULL,
	`is_depreciable` integer DEFAULT true NOT NULL,
	`method` text DEFAULT 'linea_recta' NOT NULL,
	`useful_life_months` integer,
	`asset_account_id` text,
	`accum_account_id` text,
	`expense_account_id` text,
	`loss_account_id` text,
	`opening_accumulated` text DEFAULT '0.00' NOT NULL,
	`opening_installments` integer DEFAULT 0 NOT NULL,
	`opening_period` text,
	`anchor_accumulated` text DEFAULT '0.00' NOT NULL,
	`anchor_installments` integer DEFAULT 0 NOT NULL,
	`retired_on` text,
	`retired_reason` text,
	`is_active` integer DEFAULT true NOT NULL,
	`legacy_key` text,
	`legacy_supplier` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`category_id`) REFERENCES `fa_categories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`location_id`) REFERENCES `fa_locations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`custodian_id`) REFERENCES `fa_custodians`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`cost_center_id`) REFERENCES `gl_cost_centers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`supplier_id`) REFERENCES `pty_parties`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`asset_account_id`) REFERENCES `coa_accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`accum_account_id`) REFERENCES `coa_accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`expense_account_id`) REFERENCES `coa_accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`loss_account_id`) REFERENCES `coa_accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `fa_assets_empresa_code_uq` ON `fa_assets` (`empresa_id`,`code`);--> statement-breakpoint
CREATE INDEX `fa_assets_category_idx` ON `fa_assets` (`category_id`);--> statement-breakpoint
CREATE TABLE `fa_categories` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`asset_account_id` text,
	`accum_account_id` text,
	`expense_account_id` text,
	`loss_account_id` text,
	`default_life_months` integer,
	`is_active` integer DEFAULT true NOT NULL,
	`legacy_key` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`asset_account_id`) REFERENCES `coa_accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`accum_account_id`) REFERENCES `coa_accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`expense_account_id`) REFERENCES `coa_accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`loss_account_id`) REFERENCES `coa_accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `fa_categories_empresa_code_uq` ON `fa_categories` (`empresa_id`,`code`);--> statement-breakpoint
CREATE TABLE `fa_custodians` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`address` text,
	`phone` text,
	`notes` text,
	`employee_id` text,
	`is_active` integer DEFAULT true NOT NULL,
	`legacy_key` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `fa_custodians_empresa_code_uq` ON `fa_custodians` (`empresa_id`,`code`);--> statement-breakpoint
CREATE TABLE `fa_depreciation_lines` (
	`id` text PRIMARY KEY NOT NULL,
	`run_id` text NOT NULL,
	`asset_id` text NOT NULL,
	`amount` text NOT NULL,
	`installments` integer DEFAULT 1 NOT NULL,
	`installment_no` integer NOT NULL,
	`expense_account_id` text,
	`accum_account_id` text,
	`cost_center_id` text,
	FOREIGN KEY (`run_id`) REFERENCES `fa_depreciation_runs`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`asset_id`) REFERENCES `fa_assets`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`expense_account_id`) REFERENCES `coa_accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`accum_account_id`) REFERENCES `coa_accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`cost_center_id`) REFERENCES `gl_cost_centers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `fa_lines_run_asset_uq` ON `fa_depreciation_lines` (`run_id`,`asset_id`);--> statement-breakpoint
CREATE INDEX `fa_lines_asset_idx` ON `fa_depreciation_lines` (`asset_id`);--> statement-breakpoint
CREATE TABLE `fa_depreciation_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`period` text NOT NULL,
	`date` text NOT NULL,
	`concept` text NOT NULL,
	`status` text NOT NULL,
	`total` text NOT NULL,
	`line_count` integer NOT NULL,
	`entry_id` text,
	`entry_label` text,
	`legacy_key` text,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`voided_by` text,
	`voided_at` text,
	`void_reason` text,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `fa_runs_live_period_uq` ON `fa_depreciation_runs` (`empresa_id`,`period`) WHERE status = 'vigente';--> statement-breakpoint
CREATE TABLE `fa_locations` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`notes` text,
	`is_active` integer DEFAULT true NOT NULL,
	`legacy_key` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `fa_locations_empresa_code_uq` ON `fa_locations` (`empresa_id`,`code`);