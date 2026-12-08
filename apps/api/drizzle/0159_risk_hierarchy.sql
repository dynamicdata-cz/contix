ALTER TYPE "public"."management_system" ADD VALUE 'enms' BEFORE 'privacy';--> statement-breakpoint
ALTER TABLE "risks" ADD COLUMN "tier" varchar(20) DEFAULT 'operational' NOT NULL;--> statement-breakpoint
ALTER TABLE "risks" ADD COLUMN "parent_id" uuid;--> statement-breakpoint
ALTER TABLE "risks" ADD COLUMN "systems" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "risks" ADD CONSTRAINT "risks_parent_id_risks_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."risks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "risks_parent_idx" ON "risks" USING btree ("parent_id");