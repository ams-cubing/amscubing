import { InferSelectModel, sql } from "drizzle-orm";
import {
  index,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

import { user } from "./auth";

export const notificationTypeEnum = pgEnum("notification_type", [
  "card_assigned",
  "card_comment",
  "card_mention",
  "card_ready_for_review",
  "board_member_joined",
  "delegate_added",
  "delegate_removed",
  "organizer_added",
  "organizer_removed",
  "competition_status_changed",
  "competition_readiness",
  "date_requested",
  "date_request_accepted",
  "date_request_declined",
  "ultimatum_sent",
  "blog_comment_pending",
  "blog_comment_approved",
  "blog_comment_hidden",
  "blog_staff_changed",
  "course_staff_changed",
  "course_completed",
  "course_published",
  "equipment_loaned",
  "equipment_returned",
  "equipment_transferred",
  "equipment_requested",
  "equipment_confirmed",
  "budget_plan_submitted",
  "budget_expense_proposed",
  "budget_mid_submitted",
  "budget_final_submitted",
  "budget_stage_approved",
  "beta_feature_changed",
  "staff_course_reminder",
  "competition_email_send_requested",
  "competition_email_send_approved",
  "competition_email_send_rejected",
]);

export type NotificationType = (typeof notificationTypeEnum.enumValues)[number];

export type NotificationPayload = {
  boardId?: number;
  boardName?: string;
  cardId?: number;
  cardTitle?: string;
  competitionId?: number;
  dateRequestId?: number;
  city?: string;
  statusPublic?: string;
  statusInternal?: string;
  statusLabel?: string;
  actorName?: string;
  suggestionKind?: string;
  postId?: number;
  postTitle?: string;
  commentId?: number;
  courseId?: number;
  courseTitle?: string;
  role?: string;
  loanId?: number;
  sku?: string;
  requestId?: number;
  emailKind?: string;
  budgetId?: number;
  budgetStage?: string;
  reviewNote?: string;
};

export const notifications = pgTable(
  "notification",
  {
    id: serial("id").primaryKey(),
    recipientId: text("recipient_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    actorId: text("actor_id").references(() => user.id, {
      onDelete: "set null",
    }),
    type: notificationTypeEnum("type").notNull(),
    title: text("title").notNull(),
    href: text("href").notNull(),
    payload: jsonb("payload").$type<NotificationPayload>(),
    readAt: timestamp("read_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("notification_recipient_created_idx").on(
      table.recipientId,
      table.createdAt,
    ),
    index("notification_recipient_unread_idx")
      .on(table.recipientId)
      .where(sql`${table.readAt} is null`),
  ],
);

export type Notification = InferSelectModel<typeof notifications>;
