CREATE TABLE "policy_company_requirements" (
	"policy_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"requirement_id" varchar(100) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "policy_company_requirements_policy_id_company_id_requirement_id_pk" PRIMARY KEY("policy_id","company_id","requirement_id")
);
--> statement-breakpoint
ALTER TABLE "policy_company_requirements" ADD CONSTRAINT "policy_company_requirements_policy_id_policies_id_fk" FOREIGN KEY ("policy_id") REFERENCES "public"."policies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "policy_company_requirements" ADD CONSTRAINT "policy_company_requirements_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "policy_company_req_company_idx" ON "policy_company_requirements" USING btree ("company_id");