CREATE TABLE "tscopix_submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"connection_id" uuid NOT NULL,
	"idempotency_key" varchar(200) NOT NULL,
	"body_hash" varchar(64) NOT NULL,
	"run_id" uuid,
	"status" integer NOT NULL,
	"response" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sec_test_runs" ADD COLUMN "external_id" varchar(120);--> statement-breakpoint
ALTER TABLE "sec_test_scopes" ADD COLUMN "engagement_code" varchar(60);--> statement-breakpoint
ALTER TABLE "sec_test_scopes" ADD COLUMN "authorization_ref" varchar(120);--> statement-breakpoint
ALTER TABLE "tscopix_submissions" ADD CONSTRAINT "tscopix_submissions_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tscopix_submissions" ADD CONSTRAINT "tscopix_submissions_connection_id_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tscopix_submissions" ADD CONSTRAINT "tscopix_submissions_run_id_sec_test_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."sec_test_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "tscopix_submissions_key_uq" ON "tscopix_submissions" USING btree ("connection_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "tscopix_submissions_company_idx" ON "tscopix_submissions" USING btree ("company_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "sec_test_runs_external_uq" ON "sec_test_runs" USING btree ("company_id","source","external_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sec_test_scopes_engagement_uq" ON "sec_test_scopes" USING btree ("company_id","engagement_code");