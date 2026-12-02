ALTER TABLE "assets" ADD COLUMN "scope_state" varchar(12) DEFAULT 'unassessed' NOT NULL;--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN "scope_reason" text;--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN "scope_reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN "scope_reviewed_by_id" uuid;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_scope_reviewed_by_id_users_id_fk" FOREIGN KEY ("scope_reviewed_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;