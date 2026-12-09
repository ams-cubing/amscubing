ALTER TYPE "public"."competition_budget_line_category" ADD VALUE 'equipo';--> statement-breakpoint
ALTER TABLE "competition_budget" ADD COLUMN "stripe_fee_override_actual_cents" integer;--> statement-breakpoint
ALTER TABLE "competition_budget_line" ADD COLUMN "equipment_type_id" integer;--> statement-breakpoint
ALTER TABLE "competition_budget_line" ADD COLUMN "equipment_guardian_user_id" text;--> statement-breakpoint
ALTER TABLE "competition_budget_line" ADD COLUMN "equipment_acquisition_id" integer;--> statement-breakpoint
ALTER TABLE "card_comment" ADD COLUMN "edited_at" timestamp;--> statement-breakpoint
ALTER TABLE "competition_budget_line" ADD CONSTRAINT "competition_budget_line_equipment_type_id_equipment_type_id_fk" FOREIGN KEY ("equipment_type_id") REFERENCES "public"."equipment_type"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_budget_line" ADD CONSTRAINT "competition_budget_line_equipment_guardian_user_id_user_id_fk" FOREIGN KEY ("equipment_guardian_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_budget_line" ADD CONSTRAINT "competition_budget_line_equipment_acquisition_id_equipment_acquisition_id_fk" FOREIGN KEY ("equipment_acquisition_id") REFERENCES "public"."equipment_acquisition"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_budget_line" ADD CONSTRAINT "competition_budget_line_equipment_acquisition_unique" UNIQUE("equipment_acquisition_id");
