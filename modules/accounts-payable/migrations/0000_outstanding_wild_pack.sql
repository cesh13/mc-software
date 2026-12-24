CREATE TABLE `ap_cost_lines` (
	`id` text PRIMARY KEY NOT NULL,
	`document_id` text NOT NULL,
	`line_no` integer NOT NULL,
	`account_id` text NOT NULL,
	`cost_center_id` text,
	`detail` text NOT NULL,
	`amount` text NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `ap_documents`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`account_id`) REFERENCES `coa_accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ap_cost_lines_uq` ON `ap_cost_lines` (`document_id`,`line_no`);--> statement-breakpoint
CREATE TABLE `ap_document_types` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`effect` text NOT NULL,
	`is_note` integer DEFAULT false NOT NULL,
	`dte_type` text,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ap_document_types_empresa_code_uq` ON `ap_document_types` (`empresa_id`,`code`);--> statement-breakpoint
CREATE TABLE `ap_documents` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`party_id` text NOT NULL,
	`type_id` text NOT NULL,
	`effect` text NOT NULL,
	`is_note` integer NOT NULL,
	`number` text NOT NULL,
	`number_key` text NOT NULL,
	`applies_to_id` text,
	`issue_date` text NOT NULL,
	`received_date` text NOT NULL,
	`due_date` text NOT NULL,
	`tax_period` text,
	`taxable` text NOT NULL,
	`exempt` text NOT NULL,
	`vat` text NOT NULL,
	`vat_withheld` text NOT NULL,
	`vat_perceived` text NOT NULL,
	`income_tax` text NOT NULL,
	`other_charge` text NOT NULL,
	`total` text NOT NULL,
	`order_no` text,
	`withholding_no` text,
	`notes` text,
	`generation_code` text,
	`control_no` text,
	`seal` text,
	`payable_account_id` text,
	`provision_id` text,
	`is_opening` integer DEFAULT false NOT NULL,
	`status` text NOT NULL,
	`void_reason` text,
	`voided_at` text,
	`voided_by` text,
	`reversed_on` text,
	`legacy_key` text,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`party_id`) REFERENCES `pty_parties`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`type_id`) REFERENCES `ap_document_types`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`payable_account_id`) REFERENCES `coa_accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`provision_id`) REFERENCES `ap_provisions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ap_documents_number_uq` ON `ap_documents` (`empresa_id`,`party_id`,`type_id`,`number_key`) WHERE status = 'open';--> statement-breakpoint
CREATE INDEX `ap_documents_received_idx` ON `ap_documents` (`empresa_id`,`received_date`);--> statement-breakpoint
CREATE INDEX `ap_documents_party_idx` ON `ap_documents` (`party_id`);--> statement-breakpoint
CREATE INDEX `ap_documents_applies_idx` ON `ap_documents` (`applies_to_id`);--> statement-breakpoint
CREATE INDEX `ap_documents_provision_idx` ON `ap_documents` (`provision_id`);--> statement-breakpoint
CREATE TABLE `ap_payment_applications` (
	`id` text PRIMARY KEY NOT NULL,
	`payment_id` text NOT NULL,
	`document_id` text NOT NULL,
	`amount` text NOT NULL,
	FOREIGN KEY (`payment_id`) REFERENCES `ap_payments`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`document_id`) REFERENCES `ap_documents`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ap_payment_applications_uq` ON `ap_payment_applications` (`payment_id`,`document_id`);--> statement-breakpoint
CREATE INDEX `ap_payment_applications_doc_idx` ON `ap_payment_applications` (`document_id`);--> statement-breakpoint
CREATE TABLE `ap_payments` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`party_id` text NOT NULL,
	`date` text NOT NULL,
	`reference` text NOT NULL,
	`source` text NOT NULL,
	`bank_document_id` text,
	`counter_account_id` text,
	`reason` text,
	`gl_entry_id` text,
	`status` text NOT NULL,
	`void_reason` text,
	`voided_at` text,
	`voided_by` text,
	`reversed_on` text,
	`legacy_key` text,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`party_id`) REFERENCES `pty_parties`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`counter_account_id`) REFERENCES `coa_accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ap_payments_bank_live_uq` ON `ap_payments` (`bank_document_id`) WHERE status = 'open' and bank_document_id is not null;--> statement-breakpoint
CREATE INDEX `ap_payments_party_idx` ON `ap_payments` (`empresa_id`,`party_id`);--> statement-breakpoint
CREATE TABLE `ap_provisions` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`number` text NOT NULL,
	`date` text NOT NULL,
	`concept` text NOT NULL,
	`gl_entry_id` text,
	`status` text NOT NULL,
	`void_reason` text,
	`voided_at` text,
	`voided_by` text,
	`reversed_on` text,
	`legacy_key` text,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ap_provisions_empresa_number_uq` ON `ap_provisions` (`empresa_id`,`number`);--> statement-breakpoint
CREATE TABLE `ap_quedan_documents` (
	`id` text PRIMARY KEY NOT NULL,
	`quedan_id` text NOT NULL,
	`document_id` text NOT NULL,
	FOREIGN KEY (`quedan_id`) REFERENCES `ap_quedans`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`document_id`) REFERENCES `ap_documents`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ap_quedan_documents_uq` ON `ap_quedan_documents` (`quedan_id`,`document_id`);--> statement-breakpoint
CREATE TABLE `ap_quedans` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`number` text NOT NULL,
	`party_id` text NOT NULL,
	`date` text NOT NULL,
	`pay_on` text NOT NULL,
	`notes` text,
	`status` text NOT NULL,
	`void_reason` text,
	`voided_at` text,
	`voided_by` text,
	`reversed_on` text,
	`legacy_key` text,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`party_id`) REFERENCES `pty_parties`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ap_quedans_empresa_number_uq` ON `ap_quedans` (`empresa_id`,`number`);--> statement-breakpoint
CREATE TABLE `ap_stock_lines` (
	`id` text PRIMARY KEY NOT NULL,
	`document_id` text NOT NULL,
	`line_no` integer NOT NULL,
	`item_id` text NOT NULL,
	`warehouse_id` text NOT NULL,
	`quantity` text NOT NULL,
	`total` text NOT NULL,
	`lot_no` text,
	`expires_on` text,
	FOREIGN KEY (`document_id`) REFERENCES `ap_documents`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ap_stock_lines_uq` ON `ap_stock_lines` (`document_id`,`line_no`);--> statement-breakpoint
CREATE TABLE `ap_supplier_terms` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`party_id` text NOT NULL,
	`account_id` text,
	`expense_account_id` text,
	`credit_days` integer DEFAULT 0 NOT NULL,
	`bank_account` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`party_id`) REFERENCES `pty_parties`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`account_id`) REFERENCES `coa_accounts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`expense_account_id`) REFERENCES `coa_accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ap_supplier_terms_party_uq` ON `ap_supplier_terms` (`empresa_id`,`party_id`);