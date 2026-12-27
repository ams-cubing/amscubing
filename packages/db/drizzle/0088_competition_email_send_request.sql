CREATE TYPE "public"."competition_email_send_request_status" AS ENUM('pending', 'approved', 'rejected', 'cancelled');--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'competition_email_send_requested';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'competition_email_send_approved';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'competition_email_send_rejected';--> statement-breakpoint
CREATE TABLE "competition_email_send_request" (
	"id" serial PRIMARY KEY NOT NULL,
	"competition_id" integer NOT NULL,
	"kind" "competition_email_send_kind" NOT NULL,
	"channel" "competition_email_send_channel" NOT NULL,
	"status" "competition_email_send_request_status" DEFAULT 'pending' NOT NULL,
	"requested_by_user_id" text,
	"reviewed_by_user_id" text,
	"requested_at" timestamp DEFAULT now() NOT NULL,
	"reviewed_at" timestamp,
	"subject" text NOT NULL,
	"html" text NOT NULL,
	"reply_to" text
);
--> statement-breakpoint
ALTER TABLE "competition_organizer" ADD COLUMN "email_send_without_approval" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "competition_email_send_request" ADD CONSTRAINT "competition_email_send_request_competition_id_competition_id_fk" FOREIGN KEY ("competition_id") REFERENCES "public"."competition"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_email_send_request" ADD CONSTRAINT "competition_email_send_request_requested_by_user_id_user_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_email_send_request" ADD CONSTRAINT "competition_email_send_request_reviewed_by_user_id_user_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "competition_email_send_request_competition_kind_idx" ON "competition_email_send_request" USING btree ("competition_id","kind","requested_at");--> statement-breakpoint
CREATE UNIQUE INDEX "competition_email_send_request_pending_unique" ON "competition_email_send_request" USING btree ("competition_id","kind") WHERE "competition_email_send_request"."status" = 'pending';