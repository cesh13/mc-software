CREATE TABLE `ar_applications` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`document_id` text NOT NULL,
	`receipt_id` text,
	`credit_id` text,
	`amount` text NOT NULL,
	`date` text NOT NULL,
	`reversed_on` text,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`document_id`) REFERENCES `ar_documents`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`receipt_id`) REFERENCES `ar_receipts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`credit_id`) REFERENCES `ar_documents`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `ar_applications_document_idx` ON `ar_applications` (`document_id`);--> statement-breakpoint
CREATE INDEX `ar_applications_receipt_idx` ON `ar_applications` (`receipt_id`);--> statement-breakpoint
CREATE INDEX `ar_applications_credit_idx` ON `ar_applications` (`credit_id`);--> statement-breakpoint
CREATE TABLE `ar_customer_terms` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`party_id` text NOT NULL,
	`credit_limit` text,
	`credit_days` integer DEFAULT 0 NOT NULL,
	`salesperson_id` text,
	`account_id` text,
	`price_list_id` text,
	`is_exempt` integer DEFAULT false NOT NULL,
	`is_suspended` integer DEFAULT false NOT NULL,
	`notes` text,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`party_id`) REFERENCES `pty_parties`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`salesperson_id`) REFERENCES `ar_salespeople`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`account_id`) REFERENCES `coa_accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ar_customer_terms_party_uq` ON `ar_customer_terms` (`empresa_id`,`party_id`);--> statement-breakpoint
CREATE TABLE `ar_deposits` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`number` text NOT NULL,
	`date` text NOT NULL,
	`account_id` text NOT NULL,
	`collector_id` text,
	`reference` text,
	`cash` text NOT NULL,
	`checks` text NOT NULL,
	`total` text NOT NULL,
	`status` text DEFAULT 'vigente' NOT NULL,
	`void_reason` text,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`account_id`) REFERENCES `coa_accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`collector_id`) REFERENCES `ar_salespeople`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ar_deposits_number_uq` ON `ar_deposits` (`empresa_id`,`number`);--> statement-breakpoint
CREATE TABLE `ar_documents` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`kind` text NOT NULL,
	`source` text NOT NULL,
	`source_ref` text,
	`tax_kind` text,
	`party_id` text NOT NULL,
	`number` text NOT NULL,
	`date` text NOT NULL,
	`due_date` text,
	`total` text NOT NULL,
	`concept` text,
	`salesperson_id` text,
	`counter_account_id` text,
	`entry_id` text,
	`status` text DEFAULT 'vigente' NOT NULL,
	`voided_on` text,
	`void_reason` text,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`party_id`) REFERENCES `pty_parties`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`salesperson_id`) REFERENCES `ar_salespeople`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`counter_account_id`) REFERENCES `coa_accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ar_documents_source_live_uq` ON `ar_documents` (`empresa_id`,`source`,`source_ref`) WHERE status = 'vigente' and source_ref is not null;--> statement-breakpoint
CREATE INDEX `ar_documents_party_idx` ON `ar_documents` (`empresa_id`,`party_id`,`date`);--> statement-breakpoint
CREATE TABLE `ar_receipts` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`number` text NOT NULL,
	`client_ref` text,
	`source` text,
	`source_ref` text,
	`party_id` text NOT NULL,
	`date` text NOT NULL,
	`form` text NOT NULL,
	`amount` text NOT NULL,
	`account_id` text NOT NULL,
	`customer_account_id` text NOT NULL,
	`bank` text,
	`check_number` text,
	`check_date` text,
	`check_status` text,
	`deposit_id` text,
	`collector_id` text,
	`reference` text,
	`notes` text,
	`status` text DEFAULT 'vigente' NOT NULL,
	`voided_on` text,
	`void_reason` text,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`party_id`) REFERENCES `pty_parties`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`account_id`) REFERENCES `coa_accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`customer_account_id`) REFERENCES `coa_accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`deposit_id`) REFERENCES `ar_deposits`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`collector_id`) REFERENCES `ar_salespeople`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ar_receipts_number_uq` ON `ar_receipts` (`empresa_id`,`number`);--> statement-breakpoint
CREATE UNIQUE INDEX `ar_receipts_client_ref_uq` ON `ar_receipts` (`empresa_id`,`client_ref`);--> statement-breakpoint
CREATE INDEX `ar_receipts_party_idx` ON `ar_receipts` (`empresa_id`,`party_id`,`date`);--> statement-breakpoint
CREATE TABLE `ar_salespeople` (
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
CREATE UNIQUE INDEX `ar_salespeople_code_uq` ON `ar_salespeople` (`empresa_id`,`code`);