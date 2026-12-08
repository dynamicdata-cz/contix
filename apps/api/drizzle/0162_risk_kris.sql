CREATE TABLE "risk_kri_values" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kri_id" uuid NOT NULL,
	"measured_at" date NOT NULL,
	"value" double precision NOT NULL,
	"note" text,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "risk_kris" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"risk_id" uuid NOT NULL,
	"name" text NOT NULL,
	"unit" text,
	"direction" text DEFAULT 'max' NOT NULL,
	"warn" double precision NOT NULL,
	"alert" double precision NOT NULL,
	"frequency" text DEFAULT 'monthly' NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "risk_kri_values" ADD CONSTRAINT "risk_kri_values_kri_id_risk_kris_id_fk" FOREIGN KEY ("kri_id") REFERENCES "public"."risk_kris"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_kri_values" ADD CONSTRAINT "risk_kri_values_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_kris" ADD CONSTRAINT "risk_kris_risk_id_risks_id_fk" FOREIGN KEY ("risk_id") REFERENCES "public"."risks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "risk_kri_values_kri_idx" ON "risk_kri_values" USING btree ("kri_id","measured_at");--> statement-breakpoint
CREATE INDEX "risk_kris_risk_idx" ON "risk_kris" USING btree ("risk_id");