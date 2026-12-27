import { InferSelectModel } from "drizzle-orm";
import {
  index,
  integer,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import { competitions } from "./competitions";

export const competitionEmailSendKindEnum = pgEnum(
  "competition_email_send_kind",
  ["informative", "final", "custom"],
);

export type CompetitionEmailSendKind =
  (typeof competitionEmailSendKindEnum.enumValues)[number];

export const competitionEmailSendChannelEnum = pgEnum(
  "competition_email_send_channel",
  ["resend", "manual"],
);

export type CompetitionEmailSendChannel =
  (typeof competitionEmailSendChannelEnum.enumValues)[number];

export const competitionEmailSendStatusEnum = pgEnum(
  "competition_email_send_status",
  ["sent", "partial", "simulated"],
);

export type CompetitionEmailSendStatus =
  (typeof competitionEmailSendStatusEnum.enumValues)[number];

export const competitionEmailSendRecipientStatusEnum = pgEnum(
  "competition_email_send_recipient_status",
  ["sent", "failed"],
);

export type CompetitionEmailSendRecipientStatus =
  (typeof competitionEmailSendRecipientStatusEnum.enumValues)[number];

export const competitionEmailSends = pgTable(
  "competition_email_send",
  {
    id: serial("id").primaryKey(),
    competitionId: integer("competition_id")
      .notNull()
      .references(() => competitions.id, { onDelete: "cascade" }),
    kind: competitionEmailSendKindEnum("kind").notNull(),
    channel: competitionEmailSendChannelEnum("channel").notNull(),
    status: competitionEmailSendStatusEnum("status").notNull(),
    subject: text("subject").notNull(),
    html: text("html").notNull(),
    replyTo: text("reply_to"),
    sentByUserId: text("sent_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    sentAt: timestamp("sent_at").defaultNow().notNull(),
    recipientCount: integer("recipient_count").notNull(),
    attemptedCount: integer("attempted_count").notNull(),
  },
  (table) => [
    index("competition_email_send_competition_kind_sent_idx").on(
      table.competitionId,
      table.kind,
      table.sentAt,
    ),
  ],
);

export type CompetitionEmailSend = InferSelectModel<
  typeof competitionEmailSends
>;

export const competitionEmailSendRecipients = pgTable(
  "competition_email_send_recipient",
  {
    id: serial("id").primaryKey(),
    sendId: integer("send_id")
      .notNull()
      .references(() => competitionEmailSends.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    email: text("email").notNull(),
    status: competitionEmailSendRecipientStatusEnum("status").notNull(),
  },
  (table) => [
    index("competition_email_send_recipient_send_idx").on(table.sendId),
  ],
);

export type CompetitionEmailSendRecipient = InferSelectModel<
  typeof competitionEmailSendRecipients
>;
