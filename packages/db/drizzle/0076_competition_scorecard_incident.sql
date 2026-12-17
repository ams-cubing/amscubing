ALTER TABLE "competition" ADD COLUMN "incidents_sheet_url" text;--> statement-breakpoint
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
ALTER TABLE "competition_scorecard_incident" ADD CONSTRAINT "competition_scorecard_incident_competition_id_competition_id_fk" FOREIGN KEY ("competition_id") REFERENCES "public"."competition"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_scorecard_incident" ADD CONSTRAINT "competition_scorecard_incident_delegate_user_id_user_id_fk" FOREIGN KEY ("delegate_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_scorecard_incident" ADD CONSTRAINT "competition_scorecard_incident_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "competition_scorecard_incident_competition_idx" ON "competition_scorecard_incident" USING btree ("competition_id","position");
