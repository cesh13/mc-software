CREATE TABLE `bnk_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`number` text NOT NULL,
	`name` text NOT NULL,
	`bank_id` text NOT NULL,
	`kind` text NOT NULL,
	`gl_account_id` text NOT NULL,
	`opening_balance` text NOT NULL,
	`opening_date` text NOT NULL,
	`opened_on` text,
	`maturity_date` text,
	`interest_rate` text,
	`next_check_number` text,
	`liof_exempt` integer DEFAULT false NOT NULL,
	`affects_availability` integer DEFAULT true NOT NULL,
	`notes` text,
	`is_active` integer DEFAULT true NOT NULL,
	`legacy_key` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`bank_id`) REFERENCES `bnk_banks`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`gl_account_id`) REFERENCES `coa_accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bnk_accounts_empresa_number_uq` ON `bnk_accounts` (`empresa_id`,`number`);--> statement-breakpoint
CREATE INDEX `bnk_accounts_gl_idx` ON `bnk_accounts` (`empresa_id`,`gl_account_id`);--> statement-breakpoint
CREATE TABLE `bnk_banks` (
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
CREATE UNIQUE INDEX `bnk_banks_empresa_code_uq` ON `bnk_banks` (`empresa_id`,`code`);--> statement-breakpoint
CREATE TABLE `bnk_transaction_types` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`direction` text NOT NULL,
	`entry_type_id` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`entry_type_id`) REFERENCES `gl_entry_types`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bnk_transaction_types_empresa_code_uq` ON `bnk_transaction_types` (`empresa_id`,`code`);--> statement-breakpoint
CREATE TABLE `bnk_document_lines` (
	`id` text PRIMARY KEY NOT NULL,
	`document_id` text NOT NULL,
	`line_no` integer NOT NULL,
	`account_id` text NOT NULL,
	`cost_center_id` text,
	`detail` text NOT NULL,
	`debit` text NOT NULL,
	`credit` text NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `bnk_documents`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`account_id`) REFERENCES `coa_accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bnk_document_lines_uq` ON `bnk_document_lines` (`document_id`,`line_no`);--> statement-breakpoint
CREATE TABLE `bnk_documents` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`account_id` text NOT NULL,
	`type_id` text NOT NULL,
	`kind` text NOT NULL,
	`direction` text NOT NULL,
	`number` text NOT NULL,
	`number_key` text NOT NULL,
	`date` text NOT NULL,
	`period` text NOT NULL,
	`amount` text NOT NULL,
	`liof_amount` text NOT NULL,
	`payee_name` text,
	`concept` text NOT NULL,
	`party_id` text,
	`dest_account_id` text,
	`post_dated_for` text,
	`status` text NOT NULL,
	`void_reason` text,
	`voided_at` text,
	`voided_by` text,
	`reversed_on` text,
	`origin` text NOT NULL,
	`gl_entry_id` text,
	`owns_entry` integer NOT NULL,
	`gl_line_id` text,
	`printed_at` text,
	`signed_on` text,
	`delivered_on` text,
	`received_by` text,
	`cashed` integer DEFAULT false NOT NULL,
	`legacy_key` text,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`account_id`) REFERENCES `bnk_accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`type_id`) REFERENCES `bnk_transaction_types`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`party_id`) REFERENCES `pty_parties`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`dest_account_id`) REFERENCES `bnk_accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bnk_documents_check_uq` ON `bnk_documents` (`account_id`,`number_key`) WHERE kind = 'check';--> statement-breakpoint
CREATE UNIQUE INDEX `bnk_documents_number_uq` ON `bnk_documents` (`account_id`,`type_id`,`period`,`number_key`) WHERE kind <> 'check' and status = 'issued';--> statement-breakpoint
CREATE UNIQUE INDEX `bnk_documents_line_uq` ON `bnk_documents` (`gl_line_id`) WHERE gl_line_id is not null and status = 'issued';--> statement-breakpoint
CREATE INDEX `bnk_documents_empresa_date_idx` ON `bnk_documents` (`empresa_id`,`date`);--> statement-breakpoint
CREATE INDEX `bnk_documents_account_date_idx` ON `bnk_documents` (`account_id`,`date`);--> statement-breakpoint
CREATE INDEX `bnk_documents_dest_idx` ON `bnk_documents` (`dest_account_id`,`date`);--> statement-breakpoint
CREATE INDEX `bnk_documents_entry_idx` ON `bnk_documents` (`gl_entry_id`);--> statement-breakpoint
CREATE TABLE `bnk_reconciliation_items` (
	`id` text PRIMARY KEY NOT NULL,
	`reconciliation_id` text NOT NULL,
	`account_id` text NOT NULL,
	`document_id` text NOT NULL,
	FOREIGN KEY (`reconciliation_id`) REFERENCES `bnk_reconciliations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`account_id`) REFERENCES `bnk_accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`document_id`) REFERENCES `bnk_documents`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bnk_reconciliation_items_uq` ON `bnk_reconciliation_items` (`account_id`,`document_id`);--> statement-breakpoint
CREATE INDEX `bnk_reconciliation_items_rec_idx` ON `bnk_reconciliation_items` (`reconciliation_id`);--> statement-breakpoint
CREATE TABLE `bnk_reconciliations` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`account_id` text NOT NULL,
	`period` text NOT NULL,
	`statement_balance` text NOT NULL,
	`prepared_by` text,
	`reviewed_by` text,
	`approved_by` text,
	`status` text NOT NULL,
	`closed_at` text,
	`closed_by` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`account_id`) REFERENCES `bnk_accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bnk_reconciliations_uq` ON `bnk_reconciliations` (`account_id`,`period`);