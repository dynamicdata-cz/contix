CREATE TABLE "company_domains" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"domain" varchar(253) NOT NULL,
	"verified_by_id" uuid,
	"verified_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_check_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "surface_names" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"domain_id" uuid NOT NULL,
	"name" varchar(260) NOT NULL,
	"wildcard" boolean DEFAULT false NOT NULL,
	"first_seen" date,
	"last_seen" date,
	"issuer" varchar(200),
	"valid_to" date,
	"status" varchar(20) DEFAULT 'new' NOT NULL,
	"reason" text,
	"asset_id" uuid,
	"dns_status" varchar(20),
	"dns_a" text[] DEFAULT '{}'::text[] NOT NULL,
	"dns_cname" varchar(260),
	"dns_checked_at" timestamp with time zone,
	"task_id" uuid,
	"decided_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "company_domains" ADD CONSTRAINT "company_domains_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_domains" ADD CONSTRAINT "company_domains_verified_by_id_users_id_fk" FOREIGN KEY ("verified_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "surface_names" ADD CONSTRAINT "surface_names_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "surface_names" ADD CONSTRAINT "surface_names_domain_id_company_domains_id_fk" FOREIGN KEY ("domain_id") REFERENCES "public"."company_domains"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "surface_names" ADD CONSTRAINT "surface_names_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "surface_names" ADD CONSTRAINT "surface_names_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "surface_names" ADD CONSTRAINT "surface_names_decided_by_id_users_id_fk" FOREIGN KEY ("decided_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "company_domains_uq" ON "company_domains" USING btree ("company_id","domain");--> statement-breakpoint
CREATE UNIQUE INDEX "surface_names_uq" ON "surface_names" USING btree ("company_id","name");--> statement-breakpoint
CREATE INDEX "surface_names_status_idx" ON "surface_names" USING btree ("company_id","status");