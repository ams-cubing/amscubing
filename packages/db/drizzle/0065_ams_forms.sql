CREATE TYPE "public"."ams_form_status" AS ENUM('draft', 'published', 'archived');--> statement-breakpoint
ALTER TYPE "public"."uploaded_file_app" ADD VALUE 'web';--> statement-breakpoint
CREATE TABLE "ams_form" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"status" "ams_form_status" DEFAULT 'draft' NOT NULL,
	"require_sign_in" boolean DEFAULT true NOT NULL,
	"one_response_per_user" boolean DEFAULT true NOT NULL,
	"draft_fields" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"published_version_id" integer,
	"created_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "ams_form_slug_unique" UNIQUE("slug")
);--> statement-breakpoint
CREATE TABLE "ams_form_version" (
	"id" serial PRIMARY KEY NOT NULL,
	"form_id" integer NOT NULL,
	"version" integer NOT NULL,
	"fields" jsonb NOT NULL,
	"published_at" timestamp DEFAULT now() NOT NULL,
	"published_by_user_id" text
);--> statement-breakpoint
CREATE TABLE "ams_form_response" (
	"id" serial PRIMARY KEY NOT NULL,
	"form_id" integer NOT NULL,
	"form_version_id" integer NOT NULL,
	"respondent_user_id" text,
	"answers" jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "ams_form" ADD CONSTRAINT "ams_form_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ams_form" ADD CONSTRAINT "ams_form_published_version_id_ams_form_version_id_fk" FOREIGN KEY ("published_version_id") REFERENCES "public"."ams_form_version"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ams_form_version" ADD CONSTRAINT "ams_form_version_form_id_ams_form_id_fk" FOREIGN KEY ("form_id") REFERENCES "public"."ams_form"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ams_form_version" ADD CONSTRAINT "ams_form_version_published_by_user_id_user_id_fk" FOREIGN KEY ("published_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ams_form_response" ADD CONSTRAINT "ams_form_response_form_id_ams_form_id_fk" FOREIGN KEY ("form_id") REFERENCES "public"."ams_form"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ams_form_response" ADD CONSTRAINT "ams_form_response_form_version_id_ams_form_version_id_fk" FOREIGN KEY ("form_version_id") REFERENCES "public"."ams_form_version"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ams_form_response" ADD CONSTRAINT "ams_form_response_respondent_user_id_user_id_fk" FOREIGN KEY ("respondent_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ams_form_status_idx" ON "ams_form" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "ams_form_version_form_version_uidx" ON "ams_form_version" USING btree ("form_id","version");--> statement-breakpoint
CREATE INDEX "ams_form_version_form_idx" ON "ams_form_version" USING btree ("form_id");--> statement-breakpoint
CREATE INDEX "ams_form_response_form_idx" ON "ams_form_response" USING btree ("form_id");--> statement-breakpoint
CREATE INDEX "ams_form_response_version_idx" ON "ams_form_response" USING btree ("form_version_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ams_form_response_form_user_uidx" ON "ams_form_response" USING btree ("form_id","respondent_user_id") WHERE "respondent_user_id" is not null;
