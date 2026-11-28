CREATE TABLE `client_report` (
	`id` text PRIMARY KEY NOT NULL,
	`install_id` text NOT NULL,
	`account_id` text NOT NULL,
	`kind` text NOT NULL,
	`app_version` text NOT NULL,
	`version_code` integer NOT NULL,
	`platform` text NOT NULL,
	`os_version` text NOT NULL,
	`device_model` text NOT NULL,
	`device_brand` text NOT NULL,
	`abi` text,
	`route` text NOT NULL,
	`fingerprint` text NOT NULL,
	`stack` text,
	`native_exit` text,
	`breadcrumbs` text NOT NULL,
	`request_ids` text NOT NULL,
	`player` text,
	`captured_at` text NOT NULL,
	`received_at` text NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `account`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `client_report_fingerprint_idx` ON `client_report` (`fingerprint`,`received_at`);--> statement-breakpoint
CREATE INDEX `client_report_received_idx` ON `client_report` (`received_at`);