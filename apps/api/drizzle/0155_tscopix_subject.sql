ALTER TABLE "sec_test_findings" ADD COLUMN "subject_kind" varchar(30);--> statement-breakpoint
ALTER TABLE "sec_test_findings" ADD COLUMN "subject_id" varchar(300);--> statement-breakpoint
ALTER TABLE "sec_test_findings" ADD COLUMN "identity_account_id" uuid;--> statement-breakpoint
ALTER TABLE "sec_test_findings" ADD CONSTRAINT "sec_test_findings_identity_account_id_identity_accounts_id_fk" FOREIGN KEY ("identity_account_id") REFERENCES "public"."identity_accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sec_test_findings_identity_idx" ON "sec_test_findings" USING btree ("identity_account_id");