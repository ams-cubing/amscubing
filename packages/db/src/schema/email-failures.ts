import { InferSelectModel } from "drizzle-orm";
import {
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const emailDeliveryFailureStatusEnum = pgEnum(
  "email_delivery_failure_status",
  ["pending", "sent", "dismissed"],
);

export type EmailDeliveryFailureStatus =
  (typeof emailDeliveryFailureStatusEnum.enumValues)[number];

export const emailDeliveryFailures = pgTable(
  "email_delivery_failure",
  {
    id: serial("id").primaryKey(),
    toEmail: text("to_email").notNull(),
    subject: text("subject").notNull(),
    html: text("html").notNull(),
    replyTo: jsonb("reply_to").$type<string | string[] | null>(),
    context: text("context"),
    status: emailDeliveryFailureStatusEnum("status")
      .default("pending")
      .notNull(),
    errorMessage: text("error_message"),
    errorCode: text("error_code"),
    attempts: integer("attempts").default(1).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    lastAttemptAt: timestamp("last_attempt_at").defaultNow().notNull(),
    sentAt: timestamp("sent_at"),
  },
  (table) => [
    index("email_delivery_failure_status_created_idx").on(
      table.status,
      table.createdAt,
    ),
  ],
);

export type EmailDeliveryFailure = InferSelectModel<
  typeof emailDeliveryFailures
>;
