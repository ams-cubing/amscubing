import { eq, inArray } from "drizzle-orm";

import { competitionBoardName } from "./clone-board";
import { isWcaEventId } from "./competition-format-rules";
import {
  displayCityFromWcaCity,
  resolveMexicoStateFromWcaCity,
} from "./data/mexico";
import { db } from "./index";
import {
  boards,
  competitionDelegates,
  competitionOrganizers,
  competitions,
  logs,
  user,
} from "./schema";
import type { CompetitionEventPlanItem } from "./schema/competitions";
import { ensureWcaStubUser, type WcaPersonInput } from "./wca-stub-user";

export type WcaCompetitionSyncSource = {
  name: string | null;
  shortName: string | null;
  city: string | null;
  startDate: string | null;
  endDate: string | null;
  competitorLimit: number | null;
  mainEventId: string | null;
  /** WCA `event_ids`. Empty or undefined leaves the events plan untouched. */
  eventIds?: string[];
  venueName?: string | null;
  venueAddress?: string | null;
  /** WCA delegates. Missing ones are added as accepted; local ones are kept. */
  delegates?: WcaPersonInput[];
  /** WCA organizers. Missing ones are added as non-primary; local ones are kept. */
  organizers?: WcaPersonInput[];
};

export type CompetitionWcaSyncField =
  | "name"
  | "startDate"
  | "endDate"
  | "capacity"
  | "mainEventId"
  | "city"
  | "stateId"
  | "eventsPlan"
  | "venueName"
  | "venueAddress"
  | "boardName"
  | "delegates"
  | "organizers";

export type ApplyCompetitionWcaSyncResult =
  | {
      ok: true;
      updatedFields: CompetitionWcaSyncField[];
      message: string;
    }
  | {
      ok: false;
      updatedFields: [];
      message: string;
    };

type CompetitionSyncRow = {
  name: string | null;
  city: string;
  stateId: string;
  startDate: string;
  endDate: string;
  capacity: number;
  mainEventId: string | null;
  wcaCompetitionUrl: string | null;
  statusPublic: string;
  eventsPlan?: CompetitionEventPlanItem[] | null;
  venueName?: string | null;
  venueAddress?: string | null;
};

type CompetitionPatch = Partial<
  Pick<
    typeof competitions.$inferInsert,
    | "name"
    | "startDate"
    | "endDate"
    | "capacity"
    | "mainEventId"
    | "city"
    | "stateId"
    | "eventsPlan"
    | "venueName"
    | "venueAddress"
  >
>;

/**
 * Mirrors the WCA event list while keeping existing round details.
 * Returns null when nothing changes (or WCA has no valid events yet).
 */
export function mergeEventsPlanFromWca(
  current: CompetitionEventPlanItem[],
  wcaEventIds: string[],
  defaultExpectedCompetitors: number,
): CompetitionEventPlanItem[] | null {
  const wanted = [
    ...new Set(
      wcaEventIds
        .map((id) => id.trim())
        .filter((id) => id.length > 0 && isWcaEventId(id)),
    ),
  ];
  if (wanted.length === 0) return null;

  const currentIds = current.map((item) => item.eventId);
  const sameSet =
    currentIds.length === wanted.length &&
    wanted.every((id) => currentIds.includes(id));
  if (sameSet) return null;

  const byId = new Map(current.map((item) => [item.eventId, item] as const));
  return wanted.map(
    (eventId) =>
      byId.get(eventId) ?? {
        eventId,
        expectedCompetitors: defaultExpectedCompetitors,
        rounds: 1,
        cutoffCs: null,
        timeLimitCs: null,
      },
  );
}

export function buildCompetitionPatchFromWca(
  row: CompetitionSyncRow,
  wca: WcaCompetitionSyncSource,
): CompetitionPatch {
  const patch: CompetitionPatch = {};

  const wcaName = (wca.name?.trim() || wca.shortName?.trim() || null) || null;
  if (wcaName && wcaName !== (row.name ?? null)) {
    patch.name = wcaName;
  }

  if (wca.startDate && wca.startDate !== row.startDate) {
    patch.startDate = wca.startDate;
  }

  if (wca.endDate && wca.endDate !== row.endDate) {
    patch.endDate = wca.endDate;
  }

  if (
    typeof wca.competitorLimit === "number" &&
    wca.competitorLimit > 0 &&
    wca.competitorLimit !== row.capacity
  ) {
    patch.capacity = wca.competitorLimit;
  }

  if (wca.mainEventId && wca.mainEventId !== (row.mainEventId ?? null)) {
    patch.mainEventId = wca.mainEventId;
  }

  if (wca.city?.trim()) {
    const stateId = resolveMexicoStateFromWcaCity(wca.city);
    const city = displayCityFromWcaCity(wca.city);
    if (stateId && city) {
      if (city !== row.city) patch.city = city;
      if (stateId !== row.stateId) patch.stateId = stateId;
    }
  }

  if (wca.eventIds) {
    const eventsPlan = mergeEventsPlanFromWca(
      row.eventsPlan ?? [],
      wca.eventIds,
      patch.capacity ?? row.capacity,
    );
    if (eventsPlan) patch.eventsPlan = eventsPlan;
  }

  const venueName = wca.venueName?.trim() || null;
  if (venueName && venueName !== (row.venueName ?? null)) {
    patch.venueName = venueName;
  }

  const venueAddress = wca.venueAddress?.trim() || null;
  if (venueAddress && venueAddress !== (row.venueAddress ?? null)) {
    patch.venueAddress = venueAddress;
  }

  return patch;
}

function dedupePeople(people: WcaPersonInput[] | undefined) {
  const seen = new Set<string>();
  const result: WcaPersonInput[] = [];
  for (const person of people ?? []) {
    const wcaId = person.wcaId.trim().toUpperCase();
    if (!wcaId || seen.has(wcaId)) continue;
    seen.add(wcaId);
    result.push({ ...person, wcaId });
  }
  return result;
}

/**
 * Apply WCA fields onto a local competition row.
 * Callers fetch WCA details (via `@workspace/social`) and pass them here.
 */
export async function applyCompetitionWcaSync(input: {
  competitionId: number;
  actorId: string;
  wca: WcaCompetitionSyncSource;
  /**
   * When true (default), refuse unless `statusPublic === "announced"`.
   * Announce flows may pass false so sync can run right after the transition
   * write, or on the same request before re-reading status.
   */
  requireAnnounced?: boolean;
}): Promise<ApplyCompetitionWcaSyncResult> {
  const requireAnnounced = input.requireAnnounced ?? true;

  const competition = await db.query.competitions.findFirst({
    where: eq(competitions.id, input.competitionId),
    columns: {
      name: true,
      city: true,
      stateId: true,
      startDate: true,
      endDate: true,
      capacity: true,
      mainEventId: true,
      wcaCompetitionUrl: true,
      statusPublic: true,
      eventsPlan: true,
      venueName: true,
      venueAddress: true,
    },
  });

  if (!competition) {
    return {
      ok: false,
      updatedFields: [],
      message: "Competencia no encontrada",
    };
  }

  if (requireAnnounced && competition.statusPublic !== "announced") {
    return {
      ok: false,
      updatedFields: [],
      message: "Solo se sincronizan competencias anunciadas",
    };
  }

  if (!competition.wcaCompetitionUrl?.trim()) {
    return {
      ok: false,
      updatedFields: [],
      message: "La competencia no tiene URL de la WCA",
    };
  }

  const patch = buildCompetitionPatchFromWca(competition, input.wca);

  const board = await db.query.boards.findFirst({
    where: eq(boards.competitionId, input.competitionId),
    columns: { id: true, name: true },
  });
  const nextBoardName = competitionBoardName({
    name: patch.name ?? competition.name,
    city: patch.city ?? competition.city,
    startDate: patch.startDate ?? competition.startDate,
  });
  const boardNameChanged = Boolean(board) && board?.name !== nextBoardName;

  const wcaDelegates = dedupePeople(input.wca.delegates);
  const wcaOrganizers = dedupePeople(input.wca.organizers);

  const linkedDelegates = await db
    .select({ wcaId: competitionDelegates.delegateWcaId })
    .from(competitionDelegates)
    .where(eq(competitionDelegates.competitionId, input.competitionId));
  const linkedDelegateWcaIds = new Set(linkedDelegates.map((row) => row.wcaId));
  const missingDelegates = wcaDelegates.filter(
    (person) => !linkedDelegateWcaIds.has(person.wcaId),
  );

  let missingOrganizers: WcaPersonInput[] = [];
  if (wcaOrganizers.length > 0) {
    const linkedOrganizers = await db
      .select({ userId: competitionOrganizers.organizerUserId })
      .from(competitionOrganizers)
      .where(eq(competitionOrganizers.competitionId, input.competitionId));
    const linkedUserIds = new Set(linkedOrganizers.map((row) => row.userId));
    const existingUsers = await db
      .select({ id: user.id, wcaId: user.wcaId })
      .from(user)
      .where(
        inArray(
          user.wcaId,
          wcaOrganizers.map((person) => person.wcaId),
        ),
      );
    const userIdByWcaId = new Map(
      existingUsers.map((row) => [row.wcaId, row.id] as const),
    );
    missingOrganizers = wcaOrganizers.filter((person) => {
      const userId = userIdByWcaId.get(person.wcaId);
      return !userId || !linkedUserIds.has(userId);
    });
  }

  const updatedFields: CompetitionWcaSyncField[] = Object.keys(
    patch,
  ) as CompetitionWcaSyncField[];
  if (boardNameChanged) updatedFields.push("boardName");
  if (missingDelegates.length > 0) updatedFields.push("delegates");
  if (missingOrganizers.length > 0) updatedFields.push("organizers");

  if (updatedFields.length === 0) {
    return {
      ok: true,
      updatedFields: [],
      message: "Los datos locales ya coinciden con la WCA",
    };
  }

  await db.transaction(async (tx) => {
    if (Object.keys(patch).length > 0) {
      await tx
        .update(competitions)
        .set({
          ...patch,
          updatedAt: new Date(),
        })
        .where(eq(competitions.id, input.competitionId));
    }

    if (boardNameChanged) {
      await tx
        .update(boards)
        .set({ name: nextBoardName, updatedAt: new Date() })
        .where(eq(boards.competitionId, input.competitionId));
    }

    for (const person of missingDelegates) {
      // A delegate row references user.wcaId, so the account must exist first.
      await ensureWcaStubUser(tx, person);
      await tx.insert(competitionDelegates).values({
        competitionId: input.competitionId,
        delegateWcaId: person.wcaId,
        status: "accepted",
        isPrimary: false,
      });
    }

    for (const person of missingOrganizers) {
      const { id: organizerUserId } = await ensureWcaStubUser(tx, person);
      await tx.insert(competitionOrganizers).values({
        competitionId: input.competitionId,
        organizerUserId,
        isPrimary: false,
      });
    }

    await tx.insert(logs).values({
      action: "update_competition",
      targetType: "competition",
      targetId: String(input.competitionId),
      actorId: input.actorId,
      details: {
        source: "wca_sync",
        updatedFields,
        patch,
        boardName: boardNameChanged ? nextBoardName : null,
        addedDelegates: missingDelegates.map((person) => person.wcaId),
        addedOrganizers: missingOrganizers.map((person) => person.wcaId),
      },
    });
  });

  return {
    ok: true,
    updatedFields,
    message:
      updatedFields.length === 1
        ? "Se actualizó 1 campo desde la WCA"
        : `Se actualizaron ${updatedFields.length} campos desde la WCA`,
  };
}
