CREATE TABLE "hardening_bundles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"check_id" varchar(120) NOT NULL,
	"finding_ids" uuid[] NOT NULL,
	"task_id" uuid,
	"garant_user_id" uuid,
	"created_by_id" uuid,
	"closed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "hardening_bundles" ADD CONSTRAINT "hardening_bundles_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hardening_bundles" ADD CONSTRAINT "hardening_bundles_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hardening_bundles" ADD CONSTRAINT "hardening_bundles_garant_user_id_users_id_fk" FOREIGN KEY ("garant_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hardening_bundles" ADD CONSTRAINT "hardening_bundles_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "hardening_bundles_company_idx" ON "hardening_bundles" USING btree ("company_id","check_id");--> statement-breakpoint
CREATE INDEX "hardening_bundles_open_idx" ON "hardening_bundles" USING btree ("closed_at");