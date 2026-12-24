CREATE TABLE `dte_attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`document_id` text,
	`contingency_id` text,
	`action` text NOT NULL,
	`outcome` text NOT NULL,
	`code` text,
	`message` text,
	`response` text,
	`at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`document_id`) REFERENCES `dte_documents`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`contingency_id`) REFERENCES `dte_contingencies`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `dte_attempts_document_idx` ON `dte_attempts` (`document_id`,`at`);--> statement-breakpoint
CREATE TABLE `dte_contingencies` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`establishment_id` text NOT NULL,
	`type` text NOT NULL,
	`reason` text NOT NULL,
	`started_at` text NOT NULL,
	`ended_at` text,
	`state` text NOT NULL,
	`seal` text,
	`message` text,
	`created_by` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`establishment_id`) REFERENCES `dte_establishments`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `dte_contingencies_open_uq` ON `dte_contingencies` (`empresa_id`,`establishment_id`) WHERE state = 'abierta';--> statement-breakpoint
CREATE TABLE `dte_documents` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`source` text NOT NULL,
	`source_ref` text NOT NULL,
	`type` text NOT NULL,
	`environment` text NOT NULL,
	`establishment_id` text NOT NULL,
	`control_no` text NOT NULL,
	`generation_code` text NOT NULL,
	`issue_date` text NOT NULL,
	`issue_year` text NOT NULL,
	`issue_time` text NOT NULL,
	`receptor_name` text,
	`total` text NOT NULL,
	`vat` text NOT NULL,
	`state` text NOT NULL,
	`request_hash` text NOT NULL,
	`json` text NOT NULL,
	`signed` text,
	`seal` text,
	`accepted_at` text,
	`reject_code` text,
	`reject_message` text,
	`attempts` integer DEFAULT 0 NOT NULL,
	`next_attempt_at` text,
	`contingency_id` text,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`establishment_id`) REFERENCES `dte_establishments`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`contingency_id`) REFERENCES `dte_contingencies`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `dte_documents_source_uq` ON `dte_documents` (`empresa_id`,`source`,`source_ref`);--> statement-breakpoint
CREATE UNIQUE INDEX `dte_documents_code_uq` ON `dte_documents` (`generation_code`);--> statement-breakpoint
CREATE UNIQUE INDEX `dte_documents_control_uq` ON `dte_documents` (`empresa_id`,`environment`,`issue_year`,`control_no`);--> statement-breakpoint
CREATE INDEX `dte_documents_state_idx` ON `dte_documents` (`empresa_id`,`state`);--> statement-breakpoint
CREATE INDEX `dte_documents_date_idx` ON `dte_documents` (`empresa_id`,`issue_date`);--> statement-breakpoint
CREATE TABLE `dte_establishments` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`name` text NOT NULL,
	`code` text NOT NULL,
	`pos` text NOT NULL,
	`phone` text,
	`address` text,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `dte_establishments_code_uq` ON `dte_establishments` (`empresa_id`,`code`,`pos`);--> statement-breakpoint
CREATE TABLE `dte_invalidations` (
	`id` text PRIMARY KEY NOT NULL,
	`empresa_id` text NOT NULL,
	`document_id` text NOT NULL,
	`generation_code` text NOT NULL,
	`kind` text NOT NULL,
	`reason` text NOT NULL,
	`replacement_id` text,
	`json` text NOT NULL,
	`state` text NOT NULL,
	`seal` text,
	`message` text,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`empresa_id`) REFERENCES `core_empresas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`document_id`) REFERENCES `dte_documents`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`replacement_id`) REFERENCES `dte_documents`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `dte_invalidations_document_idx` ON `dte_invalidations` (`document_id`);