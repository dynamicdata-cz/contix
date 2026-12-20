ALTER TABLE "assets" ADD COLUMN "tech_category" varchar(8);--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN "ot_layer" smallint;--> statement-breakpoint
ALTER TABLE "incidents" ADD COLUMN "sk_criteria" jsonb DEFAULT '{}'::jsonb NOT NULL;