ALTER TYPE "public"."card_activity_action" ADD VALUE 'card_archived';--> statement-breakpoint
ALTER TYPE "public"."card_activity_action" ADD VALUE 'card_unarchived';--> statement-breakpoint
ALTER TABLE "card" ADD COLUMN "archived_at" timestamp;