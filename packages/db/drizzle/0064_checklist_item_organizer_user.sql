ALTER TABLE "checklist_item" ADD COLUMN "organizer_user_id" text;--> statement-breakpoint
ALTER TABLE "checklist_item" ADD CONSTRAINT "checklist_item_organizer_user_id_user_id_fk" FOREIGN KEY ("organizer_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "checklist_item_organizer_user_idx" ON "checklist_item" USING btree ("organizer_user_id");
