ALTER TABLE "suppliers" ADD COLUMN "wombat_source" jsonb;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "wombat_state" jsonb DEFAULT '{}'::jsonb NOT NULL;