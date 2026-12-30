import { InferSelectModel, sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

import type { StaffActivity } from "../staff-labels";
import { user } from "./auth";
import { boards } from "./boards";
import { states } from "./geo";

export const publicStatusEnum = pgEnum("public_status", [
  "reserved", // Fecha reservada
  "confirmed", // Sede confirmada
  "announced", // Competencia anunciada
  "suspended", // Competencia suspendida
]);

export const internalStatusEnum = pgEnum("internal_status", [
  "asked_for_help", // Se ha solicitado ayuda
  "looking_for_venue",
  "venue_found", // Sede encontrada
  "wca_approved", // Aprobada por la WCA
  "celebrated", // Competencia finalizada
  "cancelled", // Competencia cancelada
]);

export const logActionEnum = pgEnum("log_action", [
  "create_competition",
  "update_competition",
  "delete_competition",
  "send_ultimatum",
  "submit_availability",
]);

export const logTargetTypeEnum = pgEnum("log_target_type", [
  "competition",
  "availability",
]);

export const delegateAssignmentStatusEnum = pgEnum(
  "delegate_assignment_status",
  ["pending", "accepted", "declined"],
);

export type CompetitionEventPlanItem = {
  eventId: string;
  expectedCompetitors: number;
  rounds: number;
  cutoffCs: number | null;
  timeLimitCs: number | null;
};

export const competitions = pgTable("competition", {
  id: serial("id").primaryKey(),
  name: text("name"),
  /** WCA "name reason" / justificación del nombre (Detalles de competencia). */
  nameReason: text("name_reason"),
  city: text("city").notNull(),

  stateId: text("state_id")
    .notNull()
    .references(() => states.id),

  requestedByUserId: text("requested_by_user_id").references(() => user.id),

  trelloUrl: text("trello_url"),
  wcaCompetitionUrl: text("wca_competition_url"),

  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),

  capacity: integer("capacity").notNull().default(50),

  /** Competition stations; null until set on Categorías / Detalles. */
  stationCount: integer("station_count"),
  /** Competition zones (default one main area). */
  zoneCount: integer("zone_count").notNull().default(1),
  /** Planned events with expected counts, rounds, cutoffs and limits. */
  eventsPlan: jsonb("events_plan")
    .$type<CompetitionEventPlanItem[]>()
    .notNull()
    .default(sql`'[]'::jsonb`),
  /** Featured event for Detalles de competencia (defaults to 333 when unset). */
  mainEventId: text("main_event_id"),

  isChampionship: boolean("is_championship").default(false).notNull(),

  statusPublic: publicStatusEnum("status_public").default("reserved").notNull(),
  statusInternal: internalStatusEnum("status_internal")
    .default("looking_for_venue")
    .notNull(),

  notes: text("notes"),

  trelloAssignedAt: timestamp("trello_assigned_at"),
  ultimatumSetTo: timestamp("ultimatum_set_to"),

  announcedPostedAt: timestamp("announced_posted_at"),
  facebookPostId: text("facebook_post_id"),
  instagramMediaId: text("instagram_media_id"),
  socialPublishedManually: boolean("social_published_manually")
    .default(false)
    .notNull(),
  socialPublishClaimedAt: timestamp("social_publish_claimed_at"),

  socialCustomText: text("social_custom_text"),
  socialTags: text("social_tags"),
  socialFlyerUrl: text("social_flyer_url"),

  finalEmailSubject: text("final_email_subject"),
  finalEmailBody: text("final_email_body"),
  finalEmailSurveyUrl: text("final_email_survey_url"),
  finalEmailCertificatesUrl: text("final_email_certificates_url"),
  finalEmailPhotosUrl: text("final_email_photos_url"),
  finalEmailExpenseUrl: text("final_email_expense_url"),
  finalEmailSentAt: timestamp("final_email_sent_at"),
  finalEmailSentByUserId: text("final_email_sent_by_user_id").references(
    () => user.id,
    { onDelete: "set null" },
  ),
  finalEmailRecipientCount: integer("final_email_recipient_count"),

  informativeEmailSubject: text("informative_email_subject"),
  informativeEmailBody: text("informative_email_body"),
  informativeEmailUpdateNote: text("informative_email_update_note"),
  informativeEmailCheckIn: text("informative_email_check_in"),
  informativeEmailTutorialTime: text("informative_email_tutorial_time"),
  informativeEmailScheduleUrl: text("informative_email_schedule_url"),
  informativeEmailAddress: text("informative_email_address"),
  informativeEmailMapsUrl: text("informative_email_maps_url"),
  informativeEmailParking: text("informative_email_parking"),
  informativeEmailUnofficialEvents: text("informative_email_unofficial_events"),
  informativeEmailGroupsUrl: text("informative_email_groups_url"),
  informativeEmailThanks: text("informative_email_thanks"),
  /** `cubingmexico` (default) or `wca`. Null means the unsent draft still needs the new default. */
  informativeEmailTemplate: text("informative_email_template"),
  informativeEmailSentAt: timestamp("informative_email_sent_at"),
  informativeEmailSentByUserId: text(
    "informative_email_sent_by_user_id",
  ).references(() => user.id, { onDelete: "set null" }),
  informativeEmailRecipientCount: integer("informative_email_recipient_count"),

  customEmailSubject: text("custom_email_subject"),
  customEmailBody: text("custom_email_body"),
  customEmailSentAt: timestamp("custom_email_sent_at"),
  customEmailSentByUserId: text("custom_email_sent_by_user_id").references(
    () => user.id,
    { onDelete: "set null" },
  ),
  customEmailRecipientCount: integer("custom_email_recipient_count"),

  /** Fallback Excel/Drive of scorecard incidents (Captura de Resultados). */
  incidentsSheetUrl: text("incidents_sheet_url"),

  /** Venue details collected on the «Permiso de sede» card. */
  venueName: text("venue_name"),
  venueAddress: text("venue_address"),
  venueMapsUrl: text("venue_maps_url"),
  venueContactName: text("venue_contact_name"),
  venueFurnitureExtras: text("venue_furniture_extras"),
  venueTerms: text("venue_terms"),

  boardId: integer("board_id").references((): AnyPgColumn => boards.id, {
    onDelete: "set null",
  }),

  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export type Competition = InferSelectModel<typeof competitions>;

export const competitionDelegates = pgTable("competition_delegate", {
  competitionId: serial("competition_id")
    .notNull()
    .references(() => competitions.id, { onDelete: "cascade" }),
  delegateWcaId: text("delegate_wca_id")
    .notNull()
    .references(() => user.wcaId, { onDelete: "cascade" }),
  isPrimary: boolean("is_primary").default(false).notNull(),
  status: delegateAssignmentStatusEnum("status").default("accepted").notNull(),
  declineReason: text("decline_reason"),
});

export type CompetitionDelegate = InferSelectModel<typeof competitionDelegates>;

export const competitionOrganizers = pgTable("competition_organizer", {
  competitionId: serial("competition_id")
    .notNull()
    .references(() => competitions.id, { onDelete: "cascade" }),
  organizerUserId: text("organizer_user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  isPrimary: boolean("is_primary").default(false).notNull(),
  /** Free-text role each organizer will cover for this competition. */
  roleDescription: text("role_description"),
  /**
   * When true, this organizer can send competition emails without delegate
   * approval. Default false: their send stays pending until a delegate approves.
   */
  emailSendWithoutApproval: boolean("email_send_without_approval")
    .default(false)
    .notNull(),
});

/** Volunteers organizers plan for a competition; not necessarily AMS users. */
export const competitionStaffMembers = pgTable(
  "competition_staff_member",
  {
    id: serial("id").primaryKey(),
    competitionId: integer("competition_id")
      .notNull()
      .references(() => competitions.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    wcaId: text("wca_id"),
    email: text("email"),
    activities: text("activities")
      .array()
      .$type<StaffActivity[]>()
      .notNull()
      .default(sql`'{}'::text[]`),
    createdByUserId: text("created_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    unique("competition_staff_member_wca_id_unique").on(
      table.competitionId,
      table.wcaId,
    ),
    unique("competition_staff_member_email_unique").on(
      table.competitionId,
      table.email,
    ),
    check(
      "competition_staff_member_activities_check",
      sql`${table.activities} <@ array['judge', 'scrambler', 'runner', 'registration', 'data_entry']::text[]`,
    ),
  ],
);

export type CompetitionStaffMember = InferSelectModel<
  typeof competitionStaffMembers
>;

/** Scorecard incidents logged during results entry (Captura de Resultados). */
export const competitionScorecardIncidents = pgTable(
  "competition_scorecard_incident",
  {
    id: serial("id").primaryKey(),
    competitionId: integer("competition_id")
      .notNull()
      .references(() => competitions.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    eventId: text("event_id").notNull(),
    roundNumber: integer("round_number").notNull(),
    attempt: text("attempt").notNull(),
    registrantId: integer("registrant_id"),
    competitorName: text("competitor_name").notNull(),
    wcaId: text("wca_id"),
    notes: text("notes").notNull().default(""),
    delegateUserId: text("delegate_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    createdByUserId: text("created_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("competition_scorecard_incident_competition_idx").on(
      table.competitionId,
      table.position,
    ),
    check(
      "competition_scorecard_incident_attempt_check",
      sql`${table.attempt} in ('1', '2', '3', '4', '5', 'E1', 'E2')`,
    ),
    check(
      "competition_scorecard_incident_round_check",
      sql`${table.roundNumber} between 1 and 4`,
    ),
  ],
);

export type CompetitionScorecardIncident = InferSelectModel<
  typeof competitionScorecardIncidents
>;

/** Organizers a delegate allowed to run several unannounced competitions at once. */
export const multiCompetitionOrganizers = pgTable(
  "multi_competition_organizer",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    grantedByUserId: text("granted_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
);

export type MultiCompetitionOrganizer = InferSelectModel<
  typeof multiCompetitionOrganizers
>;

export const availability = pgTable(
  "availability",
  {
    id: serial("id").primaryKey(),
    userWcaId: text("user_wca_id")
      .notNull()
      .references(() => user.wcaId, { onDelete: "cascade" }),
    date: date("date").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("availability_user_date_idx").on(table.userWcaId, table.date),
    unique().on(table.userWcaId, table.date),
  ],
);

export type Availability = InferSelectModel<typeof availability>;

export const holidays = pgTable("holiday", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  date: date("date").notNull(),
  official: boolean("official").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type Holiday = InferSelectModel<typeof holidays>;

export const logs = pgTable(
  "log",
  {
    id: serial("id").primaryKey(),
    action: logActionEnum("action").notNull(),
    targetType: logTargetTypeEnum("target_type").notNull(),
    targetId: text("target_id").notNull(),
    actorId: text("actor_id")
      .notNull()
      .references(() => user.id),
    details: jsonb("details"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("log_target_idx").on(table.targetType, table.targetId),
    index("log_actor_idx").on(table.actorId),
  ],
);

export type Logs = InferSelectModel<typeof logs>;
