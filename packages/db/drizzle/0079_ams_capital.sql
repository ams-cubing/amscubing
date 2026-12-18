CREATE TYPE "public"."ams_settlement_status" AS ENUM('pending', 'settled');--> statement-breakpoint
ALTER TYPE "public"."competition_budget_line_category" ADD VALUE 'remanente' BEFORE 'otros';--> statement-breakpoint
CREATE TABLE "ams_competition_settlement" (
	"id" serial PRIMARY KEY NOT NULL,
	"date" date,
	"competition_id" integer,
	"budget_id" integer,
	"competition_name" text NOT NULL,
	"state_name" text,
	"responsible_name" text,
	"responsible_wca_id" text,
	"responsible_user_id" text,
	"status" "ams_settlement_status" DEFAULT 'settled' NOT NULL,
	"total_cents" integer,
	"delegate_expenses_cents" integer,
	"wca_dues_cents" integer,
	"ams_reserve_cents" integer,
	"other_expenses_cents" integer,
	"remanente_cents" integer,
	"remanente_expires_on" date,
	"holder_user_id" text,
	"notes" text,
	"created_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ams_expense" (
	"id" serial PRIMARY KEY NOT NULL,
	"date" date,
	"concept" text NOT NULL,
	"amount_cents" integer NOT NULL,
	"holder_user_id" text,
	"receipt_label" text,
	"receipt_url" text,
	"notes" text,
	"equipment_acquisition_id" integer,
	"created_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "competition_budget_line" ADD COLUMN "source_settlement_id" integer;--> statement-breakpoint
ALTER TABLE "ams_competition_settlement" ADD CONSTRAINT "ams_competition_settlement_competition_id_competition_id_fk" FOREIGN KEY ("competition_id") REFERENCES "public"."competition"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ams_competition_settlement" ADD CONSTRAINT "ams_competition_settlement_budget_id_competition_budget_id_fk" FOREIGN KEY ("budget_id") REFERENCES "public"."competition_budget"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ams_competition_settlement" ADD CONSTRAINT "ams_competition_settlement_responsible_user_id_user_id_fk" FOREIGN KEY ("responsible_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ams_competition_settlement" ADD CONSTRAINT "ams_competition_settlement_holder_user_id_user_id_fk" FOREIGN KEY ("holder_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ams_competition_settlement" ADD CONSTRAINT "ams_competition_settlement_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ams_expense" ADD CONSTRAINT "ams_expense_holder_user_id_user_id_fk" FOREIGN KEY ("holder_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ams_expense" ADD CONSTRAINT "ams_expense_equipment_acquisition_id_equipment_acquisition_id_fk" FOREIGN KEY ("equipment_acquisition_id") REFERENCES "public"."equipment_acquisition"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ams_expense" ADD CONSTRAINT "ams_expense_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ams_competition_settlement_competition_idx" ON "ams_competition_settlement" USING btree ("competition_id");--> statement-breakpoint
CREATE INDEX "ams_competition_settlement_holder_idx" ON "ams_competition_settlement" USING btree ("holder_user_id");--> statement-breakpoint
CREATE INDEX "ams_competition_settlement_responsible_wca_idx" ON "ams_competition_settlement" USING btree ("responsible_wca_id");--> statement-breakpoint
CREATE INDEX "ams_competition_settlement_responsible_user_idx" ON "ams_competition_settlement" USING btree ("responsible_user_id");--> statement-breakpoint
CREATE INDEX "ams_expense_holder_idx" ON "ams_expense" USING btree ("holder_user_id");--> statement-breakpoint
CREATE INDEX "ams_expense_acquisition_idx" ON "ams_expense" USING btree ("equipment_acquisition_id");--> statement-breakpoint
ALTER TABLE "competition_budget_line" ADD CONSTRAINT "competition_budget_line_source_settlement_id_ams_competition_settlement_id_fk" FOREIGN KEY ("source_settlement_id") REFERENCES "public"."ams_competition_settlement"("id") ON DELETE set null ON UPDATE no action;