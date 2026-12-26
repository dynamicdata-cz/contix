CREATE TABLE "log_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid DEFAULT '00000000-0000-4000-8000-000000000001' NOT NULL,
	"connection_id" uuid NOT NULL,
	"kind" varchar(10) NOT NULL,
	"source_key" varchar(64) NOT NULL,
	"asset_id" uuid,
	"last_event_at" timestamp with time zone,
	"events_24h" integer DEFAULT 0 NOT NULL,
	"events_7d" integer DEFAULT 0 NOT NULL,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "log_sources" ADD CONSTRAINT "log_sources_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "log_sources" ADD CONSTRAINT "log_sources_connection_id_connections_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "log_sources" ADD CONSTRAINT "log_sources_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "log_sources_conn_kind_key_uq" ON "log_sources" USING btree ("connection_id","kind","source_key");--> statement-breakpoint
CREATE INDEX "log_sources_asset_idx" ON "log_sources" USING btree ("asset_id");