import { InferSelectModel, sql } from "drizzle-orm";
import {
  index,
  integer,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import {
  competitionEmailSendChannelEnum,
  competitionEmailSendKindEnum,
} from "./competition-email-sends";
import { competitions } from "./competitions";

export const competitionEmailSendRequestStatusEnum = pgEnum(
  "competition_email_send_request_status",
  ["pending", "approved", "rejected", "cancelled"],
);

export type CompetitionEmailSendRequestStatus =
  (typeof competitionEmailSendRequestStatusEnum.enumValues)[number];

export const competitionEmailSendRequests = pgTable(
  "competition_email_send_request",
  {
    id: serial("id").primaryKey(),
    competitionId: integer("competition_id")
      .notNull()
      .references(() => competitions.id, { onDelete: "cascade" }),
    kind: competitionEmailSendKindEnum("kind").notNull(),
    channel: competitionEmailSendChannelEnum("channel").notNull(),
    status: competitionEmailSendRequestStatusEnum("status")
      .default("pending")
      .notNull(),
    requestedByUserId: text("requested_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    reviewedByUserId: text("reviewed_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    requestedAt: timestamp("requested_at").defaultNow().notNull(),
    reviewedAt: timestamp("reviewed_at"),
    subject: text("subject").notNull(),
    html: text("html").notNull(),
    replyTo: text("reply_to"),
  },
  (table) => [
    index("competition_email_send_request_competition_kind_idx").on(
      table.competitionId,
      table.kind,
      table.requestedAt,
    ),
    uniqueIndex("competition_email_send_request_pending_unique")
      .on(table.competitionId, table.kind)
      .where(sql`${table.status} = 'pending'`),
  ],
);

export type CompetitionEmailSendRequest = InferSelectModel<
  typeof competitionEmailSendRequests
>;
