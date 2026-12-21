import { InferSelectModel, sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import type { FormAnswers, FormField } from "../forms-types";
import { user } from "./auth";
import { competitions } from "./competitions";

export const amsFormStatusEnum = pgEnum("ams_form_status", [
  "draft",
  "published",
  "archived",
]);

export const amsForms = pgTable(
  "ams_form",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    description: text("description"),
    status: amsFormStatusEnum("status").default("draft").notNull(),
    requireSignIn: boolean("require_sign_in").default(true).notNull(),
    oneResponsePerUser: boolean("one_response_per_user")
      .default(true)
      .notNull(),
    requireCompetition: boolean("require_competition").default(false).notNull(),
    draftFields: jsonb("draft_fields")
      .$type<FormField[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    publishedVersionId: integer("published_version_id").references(
      (): AnyPgColumn => amsFormVersions.id,
      { onDelete: "set null" },
    ),
    createdByUserId: text("created_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("ams_form_status_idx").on(table.status)],
);

export type AmsForm = InferSelectModel<typeof amsForms>;

export const amsFormVersions = pgTable(
  "ams_form_version",
  {
    id: serial("id").primaryKey(),
    formId: integer("form_id")
      .notNull()
      .references(() => amsForms.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    fields: jsonb("fields").$type<FormField[]>().notNull(),
    publishedAt: timestamp("published_at").defaultNow().notNull(),
    publishedByUserId: text("published_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    uniqueIndex("ams_form_version_form_version_uidx").on(
      table.formId,
      table.version,
    ),
    index("ams_form_version_form_idx").on(table.formId),
  ],
);

export type AmsFormVersion = InferSelectModel<typeof amsFormVersions>;

export const amsFormResponses = pgTable(
  "ams_form_response",
  {
    id: serial("id").primaryKey(),
    formId: integer("form_id")
      .notNull()
      .references(() => amsForms.id, { onDelete: "cascade" }),
    formVersionId: integer("form_version_id")
      .notNull()
      .references(() => amsFormVersions.id, { onDelete: "restrict" }),
    competitionId: integer("competition_id").references(() => competitions.id, {
      onDelete: "set null",
    }),
    respondentUserId: text("respondent_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    answers: jsonb("answers").$type<FormAnswers>().notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("ams_form_response_form_idx").on(table.formId),
    index("ams_form_response_version_idx").on(table.formVersionId),
    index("ams_form_response_competition_idx").on(table.competitionId),
    uniqueIndex("ams_form_response_form_user_uidx")
      .on(table.formId, table.respondentUserId)
      .where(sql`${table.respondentUserId} is not null`),
  ],
);

export type AmsFormResponse = InferSelectModel<typeof amsFormResponses>;
