ALTER TABLE desks ADD COLUMN model_provider TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE desks ADD COLUMN model_url TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE desks ADD COLUMN model_protocol TEXT NOT NULL DEFAULT 'openai';
