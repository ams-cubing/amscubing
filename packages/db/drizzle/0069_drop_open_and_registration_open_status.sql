UPDATE "competition" SET "status_public" = 'reserved' WHERE "status_public" = 'open';--> statement-breakpoint
UPDATE "competition" SET "status_internal" = 'wca_approved' WHERE "status_internal" = 'registration_open';--> statement-breakpoint
ALTER TABLE "competition" ALTER COLUMN "status_public" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "competition" ALTER COLUMN "status_public" SET DEFAULT 'reserved'::text;--> statement-breakpoint
DROP TYPE "public"."public_status";--> statement-breakpoint
CREATE TYPE "public"."public_status" AS ENUM('reserved', 'confirmed', 'announced', 'suspended', 'unavailable');--> statement-breakpoint
ALTER TABLE "competition" ALTER COLUMN "status_public" SET DEFAULT 'reserved'::"public"."public_status";--> statement-breakpoint
ALTER TABLE "competition" ALTER COLUMN "status_public" SET DATA TYPE "public"."public_status" USING "status_public"::"public"."public_status";--> statement-breakpoint
ALTER TABLE "competition" ALTER COLUMN "status_internal" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "competition" ALTER COLUMN "status_internal" SET DEFAULT 'looking_for_venue'::text;--> statement-breakpoint
DROP TYPE "public"."internal_status";--> statement-breakpoint
CREATE TYPE "public"."internal_status" AS ENUM('asked_for_help', 'looking_for_venue', 'venue_found', 'wca_approved', 'celebrated', 'cancelled');--> statement-breakpoint
ALTER TABLE "competition" ALTER COLUMN "status_internal" SET DEFAULT 'looking_for_venue'::"public"."internal_status";--> statement-breakpoint
ALTER TABLE "competition" ALTER COLUMN "status_internal" SET DATA TYPE "public"."internal_status" USING "status_internal"::"public"."internal_status";
