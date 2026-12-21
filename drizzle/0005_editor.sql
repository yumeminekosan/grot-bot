ALTER TABLE desks ADD COLUMN auto_publish INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE desks ADD COLUMN skip_site_key INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE drafts ADD COLUMN automatic INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE drafts ADD COLUMN sent_at INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE oauth_pending ADD COLUMN auto_publish INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE signals ADD COLUMN people_watermark TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE signals ADD COLUMN people_next_watermark TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE signals ADD COLUMN people_checked INTEGER NOT NULL DEFAULT 0;
