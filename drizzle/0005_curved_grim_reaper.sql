CREATE TABLE `agent_actions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`eventId` int NOT NULL,
	`userId` int NOT NULL,
	`agentName` varchar(128) NOT NULL,
	`actionType` varchar(128) NOT NULL,
	`payload` json,
	`reasoningSummary` text,
	`deterministic` boolean NOT NULL DEFAULT false,
	`status` enum('pending','executed','failed') NOT NULL DEFAULT 'pending',
	`error` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`executedAt` timestamp,
	CONSTRAINT `agent_actions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `agent_events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`eventType` varchar(128) NOT NULL,
	`payload` json,
	`sourceAction` varchar(255),
	`status` enum('pending','processing','completed','failed') NOT NULL DEFAULT 'pending',
	`error` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`completedAt` timestamp,
	CONSTRAINT `agent_events_id` PRIMARY KEY(`id`)
);
