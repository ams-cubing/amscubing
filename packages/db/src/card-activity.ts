import { db } from "./index";
import { cardActivities } from "./schema/boards";

type DbOrTx = Pick<typeof db, "insert">;

export type CardActivityAction =
  (typeof cardActivities.$inferInsert)["action"];

export async function recordCardActivity(
  dbx: DbOrTx,
  input: {
    cardId: number;
    actorId?: string | null;
    action: CardActivityAction;
    details?: Record<string, unknown>;
  },
) {
  await dbx.insert(cardActivities).values({
    cardId: input.cardId,
    actorId: input.actorId ?? null,
    action: input.action,
    details: input.details ?? {},
  });
}
