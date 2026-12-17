ALTER TABLE "competition_budget" ADD COLUMN "on_the_spot_registration" boolean DEFAULT false NOT NULL;
ALTER TABLE "competition_budget" ADD COLUMN "had_on_the_spot_registrations" boolean;
ALTER TABLE "competition_budget" ADD COLUMN "on_the_spot_competitor_count" integer;
ALTER TABLE "competition_budget" ADD COLUMN "on_the_spot_revenue_cents" integer;
