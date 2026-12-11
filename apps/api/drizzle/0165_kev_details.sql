ALTER TABLE "vuln_intel" ADD COLUMN "kev_vendor" varchar(200);--> statement-breakpoint
ALTER TABLE "vuln_intel" ADD COLUMN "kev_product" varchar(200);--> statement-breakpoint
ALTER TABLE "vuln_intel" ADD COLUMN "kev_description" text;--> statement-breakpoint
ALTER TABLE "vuln_intel" ADD COLUMN "kev_action" text;--> statement-breakpoint
ALTER TABLE "vuln_intel" ADD COLUMN "kev_cwes" text[] DEFAULT '{}'::text[] NOT NULL;