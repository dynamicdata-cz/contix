ALTER TABLE "incidents" ADD COLUMN "dora_criteria" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "incidents" ADD COLUMN "dora_classified_at" timestamp with time zone;