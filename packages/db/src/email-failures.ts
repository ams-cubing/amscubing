import { count, desc, eq, inArray, sql } from "drizzle-orm";

import type { db } from "./index";
import {
  emailDeliveryFailures,
  type EmailDeliveryFailure,
  type EmailDeliveryFailureStatus,
} from "./schema";

type DbOrTx = Pick<
  typeof db,
  "select" | "insert" | "update" | "delete" | "query"
>;

export type NewEmailFailureInput = {
  toEmail: string;
  subject: string;
  html: string;
  replyTo?: string | string[] | null;
  context?: string | null;
  errorMessage?: string | null;
  errorCode?: string | null;
};

export async function recordEmailFailures(
  dbOrTx: DbOrTx,
  items: NewEmailFailureInput[],
): Promise<number> {
  if (items.length === 0) return 0;
  const now = new Date();
  await dbOrTx.insert(emailDeliveryFailures).values(
    items.map((item) => ({
      toEmail: item.toEmail.trim(),
      subject: item.subject,
      html: item.html,
      replyTo: item.replyTo ?? null,
      context: item.context?.trim() || null,
      status: "pending" as const,
      errorMessage: item.errorMessage?.slice(0, 1000) ?? null,
      errorCode: item.errorCode?.slice(0, 120) ?? null,
      attempts: 1,
      createdAt: now,
      lastAttemptAt: now,
    })),
  );
  return items.length;
}

export async function listEmailFailures(
  dbOrTx: DbOrTx,
  options?: {
    status?: EmailDeliveryFailureStatus | "all";
    limit?: number;
  },
): Promise<EmailDeliveryFailure[]> {
  const status = options?.status ?? "pending";
  const limit = Math.min(Math.max(options?.limit ?? 200, 1), 500);
  const query = dbOrTx
    .select()
    .from(emailDeliveryFailures)
    .orderBy(desc(emailDeliveryFailures.createdAt), desc(emailDeliveryFailures.id))
    .limit(limit);

  if (status === "all") return query;
  return query.where(eq(emailDeliveryFailures.status, status));
}

export async function countPendingEmailFailures(
  dbOrTx: DbOrTx,
): Promise<number> {
  const [row] = await dbOrTx
    .select({ value: count() })
    .from(emailDeliveryFailures)
    .where(eq(emailDeliveryFailures.status, "pending"));
  return row?.value ?? 0;
}

export async function getPendingEmailFailuresByIds(
  dbOrTx: DbOrTx,
  ids: number[],
): Promise<EmailDeliveryFailure[]> {
  if (ids.length === 0) return [];
  return dbOrTx
    .select()
    .from(emailDeliveryFailures)
    .where(inArray(emailDeliveryFailures.id, ids));
}

export async function markEmailFailureSent(
  dbOrTx: DbOrTx,
  ids: number[],
): Promise<void> {
  if (ids.length === 0) return;
  const now = new Date();
  await dbOrTx
    .update(emailDeliveryFailures)
    .set({
      status: "sent",
      sentAt: now,
      lastAttemptAt: now,
      attempts: sql`${emailDeliveryFailures.attempts} + 1`,
      errorMessage: null,
      errorCode: null,
    })
    .where(inArray(emailDeliveryFailures.id, ids));
}

export async function markEmailFailureRetryFailed(
  dbOrTx: DbOrTx,
  ids: number[],
  error?: { errorMessage?: string | null; errorCode?: string | null },
): Promise<void> {
  if (ids.length === 0) return;
  await dbOrTx
    .update(emailDeliveryFailures)
    .set({
      lastAttemptAt: new Date(),
      attempts: sql`${emailDeliveryFailures.attempts} + 1`,
      errorMessage: error?.errorMessage?.slice(0, 1000) ?? null,
      errorCode: error?.errorCode?.slice(0, 120) ?? null,
    })
    .where(inArray(emailDeliveryFailures.id, ids));
}

export async function dismissEmailFailures(
  dbOrTx: DbOrTx,
  ids: number[],
): Promise<number> {
  if (ids.length === 0) return 0;
  const updated = await dbOrTx
    .update(emailDeliveryFailures)
    .set({ status: "dismissed" })
    .where(inArray(emailDeliveryFailures.id, ids))
    .returning({ id: emailDeliveryFailures.id });
  return updated.length;
}
