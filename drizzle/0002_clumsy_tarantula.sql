CREATE TABLE `agent_actions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`eventId` int NOT NULL,
	`agentName` varchar(128) NOT NULL,
	`actionType` varchar(128) NOT NULL,
	`actionPayload` json,
	`reasoningSummary` text,
	`status` enum('pending','executing','completed','failed') NOT NULL DEFAULT 'pending',
	`result` json,
	`error` text,
	`retryCount` int NOT NULL DEFAULT 0,
	`idempotencyKey` varchar(255) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`executedAt` timestamp,
	CONSTRAINT `agent_actions_id` PRIMARY KEY(`id`),
	CONSTRAINT `agent_actions_idempotencyKey_unique` UNIQUE(`idempotencyKey`)
);
--> statement-breakpoint
CREATE TABLE `agent_events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`eventType` varchar(128) NOT NULL,
	`payload` json,
	`sourceAgent` varchar(128),
	`processed` boolean NOT NULL DEFAULT false,
	`processedAt` timestamp,
	`idempotencyKey` varchar(255) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `agent_events_id` PRIMARY KEY(`id`),
	CONSTRAINT `agent_events_idempotencyKey_unique` UNIQUE(`idempotencyKey`)
);
