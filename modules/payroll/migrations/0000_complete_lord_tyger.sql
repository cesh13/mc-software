CREATE TABLE `pay_concept_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`concept_id` text NOT NULL,
	`cost_center_id` text,
	`debit_account_id` text,
	`credit_account_id` text,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`concept_id`) REFERENCES `pay_concepts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`cost_center_id`) REFERENCES `gl_cost_centers`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`debit_account_id`) REFERENCES `coa_accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`credit_account_id`) REFERENCES `coa_accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `pay_concept_accounts_concept_idx` ON `pay_concept_accounts` (`concept_id`);--> statement-breakpoint
CREATE TABLE `pay_concepts` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`system_key` text,
	`affects_isss` integer DEFAULT false NOT NULL,
	`affects_pension` integer DEFAULT false NOT NULL,
	`affects_tax` integer DEFAULT false NOT NULL,
	`sort` integer DEFAULT 500 NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pay_concepts_empresa_code_uq` ON `pay_concepts` (`empresa_id`,`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `pay_concepts_empresa_system_uq` ON `pay_concepts` (`empresa_id`,`system_key`);--> statement-breakpoint
CREATE TABLE `pay_export_files` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`kind` text NOT NULL,
	`period` text NOT NULL,
	`layout_version` text NOT NULL,
	`row_count` integer NOT NULL,
	`sha256` text NOT NULL,
	`generated_by` text NOT NULL,
	`generated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `pay_export_files_empresa_idx` ON `pay_export_files` (`empresa_id`,`generated_at`);--> statement-breakpoint
CREATE TABLE `pay_param_sets` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`kind` text NOT NULL,
	`effective_from` text NOT NULL,
	`value` text NOT NULL,
	`source` text DEFAULT '' NOT NULL,
	`is_confirmed` integer DEFAULT false NOT NULL,
	`confirmed_by` text,
	`confirmed_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pay_param_sets_uq` ON `pay_param_sets` (`empresa_id`,`kind`,`effective_from`);--> statement-breakpoint
CREATE TABLE `pay_absences` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`employee_id` text NOT NULL,
	`kind` text NOT NULL,
	`date_from` text NOT NULL,
	`date_to` text NOT NULL,
	`minutes` integer DEFAULT 0 NOT NULL,
	`note` text,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`employee_id`) REFERENCES `pay_employees`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `pay_absences_employee_idx` ON `pay_absences` (`employee_id`,`date_from`);--> statement-breakpoint
CREATE TABLE `pay_departments` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`cost_center_id` text,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`cost_center_id`) REFERENCES `gl_cost_centers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pay_departments_empresa_code_uq` ON `pay_departments` (`empresa_id`,`code`);--> statement-breakpoint
CREATE TABLE `pay_employees` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`code` text NOT NULL,
	`first_name` text NOT NULL,
	`second_name` text,
	`first_surname` text NOT NULL,
	`second_surname` text,
	`married_surname` text,
	`doc_type` text NOT NULL,
	`doc_number` text,
	`nit` text,
	`isss_number` text,
	`nup` text,
	`birth_date` text,
	`sex` text,
	`phone` text,
	`email` text,
	`address` text,
	`hire_date` text NOT NULL,
	`termination_date` text,
	`department_id` text,
	`position_id` text,
	`pay_type` text NOT NULL,
	`frequency` text NOT NULL,
	`pension` text NOT NULL,
	`is_eventual` integer DEFAULT false NOT NULL,
	`is_foreign` integer DEFAULT false NOT NULL,
	`skip_isss` integer DEFAULT false NOT NULL,
	`skip_recalc` integer DEFAULT false NOT NULL,
	`no_aguinaldo` integer DEFAULT false NOT NULL,
	`has_alimony` integer DEFAULT false NOT NULL,
	`bank_name` text,
	`bank_account` text,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`department_id`) REFERENCES `pay_departments`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`position_id`) REFERENCES `pay_positions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pay_employees_empresa_code_uq` ON `pay_employees` (`empresa_id`,`code`);--> statement-breakpoint
CREATE TABLE `pay_positions` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pay_positions_empresa_code_uq` ON `pay_positions` (`empresa_id`,`code`);--> statement-breakpoint
CREATE TABLE `pay_prior_income` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`employee_id` text NOT NULL,
	`year` integer NOT NULL,
	`taxable` text NOT NULL,
	`withheld` text NOT NULL,
	`note` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`employee_id`) REFERENCES `pay_employees`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pay_prior_income_employee_year_uq` ON `pay_prior_income` (`employee_id`,`year`);--> statement-breakpoint
CREATE TABLE `pay_recurring` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`employee_id` text NOT NULL,
	`concept_id` text NOT NULL,
	`amount` text NOT NULL,
	`schedule` text NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text,
	`total` text,
	`reference` text,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`employee_id`) REFERENCES `pay_employees`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`concept_id`) REFERENCES `pay_concepts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `pay_recurring_employee_idx` ON `pay_recurring` (`employee_id`);--> statement-breakpoint
CREATE TABLE `pay_salaries` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`employee_id` text NOT NULL,
	`effective_from` text NOT NULL,
	`amount` text NOT NULL,
	`reason` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`employee_id`) REFERENCES `pay_employees`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `pay_salaries_employee_idx` ON `pay_salaries` (`employee_id`,`effective_from`);--> statement-breakpoint
CREATE TABLE `pay_vacations` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`employee_id` text NOT NULL,
	`service_from` text NOT NULL,
	`service_to` text NOT NULL,
	`start_date` text NOT NULL,
	`days` integer NOT NULL,
	`run_id` text,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`employee_id`) REFERENCES `pay_employees`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`run_id`) REFERENCES `pay_runs`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `pay_vacations_employee_idx` ON `pay_vacations` (`employee_id`,`start_date`);--> statement-breakpoint
CREATE TABLE `pay_novelties` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`run_id` text NOT NULL,
	`employee_id` text NOT NULL,
	`kind` text NOT NULL,
	`concept_id` text,
	`overtime_code` text,
	`quantity` text,
	`amount` text,
	`note` text,
	`is_active` integer DEFAULT true NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`run_id`) REFERENCES `pay_runs`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`employee_id`) REFERENCES `pay_employees`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`concept_id`) REFERENCES `pay_concepts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `pay_novelties_run_idx` ON `pay_novelties` (`run_id`);--> statement-breakpoint
CREATE TABLE `pay_run_items` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`line_id` text NOT NULL,
	`concept_id` text NOT NULL,
	`kind` text NOT NULL,
	`quantity` text,
	`amount` text NOT NULL,
	`recurring_id` text,
	`note` text,
	`sort` integer NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`line_id`) REFERENCES `pay_run_lines`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`concept_id`) REFERENCES `pay_concepts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `pay_run_items_line_idx` ON `pay_run_items` (`line_id`);--> statement-breakpoint
CREATE INDEX `pay_run_items_recurring_idx` ON `pay_run_items` (`recurring_id`);--> statement-breakpoint
CREATE TABLE `pay_run_lines` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`run_id` text NOT NULL,
	`employee_id` text NOT NULL,
	`department_id` text,
	`cost_center_id` text,
	`pension` text NOT NULL,
	`is_eventual` integer NOT NULL,
	`days_worked` text NOT NULL,
	`salary` text DEFAULT '0.00' NOT NULL,
	`isss_base` text DEFAULT '0.00' NOT NULL,
	`pension_base` text DEFAULT '0.00' NOT NULL,
	`tax_base` text DEFAULT '0.00' NOT NULL,
	`exempt_aguinaldo` text DEFAULT '0.00' NOT NULL,
	`gross` text DEFAULT '0.00' NOT NULL,
	`deductions` text DEFAULT '0.00' NOT NULL,
	`net` text DEFAULT '0.00' NOT NULL,
	`employer_cost` text DEFAULT '0.00' NOT NULL,
	`warnings` text DEFAULT '[]' NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`run_id`) REFERENCES `pay_runs`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`employee_id`) REFERENCES `pay_employees`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`department_id`) REFERENCES `pay_departments`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`cost_center_id`) REFERENCES `gl_cost_centers`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pay_run_lines_run_employee_uq` ON `pay_run_lines` (`run_id`,`employee_id`);--> statement-breakpoint
CREATE INDEX `pay_run_lines_employee_idx` ON `pay_run_lines` (`employee_id`);--> statement-breakpoint
CREATE TABLE `pay_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`type` text NOT NULL,
	`label` text NOT NULL,
	`period` text NOT NULL,
	`fortnight` integer,
	`date_from` text NOT NULL,
	`date_to` text NOT NULL,
	`pay_date` text NOT NULL,
	`status` text NOT NULL,
	`meta` text,
	`params` text,
	`has_unconfirmed_params` integer DEFAULT false NOT NULL,
	`gross` text DEFAULT '0.00' NOT NULL,
	`deductions` text DEFAULT '0.00' NOT NULL,
	`net` text DEFAULT '0.00' NOT NULL,
	`employer_cost` text DEFAULT '0.00' NOT NULL,
	`is_posted` integer DEFAULT false NOT NULL,
	`calculated_by` text,
	`calculated_at` text,
	`closed_by` text,
	`closed_at` text,
	`void_reason` text,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `pay_runs_empresa_period_idx` ON `pay_runs` (`empresa_id`,`period`);