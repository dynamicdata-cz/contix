ALTER TABLE "cra_products" ADD COLUMN "sbom_source" jsonb;--> statement-breakpoint
ALTER TABLE "cra_products" ADD COLUMN "sbom_source_state" jsonb DEFAULT '{}'::jsonb NOT NULL;