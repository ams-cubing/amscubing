import { type InferSelectModel } from "drizzle-orm";
import {
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import { competitionBudgets } from "./budget";
import { competitions } from "./competitions";
import { equipmentAcquisitions } from "./equipment";

export const amsSettlementStatusEnum = pgEnum("ams_settlement_status", [
  "pending",
  "settled",
]);

export const amsCompetitionSettlements = pgTable(
  "ams_competition_settlement",
  {
    id: serial("id").primaryKey(),
    date: date("date"),
    competitionId: integer("competition_id").references(() => competitions.id, {
      onDelete: "set null",
    }),
    budgetId: integer("budget_id").references(() => competitionBudgets.id, {
      onDelete: "set null",
    }),
    competitionName: text("competition_name").notNull(),
    stateName: text("state_name"),
    responsibleName: text("responsible_name"),
    responsibleWcaId: text("responsible_wca_id"),
    responsibleUserId: text("responsible_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    status: amsSettlementStatusEnum("status").notNull().default("settled"),
    totalCents: integer("total_cents"),
    delegateExpensesCents: integer("delegate_expenses_cents"),
    wcaDuesCents: integer("wca_dues_cents"),
    amsReserveCents: integer("ams_reserve_cents"),
    otherExpensesCents: integer("other_expenses_cents"),
    remanenteCents: integer("remanente_cents"),
    remanenteExpiresOn: date("remanente_expires_on"),
    holderUserId: text("holder_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    notes: text("notes"),
    createdByUserId: text("created_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("ams_competition_settlement_competition_idx").on(table.competitionId),
    index("ams_competition_settlement_holder_idx").on(table.holderUserId),
    index("ams_competition_settlement_responsible_wca_idx").on(
      table.responsibleWcaId,
    ),
    index("ams_competition_settlement_responsible_user_idx").on(
      table.responsibleUserId,
    ),
  ],
);

export type AmsCompetitionSettlement = InferSelectModel<
  typeof amsCompetitionSettlements
>;

export const amsExpenses = pgTable(
  "ams_expense",
  {
    id: serial("id").primaryKey(),
    date: date("date"),
    concept: text("concept").notNull(),
    amountCents: integer("amount_cents").notNull(),
    holderUserId: text("holder_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    receiptLabel: text("receipt_label"),
    receiptUrl: text("receipt_url"),
    notes: text("notes"),
    equipmentAcquisitionId: integer("equipment_acquisition_id").references(
      () => equipmentAcquisitions.id,
      { onDelete: "set null" },
    ),
    createdByUserId: text("created_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("ams_expense_holder_idx").on(table.holderUserId),
    index("ams_expense_acquisition_idx").on(table.equipmentAcquisitionId),
  ],
);

export type AmsExpense = InferSelectModel<typeof amsExpenses>;
