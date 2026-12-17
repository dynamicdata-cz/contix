CREATE TABLE "policy_companies" (
	"policy_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"audience" jsonb,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "policy_companies_policy_id_company_id_pk" PRIMARY KEY("policy_id","company_id")
);
--> statement-breakpoint
ALTER TABLE "policies" ADD COLUMN "share_with_subsidiaries" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "policy_companies" ADD CONSTRAINT "policy_companies_policy_id_policies_id_fk" FOREIGN KEY ("policy_id") REFERENCES "public"."policies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_companies" ADD CONSTRAINT "policy_companies_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_companies" ADD CONSTRAINT "policy_companies_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "policy_companies_company_idx" ON "policy_companies" USING btree ("company_id");