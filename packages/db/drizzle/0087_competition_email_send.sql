CREATE TYPE "public"."competition_email_send_channel" AS ENUM('resend', 'manual');--> statement-breakpoint
CREATE TYPE "public"."competition_email_send_kind" AS ENUM('informative', 'final', 'custom');--> statement-breakpoint
CREATE TYPE "public"."competition_email_send_recipient_status" AS ENUM('sent', 'failed');--> statement-breakpoint
CREATE TYPE "public"."competition_email_send_status" AS ENUM('sent', 'partial', 'simulated');--> statement-breakpoint
CREATE TABLE "competition_email_send_recipient" (
	"id" serial PRIMARY KEY NOT NULL,
	"send_id" integer NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"status" "competition_email_send_recipient_status" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "competition_email_send" (
	"id" serial PRIMARY KEY NOT NULL,
	"competition_id" integer NOT NULL,
	"kind" "competition_email_send_kind" NOT NULL,
	"channel" "competition_email_send_channel" NOT NULL,
	"status" "competition_email_send_status" NOT NULL,
	"subject" text NOT NULL,
	"html" text NOT NULL,
	"reply_to" text,
	"sent_by_user_id" text,
	"sent_at" timestamp DEFAULT now() NOT NULL,
	"recipient_count" integer NOT NULL,
	"attempted_count" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "competition_email_send_recipient" ADD CONSTRAINT "competition_email_send_recipient_send_id_competition_email_send_id_fk" FOREIGN KEY ("send_id") REFERENCES "public"."competition_email_send"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_email_send" ADD CONSTRAINT "competition_email_send_competition_id_competition_id_fk" FOREIGN KEY ("competition_id") REFERENCES "public"."competition"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_email_send" ADD CONSTRAINT "competition_email_send_sent_by_user_id_user_id_fk" FOREIGN KEY ("sent_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "competition_email_send_recipient_send_idx" ON "competition_email_send_recipient" USING btree ("send_id");--> statement-breakpoint
CREATE INDEX "competition_email_send_competition_kind_sent_idx" ON "competition_email_send" USING btree ("competition_id","kind","sent_at");