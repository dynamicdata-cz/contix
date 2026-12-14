CREATE TABLE "vuln_exception_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"cve_id" varchar(40),
	"product" varchar(500),
	"version" varchar(255),
	"version_mode" varchar(10) DEFAULT 'exact' NOT NULL,
	"scope" varchar(10) DEFAULT 'company' NOT NULL,
	"status" varchar(20) DEFAULT 'false_positive' NOT NULL,
	"reason" text NOT NULL,
	"until" date,
	"auto_apply" boolean DEFAULT true NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"last_applied_at" timestamp with time zone,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "asset_vulnerabilities" ADD COLUMN "exception_rule_id" uuid;--> statement-breakpoint
ALTER TABLE "vuln_exception_rules" ADD CONSTRAINT "vuln_exception_rules_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vuln_exception_rules" ADD CONSTRAINT "vuln_exception_rules_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "vuln_exception_rules_company_idx" ON "vuln_exception_rules" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "vuln_exception_rules_cve_idx" ON "vuln_exception_rules" USING btree ("cve_id");--> statement-breakpoint
ALTER TABLE "asset_vulnerabilities" ADD CONSTRAINT "asset_vulnerabilities_exception_rule_id_vuln_exception_rules_id_fk" FOREIGN KEY ("exception_rule_id") REFERENCES "public"."vuln_exception_rules"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "asset_vuln_exception_rule_idx" ON "asset_vulnerabilities" USING btree ("exception_rule_id");