CREATE TABLE `inv_count_lines` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`session_id` text NOT NULL,
	`line_no` integer NOT NULL,
	`item_id` text NOT NULL,
	`lot_no` text,
	`expires_on` text,
	`counted_qty` text,
	`system_qty` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`session_id`) REFERENCES `inv_count_sessions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`item_id`) REFERENCES `inv_items`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `inv_count_lines_session_line_uq` ON `inv_count_lines` (`session_id`,`line_no`);--> statement-breakpoint
CREATE TABLE `inv_count_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`number` text NOT NULL,
	`date` text NOT NULL,
	`warehouse_id` text NOT NULL,
	`group_id` text,
	`notes` text,
	`status` text NOT NULL,
	`in_document_id` text,
	`out_document_id` text,
	`approved_at` text,
	`approved_by` text,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`warehouse_id`) REFERENCES `inv_warehouses`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`group_id`) REFERENCES `inv_groups`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`in_document_id`) REFERENCES `inv_documents`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`out_document_id`) REFERENCES `inv_documents`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `inv_count_sessions_empresa_number_uq` ON `inv_count_sessions` (`empresa_id`,`number`);--> statement-breakpoint
CREATE INDEX `inv_count_sessions_empresa_date_idx` ON `inv_count_sessions` (`empresa_id`,`date`);