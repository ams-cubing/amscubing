CREATE TYPE "public"."email_delivery_failure_status" AS ENUM('pending', 'sent', 'dismissed');--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'staff_course_reminder';--> statement-breakpoint
CREATE TABLE "email_delivery_failure" (
	"id" serial PRIMARY KEY NOT NULL,
	"to_email" text NOT NULL,
	"subject" text NOT NULL,
	"html" text NOT NULL,
	"reply_to" jsonb,
	"context" text,
	"status" "email_delivery_failure_status" DEFAULT 'pending' NOT NULL,
	"error_message" text,
	"error_code" text,
	"attempts" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"last_attempt_at" timestamp DEFAULT now() NOT NULL,
	"sent_at" timestamp
);
--> statement-breakpoint
CREATE INDEX "email_delivery_failure_status_created_idx" ON "email_delivery_failure" USING btree ("status","created_at");