CREATE TABLE "virt_samples" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"agent_id" uuid NOT NULL,
	"asset_id" uuid,
	"ts" timestamp with time zone NOT NULL,
	"data" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "virt_samples" ADD CONSTRAINT "virt_samples_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "virt_samples" ADD CONSTRAINT "virt_samples_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "virt_samples" ADD CONSTRAINT "virt_samples_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "virt_samples_agent_ts_uq" ON "virt_samples" USING btree ("agent_id","ts");--> statement-breakpoint
CREATE INDEX "virt_samples_asset_ts_idx" ON "virt_samples" USING btree ("asset_id","ts");--> statement-breakpoint
CREATE INDEX "virt_samples_ts_idx" ON "virt_samples" USING btree ("ts");