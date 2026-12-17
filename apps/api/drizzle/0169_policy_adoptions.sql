CREATE TABLE "policy_company_adoptions" (
	"policy_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"adopted_by_policy_id" uuid,
	"adopted_at" date NOT NULL,
	"adopted_version_id" uuid,
	"note" text,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "policy_company_adoptions_policy_id_company_id_pk" PRIMARY KEY("policy_id","company_id")
);
--> statement-breakpoint
ALTER TABLE "policy_folders" ADD COLUMN "share_with_subsidiaries" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "policy_company_adoptions" ADD CONSTRAINT "policy_company_adoptions_policy_id_policies_id_fk" FOREIGN KEY ("policy_id") REFERENCES "public"."policies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_company_adoptions" ADD CONSTRAINT "policy_company_adoptions_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_company_adoptions" ADD CONSTRAINT "policy_company_adoptions_adopted_by_policy_id_policies_id_fk" FOREIGN KEY ("adopted_by_policy_id") REFERENCES "public"."policies"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_company_adoptions" ADD CONSTRAINT "policy_company_adoptions_adopted_version_id_policy_versions_id_fk" FOREIGN KEY ("adopted_version_id") REFERENCES "public"."policy_versions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_company_adoptions" ADD CONSTRAINT "policy_company_adoptions_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "policy_company_adoptions_company_idx" ON "policy_company_adoptions" USING btree ("company_id");