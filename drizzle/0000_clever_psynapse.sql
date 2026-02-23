CREATE TABLE IF NOT EXISTS `evaluations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`submissionId` int NOT NULL,
	`taskId` int NOT NULL,
	`correctness` int NOT NULL DEFAULT 0,
	`structure` int NOT NULL DEFAULT 0,
	`reasoning` int NOT NULL DEFAULT 0,
	`completeness` int NOT NULL DEFAULT 0,
	`professionalism` int NOT NULL DEFAULT 0,
	`overallScore` int NOT NULL DEFAULT 0,
	`feedback` text,
	`dimensionFeedback` json,
	`reviewerAgent` varchar(255) NOT NULL DEFAULT 'Senior Consultant',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `evaluations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `interviews` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`status` enum('in_progress','completed') NOT NULL DEFAULT 'in_progress',
	`currentQuestionIndex` int NOT NULL DEFAULT 0,
	`transcript` json,
	`scores` json,
	`feedback` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`completedAt` timestamp,
	CONSTRAINT `interviews_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `messages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`channel` enum('manager','client','senior_consultant','system') NOT NULL DEFAULT 'manager',
	`senderName` varchar(255) NOT NULL,
	`senderRole` varchar(128) NOT NULL,
	`isFromUser` boolean NOT NULL DEFAULT false,
	`content` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `student_profiles` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`companyName` varchar(255) NOT NULL DEFAULT 'Apex Consulting Group',
	`roleName` varchar(255) NOT NULL DEFAULT 'Junior Consultant',
	`track` varchar(64) NOT NULL DEFAULT 'Computer Science',
	`managerName` varchar(255) NOT NULL DEFAULT 'Sarah Chen',
	`clientProject` varchar(255) NOT NULL DEFAULT 'DataFlow Analytics Platform',
	`readinessLevel` enum('not_ready','intern_ready','coop_ready') NOT NULL DEFAULT 'not_ready',
	`interviewCompleted` boolean NOT NULL DEFAULT false,
	`onboardingCompleted` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `student_profiles_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `submissions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`taskId` int NOT NULL,
	`status` enum('pending_review','reviewed','revision_needed','accepted') NOT NULL DEFAULT 'pending_review',
	`snapshotFiles` json,
	`notes` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`reviewedAt` timestamp,
	CONSTRAINT `submissions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `tasks` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`title` varchar(500) NOT NULL,
	`description` text NOT NULL,
	`priority` enum('low','medium','high','critical') NOT NULL DEFAULT 'medium',
	`status` enum('pending','in_progress','submitted','under_review','revision_needed','completed') NOT NULL DEFAULT 'pending',
	`deliverables` json,
	`acceptanceCriteria` json,
	`deadlineAt` timestamp,
	`assignedBy` varchar(255) NOT NULL DEFAULT 'Sarah Chen',
	`orderIndex` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`completedAt` timestamp,
	CONSTRAINT `tasks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `users` (
	`id` int AUTO_INCREMENT NOT NULL,
	`openId` varchar(64) NOT NULL,
	`name` text,
	`email` varchar(320),
	`loginMethod` varchar(64),
	`role` enum('user','admin') NOT NULL DEFAULT 'user',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`lastSignedIn` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_openId_unique` UNIQUE(`openId`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `workspace_files` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`path` varchar(1000) NOT NULL,
	`name` varchar(255) NOT NULL,
	`isDirectory` boolean NOT NULL DEFAULT false,
	`content` text,
	`mimeType` varchar(128) DEFAULT 'text/plain',
	`parentPath` varchar(1000) NOT NULL DEFAULT '/',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `workspace_files_id` PRIMARY KEY(`id`)
);
