ALTER TABLE "course" ADD COLUMN "series_key" text;--> statement-breakpoint
ALTER TABLE "course" ADD COLUMN "version_label" text;--> statement-breakpoint
ALTER TABLE "course" ADD COLUMN "version_number" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "course" ADD COLUMN "supersedes_course_id" integer;--> statement-breakpoint
ALTER TABLE "course" ADD CONSTRAINT "course_supersedes_course_id_course_id_fk" FOREIGN KEY ("supersedes_course_id") REFERENCES "public"."course"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course" ADD CONSTRAINT "course_version_number_check" CHECK ("course"."version_number" >= 1);--> statement-breakpoint
CREATE INDEX "course_series_key_idx" ON "course" USING btree ("series_key");--> statement-breakpoint
CREATE UNIQUE INDEX "course_series_published_unique" ON "course" USING btree ("series_key") WHERE ("course"."status" = 'published' and "course"."series_key" is not null);--> statement-breakpoint
UPDATE "course" SET "series_key" = 'staff', "version_label" = '2026', "version_number" = 1 WHERE "legacy_id" = 206 AND "series_key" IS NULL;
