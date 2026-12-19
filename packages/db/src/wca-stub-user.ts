import { eq } from "drizzle-orm";

import type { db } from "./index";
import { user } from "./schema";

/** Works with the root db or a transaction handle. */
export type DbLike = Pick<typeof db, "query" | "insert">;

export type WcaPersonInput = {
  wcaId: string;
  name: string;
  avatarUrl: string | null;
};

/**
 * Returns the user id for a WCA person, creating a placeholder account when
 * none exists. The first WCA OAuth login claims the placeholder (see
 * `claimWcaStubUser` in @workspace/auth), so people can be assigned as
 * delegates or organizers before they ever log in.
 */
export async function ensureWcaStubUser(
  dbx: DbLike,
  person: WcaPersonInput,
): Promise<{ id: string; created: boolean }> {
  const existing = await dbx.query.user.findFirst({
    where: eq(user.wcaId, person.wcaId),
    columns: { id: true },
  });
  if (existing) return { id: existing.id, created: false };

  const [row] = await dbx
    .insert(user)
    .values({
      id: crypto.randomUUID(),
      wcaId: person.wcaId,
      name: person.name,
      email: `${person.wcaId}@ams.placeholder`,
      image: person.avatarUrl,
      role: "user",
    })
    .returning({ id: user.id });

  if (!row) {
    throw new Error(`No se pudo crear el usuario ${person.wcaId}`);
  }
  return { id: row.id, created: true };
}
