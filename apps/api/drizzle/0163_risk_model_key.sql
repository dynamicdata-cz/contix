ALTER TABLE "risks" ADD COLUMN "model_key" varchar(60);--> statement-breakpoint
CREATE UNIQUE INDEX "risks_model_key_idx" ON "risks" USING btree ("company_id","model_key");