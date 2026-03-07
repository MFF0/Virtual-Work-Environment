CREATE TABLE `agent_goals` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`createdByAgent` varchar(128) NOT NULL,
	`title` varchar(500) NOT NULL,
	`description` text NOT NULL,
	`targetMetric` varchar(128) NOT NULL,
	`currentValue` int NOT NULL,
	`targetValue` int NOT NULL,
	`deadline` timestamp,
	`priority` enum('low','medium','high','critical') NOT NULL DEFAULT 'medium',
	`status` enum('active','achieved','failed','retired') NOT NULL DEFAULT 'active',
	`reasoning` text NOT NULL,
	`progressNotes` json,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`achievedAt` timestamp,
	CONSTRAINT `agent_goals_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `agent_rules` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int,
	`createdByAgent` varchar(128) NOT NULL,
	`name` varchar(500) NOT NULL,
	`description` text NOT NULL,
	`ruleType` enum('evaluation_criteria','workflow_trigger','escalation_condition','routing_override') NOT NULL,
	`condition` text NOT NULL,
	`action` text NOT NULL,
	`priority` int NOT NULL DEFAULT 0,
	`status` enum('active','retired','overridden') NOT NULL DEFAULT 'active',
	`reasoning` text NOT NULL,
	`appliedCount` int NOT NULL DEFAULT 0,
	`lastAppliedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `agent_rules_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `agent_workflows` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`createdByAgent` varchar(128) NOT NULL,
	`name` varchar(500) NOT NULL,
	`description` text NOT NULL,
	`objective` text NOT NULL,
	`steps` json NOT NULL,
	`triggerCondition` text,
	`status` enum('proposed','active','completed','retired') NOT NULL DEFAULT 'proposed',
	`reasoning` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `agent_workflows_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `policy_overrides` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`eventId` int NOT NULL,
	`overriddenRule` varchar(255) NOT NULL,
	`originalAction` text NOT NULL,
	`overrideAction` text NOT NULL,
	`votingAgents` json NOT NULL,
	`consensusReached` boolean NOT NULL DEFAULT false,
	`reasoning` text NOT NULL,
	`status` enum('proposed','approved','denied') NOT NULL DEFAULT 'proposed',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `policy_overrides_id` PRIMARY KEY(`id`)
);
