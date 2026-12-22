ALTER TABLE `inv_documents` ADD `source` text;--> statement-breakpoint
ALTER TABLE `inv_documents` ADD `source_ref` text;--> statement-breakpoint
CREATE UNIQUE INDEX `inv_documents_source_live_uq` ON `inv_documents` (`empresa_id`,`source`,`source_ref`) WHERE status = 'aplicado' and source is not null;--> statement-breakpoint
ALTER TABLE `inv_movements` ADD `return_of` text;--> statement-breakpoint
CREATE INDEX `inv_movements_return_idx` ON `inv_movements` (`return_of`);