import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { db } from "@workspace/db";
import { eq, asc } from "drizzle-orm";
import {
  availability,
  competitions,
  regions,
  states,
  user,
  type Competition,
  type Region,
  type State,
} from "@workspace/db/schema";

import {
  toCalendarCompetition,
  type CalendarCompetition,
} from "./calendar-competition";

type CompetitionCalendarRow = Competition & {
  state: State & { region: Region };
};

async function getCompetitionRowsForRegion(
  regionFilter: string | undefined,
): Promise<CompetitionCalendarRow[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("calendar-competitions");
  if (regionFilter) cacheTag(`calendar-competitions-${regionFilter}`);

  const compsRaw = await db
    .select()
    .from(competitions)
    .innerJoin(states, eq(competitions.stateId, states.id))
    .innerJoin(regions, eq(states.regionId, regions.id))
    .where(regionFilter ? eq(regions.id, regionFilter) : undefined)
    .orderBy(asc(competitions.startDate));

  return compsRaw.map((row) => ({
    ...row.competition,
    state: { ...row.state, region: row.region },
  }));
}

export async function getCompetitionsForRegion(
  regionFilter: string | undefined,
  viewerIsDelegate: boolean,
): Promise<CalendarCompetition[]> {
  const rows = await getCompetitionRowsForRegion(regionFilter);
  return rows.flatMap((row) => {
    const competition = toCalendarCompetition(row, viewerIsDelegate);
    return competition ? [competition] : [];
  });
}

export async function getAvailabilityDates(regionFilter?: string) {
  "use cache";
  cacheLife("hours");
  cacheTag("calendar-availability");
  if (regionFilter) cacheTag(`calendar-availability-${regionFilter}`);

  return db
    .selectDistinct({ date: availability.date })
    .from(availability)
    .innerJoin(user, eq(availability.userWcaId, user.wcaId))
    .innerJoin(regions, eq(user.regionId, regions.id))
    .innerJoin(states, eq(regions.id, states.regionId))
    .where(regionFilter ? eq(regions.id, regionFilter) : undefined)
    .orderBy(asc(availability.date));
}

export async function getHolidays() {
  "use cache";
  cacheLife("days");
  cacheTag("calendar-holidays");

  return db.query.holidays.findMany();
}

export async function getRegions() {
  "use cache";
  cacheLife("days");
  cacheTag("calendar-regions");

  return db.query.regions.findMany({
    orderBy: (t, { asc }) => [asc(t.displayName)],
  });
}
