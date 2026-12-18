import "./env";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { eq } from "drizzle-orm";

import { computeCapitalSummary, formatMxnFromCents } from "./capital-labels";
import { db } from "./index";
import {
  amsCompetitionSettlements,
  amsExpenses,
  competitionBudgets,
  competitions,
  user,
} from "./schema";

const HOLDER_WCA_BY_NICKNAME: Record<string, string> = {
  aru: "2014MART08",
  chin: "2014DZUL02",
  chris: "2016ROBL05",
  jt: "2015CARD01",
  leo: "2016TORO03",
  rocio: "2016RIVE14",
  saul: "2018GONZ21",
};

type ImportMapFile = {
  /** Maps normalized CSV competition name -> prod competition name or id */
  competitionAliases?: Record<string, string | number>;
  /** Overrides keyed by 1-based CSV row number (including header, so first data row is 2) */
  settlementRowOverrides?: Record<
    string,
    {
      competitionId?: number;
      competitionName?: string;
      date?: string;
      stateName?: string;
      responsibleWcaId?: string;
      appendNote?: string;
    }
  >;
  /** Maps expense CSV row number (2-based) -> equipment_acquisition.id */
  expenseAcquisitionLinks?: Record<string, number>;
};

class DryRun extends Error {
  constructor() {
    super("dry-run");
  }
}

function parseCsv(content: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (content[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\r") {
      // skip
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function parseMoneyCents(raw: string | undefined): number | null {
  const cleaned = (raw ?? "").trim().replace(/\$/g, "").replace(/,/g, "");
  if (!cleaned) return null;
  const val = Number.parseFloat(cleaned);
  if (!Number.isFinite(val)) {
    throw new Error(`Monto inválido: "${raw}"`);
  }
  return Math.round(val * 100);
}

function parseDmyDate(raw: string | undefined): string | null {
  const s = (raw ?? "").trim();
  if (!s) return null;
  const parts = s.split("/");
  if (parts.length !== 3) {
    throw new Error(`Fecha inválida: "${raw}"`);
  }
  const day = Number.parseInt(parts[0]!, 10);
  const month = Number.parseInt(parts[1]!, 10);
  let year = Number.parseInt(parts[2]!, 10);
  if (year < 100) year += 2000;
  if (!day || !month || !year) {
    throw new Error(`Fecha inválida: "${raw}"`);
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function normalizeName(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/gi, " ")
    .trim()
    .toLowerCase();
}

function parseArgs(argv: string[]) {
  let folder = "";
  let actorWcaId = "";
  let mapPath = "";
  let dryRun = false;
  let replace = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === "--help" || arg === "-h") {
      console.log(
        "Uso: pnpm --filter @workspace/db db:import-capital <carpeta> --actor <WCA ID> [--map <json>] [--dry-run] [--replace]",
      );
      process.exit(0);
    } else if (arg === "--actor") {
      actorWcaId = (argv[++i] ?? "").trim().toUpperCase();
    } else if (arg === "--map") {
      mapPath = argv[++i] ?? "";
    } else if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--replace") {
      replace = true;
    } else if (!arg.startsWith("-") && !folder) {
      folder = arg;
    }
  }

  if (!folder || !actorWcaId) {
    throw new Error(
      "Falta <carpeta> o --actor <WCA ID>. Usa --help para ver las opciones.",
    );
  }
  return { folder, actorWcaId, mapPath, dryRun, replace };
}

async function main() {
  const { folder, actorWcaId, mapPath, dryRun, replace } = parseArgs(
    process.argv.slice(2),
  );

  const settlementsPath = resolve(
    folder,
    "Capital AMS - Competencias y Remanentes.csv",
  );
  const expensesPath = resolve(folder, "Capital AMS - Egresos AMS.csv");

  const mapConfig: ImportMapFile = mapPath
    ? (JSON.parse(readFileSync(resolve(mapPath), "utf8")) as ImportMapFile)
    : {};

  const settlementsCsv = parseCsv(readFileSync(settlementsPath, "utf8"));
  const expensesCsv = parseCsv(readFileSync(expensesPath, "utf8"));

  const [actor] = await db
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(eq(user.wcaId, actorWcaId))
    .limit(1);
  if (!actor) {
    throw new Error(`No se encontró un usuario con WCA ID ${actorWcaId}`);
  }

  const allUsers = await db
    .select({ id: user.id, name: user.name, wcaId: user.wcaId })
    .from(user);
  const userByWca = new Map<string, { id: string; name: string }>();
  for (const u of allUsers) {
    if (u.wcaId) userByWca.set(u.wcaId.toUpperCase(), { id: u.id, name: u.name });
  }

  const allComps = await db
    .select({
      id: competitions.id,
      name: competitions.name,
      startDate: competitions.startDate,
      budgetId: competitionBudgets.id,
    })
    .from(competitions)
    .leftJoin(
      competitionBudgets,
      eq(competitionBudgets.competitionId, competitions.id),
    );

  const compById = new Map<number, (typeof allComps)[number]>();
  const compByNorm = new Map<string, (typeof allComps)[number]>();
  for (const c of allComps) {
    compById.set(c.id, c);
    if (c.name) compByNorm.set(normalizeName(c.name), c);
  }

  const aliasMap = new Map<string, string | number>();
  for (const [k, v] of Object.entries(mapConfig.competitionAliases ?? {})) {
    aliasMap.set(normalizeName(k), v);
  }

  let matchedCount = 0;
  let unmatchedCount = 0;
  let pendingCount = 0;
  let budgetLinkedCount = 0;
  let acquisitionLinkedCount = 0;
  const unmatchedNames = new Set<string>();

  try {
    await db.transaction(async (tx) => {
      const existingS = await tx
        .select({ id: amsCompetitionSettlements.id })
        .from(amsCompetitionSettlements)
        .limit(1);
      const existingE = await tx
        .select({ id: amsExpenses.id })
        .from(amsExpenses)
        .limit(1);

      if ((existingS.length > 0 || existingE.length > 0) && !replace) {
        throw new Error(
          "Las tablas de Capital AMS ya tienen datos. Usa --replace si quieres reemplazarlos.",
        );
      }
      if (replace) {
        await tx.delete(amsCompetitionSettlements);
        await tx.delete(amsExpenses);
      }

      const summarySettlements: Parameters<typeof computeCapitalSummary>[0] = [];
      const summaryExpenses: Parameters<typeof computeCapitalSummary>[1] = [];

      // Settlements (skip header at index 0)
      for (let i = 1; i < settlementsCsv.length; i++) {
        const row = settlementsCsv[i]!;
        const csvRowNum = i + 1;
        const rawCompName = (row[1] ?? "").trim();
        if (!rawCompName) continue;

        const override =
          mapConfig.settlementRowOverrides?.[String(csvRowNum)] ?? {};

        const competitionName = override.competitionName ?? rawCompName;
        const date = override.date ?? parseDmyDate(row[0]);
        const stateName = override.stateName ?? ((row[2] ?? "").trim() || null);
        const responsibleName = (row[3] ?? "").trim() || null;
        const responsibleWcaId =
          override.responsibleWcaId ??
          ((row[4] ?? "").trim().toUpperCase() || null);
        const responsibleUserId = responsibleWcaId
          ? (userByWca.get(responsibleWcaId)?.id ?? null)
          : null;

        const totalCents = parseMoneyCents(row[5]);
        const delegateExpensesCents = parseMoneyCents(row[6]);
        const wcaDuesCents = parseMoneyCents(row[7]);
        const amsReserveCents = parseMoneyCents(row[8]);
        const otherExpensesCents = parseMoneyCents(row[9]);
        const remanenteCents = parseMoneyCents(row[10]);
        const remanenteExpiresOn = parseDmyDate(row[11]);

        const holderNick = (row[12] ?? "").trim().toLowerCase();
        const holderWca = holderNick
          ? HOLDER_WCA_BY_NICKNAME[holderNick]
          : undefined;
        const holderUser = holderWca ? userByWca.get(holderWca) : undefined;
        if (holderNick && !holderUser) {
          throw new Error(
            `Fila ${csvRowNum}: no se encontró delegado para "${row[12]}"`,
          );
        }

        const rawNotes = (row[13] ?? "").trim();
        const notes = [rawNotes, override.appendNote]
          .filter(Boolean)
          .join(" | ") || null;

        const allAmountsEmpty =
          totalCents === null &&
          delegateExpensesCents === null &&
          wcaDuesCents === null &&
          amsReserveCents === null &&
          otherExpensesCents === null &&
          (remanenteCents === null || remanenteCents === 0);

        const status = allAmountsEmpty ? "pending" : "settled";
        if (status === "pending") pendingCount++;

        let matchedComp: (typeof allComps)[number] | undefined;
        if (override.competitionId !== undefined) {
          matchedComp = compById.get(override.competitionId);
        } else {
          const norm = normalizeName(competitionName);
          const alias = aliasMap.get(norm);
          if (typeof alias === "number") {
            matchedComp = compById.get(alias);
          } else if (typeof alias === "string") {
            matchedComp = compByNorm.get(normalizeName(alias));
          } else {
            matchedComp = compByNorm.get(norm);
          }
        }

        if (matchedComp) {
          matchedCount++;
          if (matchedComp.budgetId) budgetLinkedCount++;
        } else {
          unmatchedCount++;
          unmatchedNames.add(competitionName);
        }

        await tx.insert(amsCompetitionSettlements).values({
          date,
          competitionId: matchedComp?.id ?? null,
          budgetId: matchedComp?.budgetId ?? null,
          competitionName,
          stateName,
          responsibleName,
          responsibleWcaId,
          responsibleUserId,
          status,
          totalCents: status === "pending" ? null : totalCents,
          delegateExpensesCents:
            status === "pending" ? null : delegateExpensesCents,
          wcaDuesCents: status === "pending" ? null : wcaDuesCents,
          amsReserveCents: status === "pending" ? null : amsReserveCents,
          otherExpensesCents: status === "pending" ? null : otherExpensesCents,
          remanenteCents: status === "pending" ? null : remanenteCents,
          remanenteExpiresOn,
          holderUserId: holderUser?.id ?? null,
          notes,
          createdByUserId: actor.id,
        });

        summarySettlements.push({
          status,
          holderUserId: holderUser?.id ?? null,
          holderName: holderUser?.name ?? null,
          holderWcaId: holderWca ?? null,
          amsReserveCents: status === "pending" ? null : amsReserveCents,
          remanenteCents: status === "pending" ? null : remanenteCents,
        });
      }

      // Expenses (skip header at index 0)
      for (let i = 1; i < expensesCsv.length; i++) {
        const row = expensesCsv[i]!;
        const csvRowNum = i + 1;
        const concept = (row[1] ?? "").trim();
        const amountCents = parseMoneyCents(row[2]);
        if (!concept || amountCents === null) continue;

        const date = parseDmyDate(row[0]);
        const holderNick = (row[3] ?? "").trim().toLowerCase();
        const holderWca = holderNick
          ? HOLDER_WCA_BY_NICKNAME[holderNick]
          : undefined;
        const holderUser = holderWca ? userByWca.get(holderWca) : undefined;
        if (holderNick && !holderUser) {
          throw new Error(
            `Egreso fila ${csvRowNum}: no se encontró delegado para "${row[3]}"`,
          );
        }

        const receiptLabel = (row[4] ?? "").trim() || null;
        const notes = (row[5] ?? "").trim() || null;
        const equipmentAcquisitionId =
          mapConfig.expenseAcquisitionLinks?.[String(csvRowNum)] ?? null;
        if (equipmentAcquisitionId) acquisitionLinkedCount++;

        await tx.insert(amsExpenses).values({
          date,
          concept,
          amountCents,
          holderUserId: holderUser?.id ?? null,
          receiptLabel,
          notes,
          equipmentAcquisitionId,
          createdByUserId: actor.id,
        });

        summaryExpenses.push({
          holderUserId: holderUser?.id ?? null,
          holderName: holderUser?.name ?? null,
          holderWcaId: holderWca ?? null,
          amountCents,
        });
      }

      const summary = computeCapitalSummary(
        summarySettlements,
        summaryExpenses,
      );

      console.log("\n=== Resumen calculado ===");
      for (const h of summary.holders) {
        console.log(
          `  ${h.holderName.padEnd(38)} Capital: ${formatMxnFromCents(h.capitalCents).padStart(12)}  Remanentes: ${formatMxnFromCents(h.remanentesCents).padStart(12)}  Total: ${formatMxnFromCents(h.totalCents).padStart(12)}`,
        );
      }
      console.log("-------------------------");
      console.log(
        `  TOTAL Capital AMS: ${formatMxnFromCents(summary.totals.capitalCents)}`,
      );
      console.log(
        `  TOTAL Remanentes:  ${formatMxnFromCents(summary.totals.remanentesCents)}`,
      );
      console.log(
        `  Competencias ligadas: ${matchedCount} (con presupuesto: ${budgetLinkedCount}), sin ligar: ${unmatchedCount}, pendientes: ${pendingCount}`,
      );
      console.log(`  Egresos ligados a adquisiciones: ${acquisitionLinkedCount}`);
      if (unmatchedNames.size > 0) {
        console.log(
          `  Sin ligar (${unmatchedNames.size} nombres únicos): ${[...unmatchedNames].sort().join(", ")}`,
        );
      }

      if (dryRun) {
        throw new DryRun();
      }
    });
    console.log("\nImportación completada.");
  } catch (err) {
    if (err instanceof DryRun) {
      console.log("\n[dry-run] Transacción revertida, sin cambios en BD.");
      return;
    }
    throw err;
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
