CREATE TABLE "consultant_client_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_id" uuid NOT NULL,
	"day" date NOT NULL,
	"totals" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "consultant_clients" ADD COLUMN "alert_state" varchar(20);--> statement-breakpoint
ALTER TABLE "consultant_client_history" ADD CONSTRAINT "consultant_client_history_client_id_consultant_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."consultant_clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "consultant_history_client_day_uq" ON "consultant_client_history" USING btree ("client_id","day");