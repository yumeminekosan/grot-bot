ALTER TABLE oauth_pending ADD COLUMN enable_scan INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE job_receipts (singleton INTEGER PRIMARY KEY CHECK(singleton=1), checked INTEGER NOT NULL, attempted INTEGER NOT NULL, succeeded INTEGER NOT NULL);
