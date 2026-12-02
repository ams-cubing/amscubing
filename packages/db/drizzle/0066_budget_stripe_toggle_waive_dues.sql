ALTER TABLE "competition_budget" ADD COLUMN "uses_stripe_from_wca" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "competition_budget" ADD COLUMN "waive_wca_dues" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "competition_budget" ADD COLUMN "waive_ams_dues" boolean DEFAULT false NOT NULL;
