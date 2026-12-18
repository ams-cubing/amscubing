CREATE TYPE "public"."card_activity_action" AS ENUM('moved_list', 'member_assigned', 'member_unassigned', 'checklist_item_toggled', 'card_created', 'card_updated');--> statement-breakpoint
CREATE TYPE "public"."ams_form_status" AS ENUM('draft', 'published', 'archived');--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'beta_feature_changed';--> statement-breakpoint
ALTER TYPE "public"."uploaded_file_app" ADD VALUE 'web';--> statement-breakpoint
ALTER TYPE "public"."competition_budget_line_category" ADD VALUE 'equipo' BEFORE 'cuota_wca';--> statement-breakpoint
ALTER TYPE "public"."competition_budget_line_category" ADD VALUE 'comision_stripe' BEFORE 'inscripciones';--> statement-breakpoint
CREATE TABLE "card_activity" (
	"id" serial PRIMARY KEY NOT NULL,
	"card_id" integer NOT NULL,
	"actor_id" text,
	"action" "card_activity_action" NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "competition_scorecard_incident" (
	"id" serial PRIMARY KEY NOT NULL,
	"competition_id" integer NOT NULL,
	"position" integer NOT NULL,
	"event_id" text NOT NULL,
	"round_number" integer NOT NULL,
	"attempt" text NOT NULL,
	"registrant_id" integer,
	"competitor_name" text NOT NULL,
	"wca_id" text,
	"notes" text DEFAULT '' NOT NULL,
	"delegate_user_id" text,
	"created_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "competition_scorecard_incident_attempt_check" CHECK ("competition_scorecard_incident"."attempt" in ('1', '2', '3', '4', '5', 'E1', 'E2')),
	CONSTRAINT "competition_scorecard_incident_round_check" CHECK ("competition_scorecard_incident"."round_number" between 1 and 4)
);
--> statement-breakpoint
CREATE TABLE "beta_feature_grant" (
	"user_id" text NOT NULL,
	"feature_key" text NOT NULL,
	"granted_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "beta_feature_grant_user_id_feature_key_pk" PRIMARY KEY("user_id","feature_key")
);
--> statement-breakpoint
CREATE TABLE "ams_form_response" (
	"id" serial PRIMARY KEY NOT NULL,
	"form_id" integer NOT NULL,
	"form_version_id" integer NOT NULL,
	"respondent_user_id" text,
	"answers" jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ams_form_version" (
	"id" serial PRIMARY KEY NOT NULL,
	"form_id" integer NOT NULL,
	"version" integer NOT NULL,
	"fields" jsonb NOT NULL,
	"published_at" timestamp DEFAULT now() NOT NULL,
	"published_by_user_id" text
);
--> statement-breakpoint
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
);
--> statement-breakpoint
ALTER TABLE "competition" ALTER COLUMN "status_internal" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "competition" ALTER COLUMN "status_internal" SET DEFAULT 'looking_for_venue'::text;--> statement-breakpoint
DROP TYPE "public"."internal_status";--> statement-breakpoint
CREATE TYPE "public"."internal_status" AS ENUM('asked_for_help', 'looking_for_venue', 'venue_found', 'wca_approved', 'celebrated', 'cancelled');--> statement-breakpoint
ALTER TABLE "competition" ALTER COLUMN "status_internal" SET DEFAULT 'looking_for_venue'::"public"."internal_status";--> statement-breakpoint
ALTER TABLE "competition" ALTER COLUMN "status_internal" SET DATA TYPE "public"."internal_status" USING "status_internal"::"public"."internal_status";--> statement-breakpoint
ALTER TABLE "competition" ALTER COLUMN "status_public" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "competition" ALTER COLUMN "status_public" SET DEFAULT 'reserved'::text;--> statement-breakpoint
DROP TYPE "public"."public_status";--> statement-breakpoint
CREATE TYPE "public"."public_status" AS ENUM('reserved', 'confirmed', 'announced', 'suspended');--> statement-breakpoint
ALTER TABLE "competition" ALTER COLUMN "status_public" SET DEFAULT 'reserved'::"public"."public_status";--> statement-breakpoint
ALTER TABLE "competition" ALTER COLUMN "status_public" SET DATA TYPE "public"."public_status" USING "status_public"::"public"."public_status";--> statement-breakpoint
ALTER TABLE "board" ADD COLUMN "boards_tools_beta" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "board" ADD COLUMN "completed_at" timestamp;--> statement-breakpoint
ALTER TABLE "card_comment" ADD COLUMN "edited_at" timestamp;--> statement-breakpoint
ALTER TABLE "checklist_item" ADD COLUMN "organizer_user_id" text;--> statement-breakpoint
ALTER TABLE "competition_organizer" ADD COLUMN "role_description" text;--> statement-breakpoint
ALTER TABLE "competition" ADD COLUMN "custom_email_subject" text;--> statement-breakpoint
ALTER TABLE "competition" ADD COLUMN "custom_email_body" text;--> statement-breakpoint
ALTER TABLE "competition" ADD COLUMN "custom_email_sent_at" timestamp;--> statement-breakpoint
ALTER TABLE "competition" ADD COLUMN "custom_email_sent_by_user_id" text;--> statement-breakpoint
ALTER TABLE "competition" ADD COLUMN "custom_email_recipient_count" integer;--> statement-breakpoint
ALTER TABLE "competition" ADD COLUMN "incidents_sheet_url" text;--> statement-breakpoint
ALTER TABLE "competition" ADD COLUMN "venue_name" text;--> statement-breakpoint
ALTER TABLE "competition" ADD COLUMN "venue_address" text;--> statement-breakpoint
ALTER TABLE "competition" ADD COLUMN "venue_maps_url" text;--> statement-breakpoint
ALTER TABLE "competition" ADD COLUMN "venue_contact_name" text;--> statement-breakpoint
ALTER TABLE "competition" ADD COLUMN "venue_furniture_extras" text;--> statement-breakpoint
ALTER TABLE "competition" ADD COLUMN "venue_terms" text;--> statement-breakpoint
ALTER TABLE "course" ADD COLUMN "series_key" text;--> statement-breakpoint
ALTER TABLE "course" ADD COLUMN "version_label" text;--> statement-breakpoint
ALTER TABLE "course" ADD COLUMN "version_number" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "course" ADD COLUMN "supersedes_course_id" integer;--> statement-breakpoint
ALTER TABLE "competition_budget_line" ADD COLUMN "expected_quantity" integer;--> statement-breakpoint
ALTER TABLE "competition_budget_line" ADD COLUMN "expected_unit_cents" integer;--> statement-breakpoint
ALTER TABLE "competition_budget_line" ADD COLUMN "actual_quantity" integer;--> statement-breakpoint
ALTER TABLE "competition_budget_line" ADD COLUMN "actual_unit_cents" integer;--> statement-breakpoint
ALTER TABLE "competition_budget_line" ADD COLUMN "equipment_type_id" integer;--> statement-breakpoint
ALTER TABLE "competition_budget_line" ADD COLUMN "equipment_guardian_user_id" text;--> statement-breakpoint
ALTER TABLE "competition_budget_line" ADD COLUMN "equipment_acquisition_id" integer;--> statement-breakpoint
ALTER TABLE "competition_budget" ADD COLUMN "uses_stripe" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "competition_budget" ADD COLUMN "uses_stripe_from_wca" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "competition_budget" ADD COLUMN "waive_wca_dues" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "competition_budget" ADD COLUMN "waive_ams_dues" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "competition_budget" ADD COLUMN "paying_competitor_count" integer;--> statement-breakpoint
ALTER TABLE "competition_budget" ADD COLUMN "accepted_competitor_count" integer;--> statement-breakpoint
ALTER TABLE "competition_budget" ADD COLUMN "participating_competitor_count" integer;--> statement-breakpoint
ALTER TABLE "competition_budget" ADD COLUMN "on_the_spot_registration" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "competition_budget" ADD COLUMN "had_on_the_spot_registrations" boolean;--> statement-breakpoint
ALTER TABLE "competition_budget" ADD COLUMN "on_the_spot_competitor_count" integer;--> statement-breakpoint
ALTER TABLE "competition_budget" ADD COLUMN "on_the_spot_revenue_cents" integer;--> statement-breakpoint
ALTER TABLE "competition_budget" ADD COLUMN "refunded_stripe_charge_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "competition_budget" ADD COLUMN "stripe_fee_override_actual_cents" integer;--> statement-breakpoint
ALTER TABLE "competition_budget" ADD COLUMN "wca_dues_override_actual_cents" integer;--> statement-breakpoint
ALTER TABLE "card_activity" ADD CONSTRAINT "card_activity_card_id_card_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."card"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_activity" ADD CONSTRAINT "card_activity_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_scorecard_incident" ADD CONSTRAINT "competition_scorecard_incident_competition_id_competition_id_fk" FOREIGN KEY ("competition_id") REFERENCES "public"."competition"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_scorecard_incident" ADD CONSTRAINT "competition_scorecard_incident_delegate_user_id_user_id_fk" FOREIGN KEY ("delegate_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_scorecard_incident" ADD CONSTRAINT "competition_scorecard_incident_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "beta_feature_grant" ADD CONSTRAINT "beta_feature_grant_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "beta_feature_grant" ADD CONSTRAINT "beta_feature_grant_granted_by_user_id_user_id_fk" FOREIGN KEY ("granted_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ams_form_response" ADD CONSTRAINT "ams_form_response_form_id_ams_form_id_fk" FOREIGN KEY ("form_id") REFERENCES "public"."ams_form"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ams_form_response" ADD CONSTRAINT "ams_form_response_form_version_id_ams_form_version_id_fk" FOREIGN KEY ("form_version_id") REFERENCES "public"."ams_form_version"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ams_form_response" ADD CONSTRAINT "ams_form_response_respondent_user_id_user_id_fk" FOREIGN KEY ("respondent_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ams_form_version" ADD CONSTRAINT "ams_form_version_form_id_ams_form_id_fk" FOREIGN KEY ("form_id") REFERENCES "public"."ams_form"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ams_form_version" ADD CONSTRAINT "ams_form_version_published_by_user_id_user_id_fk" FOREIGN KEY ("published_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ams_form" ADD CONSTRAINT "ams_form_published_version_id_ams_form_version_id_fk" FOREIGN KEY ("published_version_id") REFERENCES "public"."ams_form_version"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ams_form" ADD CONSTRAINT "ams_form_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "card_activity_card_idx" ON "card_activity" USING btree ("card_id","created_at");--> statement-breakpoint
CREATE INDEX "card_activity_actor_idx" ON "card_activity" USING btree ("actor_id");--> statement-breakpoint
CREATE INDEX "competition_scorecard_incident_competition_idx" ON "competition_scorecard_incident" USING btree ("competition_id","position");--> statement-breakpoint
CREATE INDEX "ams_form_response_form_idx" ON "ams_form_response" USING btree ("form_id");--> statement-breakpoint
CREATE INDEX "ams_form_response_version_idx" ON "ams_form_response" USING btree ("form_version_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ams_form_response_form_user_uidx" ON "ams_form_response" USING btree ("form_id","respondent_user_id") WHERE "ams_form_response"."respondent_user_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "ams_form_version_form_version_uidx" ON "ams_form_version" USING btree ("form_id","version");--> statement-breakpoint
CREATE INDEX "ams_form_version_form_idx" ON "ams_form_version" USING btree ("form_id");--> statement-breakpoint
CREATE INDEX "ams_form_status_idx" ON "ams_form" USING btree ("status");--> statement-breakpoint
ALTER TABLE "checklist_item" ADD CONSTRAINT "checklist_item_organizer_user_id_user_id_fk" FOREIGN KEY ("organizer_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition" ADD CONSTRAINT "competition_custom_email_sent_by_user_id_user_id_fk" FOREIGN KEY ("custom_email_sent_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course" ADD CONSTRAINT "course_supersedes_course_id_course_id_fk" FOREIGN KEY ("supersedes_course_id") REFERENCES "public"."course"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_budget_line" ADD CONSTRAINT "competition_budget_line_equipment_type_id_equipment_type_id_fk" FOREIGN KEY ("equipment_type_id") REFERENCES "public"."equipment_type"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_budget_line" ADD CONSTRAINT "competition_budget_line_equipment_guardian_user_id_user_id_fk" FOREIGN KEY ("equipment_guardian_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_budget_line" ADD CONSTRAINT "competition_budget_line_equipment_acquisition_id_equipment_acquisition_id_fk" FOREIGN KEY ("equipment_acquisition_id") REFERENCES "public"."equipment_acquisition"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "checklist_item_organizer_user_idx" ON "checklist_item" USING btree ("organizer_user_id");--> statement-breakpoint
CREATE INDEX "course_series_key_idx" ON "course" USING btree ("series_key");--> statement-breakpoint
CREATE UNIQUE INDEX "course_series_published_unique" ON "course" USING btree ("series_key") WHERE "course"."status" = 'published' and "course"."series_key" is not null;--> statement-breakpoint
ALTER TABLE "competition_budget_line" ADD CONSTRAINT "competition_budget_line_equipment_acquisition_unique" UNIQUE("equipment_acquisition_id");--> statement-breakpoint
ALTER TABLE "course" ADD CONSTRAINT "course_version_number_check" CHECK ("course"."version_number" >= 1);