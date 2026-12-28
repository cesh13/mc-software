CREATE TABLE `sal_documents` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`series_id` text NOT NULL,
	`type` text NOT NULL,
	`number` text NOT NULL,
	`client_ref` text,
	`date` text NOT NULL,
	`time` text NOT NULL,
	`party_id` text,
	`customer_name` text NOT NULL,
	`customer` text NOT NULL,
	`condition` text NOT NULL,
	`due_date` text,
	`payment_code` text DEFAULT '01' NOT NULL,
	`payment_ref` text,
	`warehouse_id` text,
	`salesperson_id` text,
	`purchase_order` text,
	`original_id` text,
	`reason` text,
	`notes` text,
	`export_data` text,
	`discount` text DEFAULT '0.00' NOT NULL,
	`taxable` text DEFAULT '0.00' NOT NULL,
	`exempt` text DEFAULT '0.00' NOT NULL,
	`non_subject` text DEFAULT '0.00' NOT NULL,
	`vat` text DEFAULT '0.00' NOT NULL,
	`vat_withheld` text DEFAULT '0.00' NOT NULL,
	`vat_perceived` text DEFAULT '0.00' NOT NULL,
	`freight` text DEFAULT '0.00' NOT NULL,
	`insurance` text DEFAULT '0.00' NOT NULL,
	`total` text DEFAULT '0.00' NOT NULL,
	`total_cost` text DEFAULT '0.00' NOT NULL,
	`vat_rate` text NOT NULL,
	`entry_id` text,
	`status` text DEFAULT 'emitido' NOT NULL,
	`void_reason` text,
	`voided_at` text,
	`voided_by` text,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`series_id`) REFERENCES `sal_series`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`party_id`) REFERENCES `pty_parties`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`warehouse_id`) REFERENCES `inv_warehouses`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sal_documents_number_uq` ON `sal_documents` (`empresa_id`,`series_id`,`number`);--> statement-breakpoint
CREATE UNIQUE INDEX `sal_documents_client_ref_uq` ON `sal_documents` (`empresa_id`,`client_ref`);--> statement-breakpoint
CREATE INDEX `sal_documents_date_idx` ON `sal_documents` (`empresa_id`,`date`);--> statement-breakpoint
CREATE INDEX `sal_documents_party_idx` ON `sal_documents` (`empresa_id`,`party_id`);--> statement-breakpoint
CREATE INDEX `sal_documents_original_idx` ON `sal_documents` (`original_id`);--> statement-breakpoint
CREATE TABLE `sal_item_settings` (
	`item_id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`sales_account_id` text,
	`tax` text DEFAULT 'gravado' NOT NULL,
	`unit_code` text DEFAULT '59' NOT NULL,
	`price` text,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `inv_items`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`sales_account_id`) REFERENCES `coa_accounts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `sal_lines` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`document_id` text NOT NULL,
	`line_no` integer NOT NULL,
	`item_id` text,
	`code` text,
	`description` text NOT NULL,
	`unit_code` text NOT NULL,
	`is_service` integer DEFAULT false NOT NULL,
	`quantity` text NOT NULL,
	`unit_price` text NOT NULL,
	`discount_pct` text DEFAULT '0' NOT NULL,
	`discount` text DEFAULT '0.00' NOT NULL,
	`amount` text DEFAULT '0.00' NOT NULL,
	`vat` text DEFAULT '0.00' NOT NULL,
	`tax` text NOT NULL,
	`lot_no` text,
	`original_line_id` text,
	`stock_movement_id` text,
	`unit_cost` text,
	`total_cost` text,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`document_id`) REFERENCES `sal_documents`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`item_id`) REFERENCES `inv_items`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sal_lines_document_line_uq` ON `sal_lines` (`document_id`,`line_no`);--> statement-breakpoint
CREATE INDEX `sal_lines_item_idx` ON `sal_lines` (`empresa_id`,`item_id`);--> statement-breakpoint
CREATE INDEX `sal_lines_original_idx` ON `sal_lines` (`original_line_id`);--> statement-breakpoint
CREATE TABLE `sal_price_lists` (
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
CREATE UNIQUE INDEX `sal_price_lists_code_uq` ON `sal_price_lists` (`empresa_id`,`code`);--> statement-breakpoint
CREATE TABLE `sal_prices` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`list_id` text NOT NULL,
	`item_id` text NOT NULL,
	`price` text NOT NULL,
	`valid_from` text NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`list_id`) REFERENCES `sal_price_lists`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`item_id`) REFERENCES `inv_items`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sal_prices_uq` ON `sal_prices` (`list_id`,`item_id`,`valid_from`);--> statement-breakpoint
CREATE TABLE `sal_series` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`prefix` text DEFAULT '' NOT NULL,
	`establishment_id` text,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sal_series_code_uq` ON `sal_series` (`empresa_id`,`code`);