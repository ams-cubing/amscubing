ALTER TABLE "competition" ADD COLUMN "custom_email_subject" text;--> statement-breakpoint
ALTER TABLE "competition" ADD COLUMN "custom_email_body" text;--> statement-breakpoint
ALTER TABLE "competition" ADD COLUMN "custom_email_sent_at" timestamp;--> statement-breakpoint
ALTER TABLE "competition" ADD COLUMN "custom_email_sent_by_user_id" text;--> statement-breakpoint
ALTER TABLE "competition" ADD COLUMN "custom_email_recipient_count" integer;--> statement-breakpoint
ALTER TABLE "competition" ADD CONSTRAINT "competition_custom_email_sent_by_user_id_user_id_fk" FOREIGN KEY ("custom_email_sent_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_budget" ADD COLUMN "accepted_competitor_count" integer;--> statement-breakpoint
CREATE TYPE "public"."card_activity_action" AS ENUM('moved_list', 'member_assigned', 'member_unassigned', 'checklist_item_toggled', 'card_created', 'card_updated');--> statement-breakpoint
CREATE TABLE "card_activity" (
	"id" serial PRIMARY KEY NOT NULL,
	"card_id" integer NOT NULL,
	"actor_id" text,
	"action" "card_activity_action" NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "card_activity" ADD CONSTRAINT "card_activity_card_id_card_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."card"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_activity" ADD CONSTRAINT "card_activity_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "card_activity_card_idx" ON "card_activity" USING btree ("card_id","created_at");--> statement-breakpoint
CREATE INDEX "card_activity_actor_idx" ON "card_activity" USING btree ("actor_id");
