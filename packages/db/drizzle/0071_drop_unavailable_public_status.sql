UPDATE "competition" SET "status_public" = 'suspended' WHERE "status_public" = 'unavailable';--> statement-breakpoint
ALTER TABLE "competition" ALTER COLUMN "status_public" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "competition" ALTER COLUMN "status_public" SET DEFAULT 'reserved'::text;--> statement-breakpoint
DROP TYPE "public"."public_status";--> statement-breakpoint
CREATE TYPE "public"."public_status" AS ENUM('reserved', 'confirmed', 'announced', 'suspended');--> statement-breakpoint
ALTER TABLE "competition" ALTER COLUMN "status_public" SET DEFAULT 'reserved'::"public"."public_status";--> statement-breakpoint
ALTER TABLE "competition" ALTER COLUMN "status_public" SET DATA TYPE "public"."public_status" USING "status_public"::"public"."public_status";
