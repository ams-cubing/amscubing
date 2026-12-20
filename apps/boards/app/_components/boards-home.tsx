"use client";

import { useMemo } from "react";
import {
  parseAsBoolean,
  parseAsInteger,
  parseAsString,
  parseAsStringEnum,
  useQueryStates,
} from "nuqs";

import type { Competition } from "@workspace/db/schema";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";

import {
  partitionHomeBoards,
  type HomeBoard,
} from "@/lib/home-boards";
import { formatPublicStatus } from "@/lib/competition-status";

import { BoardList } from "./board-list";
import { CreateBoardDialog } from "./create-board-dialog";

const STATUS_VALUES = [
  "reserved",
  "confirmed",
  "announced",
  "suspended",
] as const satisfies readonly Competition["statusPublic"][];

const filterParsers = {
  q: parseAsString.withDefault(""),
  mine: parseAsBoolean.withDefault(false),
  status: parseAsStringEnum([...STATUS_VALUES]),
  year: parseAsInteger,
};

function boardMatchesQuery(board: HomeBoard, q: string) {
  if (!q) return true;
  const haystack = [
    board.name,
    board.competition?.name,
    board.competition?.city,
  ]
    .filter(Boolean)
    .join(" ")
    .toLocaleLowerCase("es");
  return haystack.includes(q.toLocaleLowerCase("es"));
}

function boardMatchesFilters(
  board: HomeBoard,
  filters: {
    q: string;
    mine: boolean;
    status: Competition["statusPublic"] | null;
    year: number | null;
  },
) {
  if (filters.mine && !board.isMine) return false;
  if (!boardMatchesQuery(board, filters.q.trim())) return false;

  if (filters.status) {
    if (board.competition?.statusPublic !== filters.status) return false;
  }

  if (filters.year != null) {
    const start = board.competition?.startDate;
    if (!start || !start.startsWith(`${filters.year}-`)) return false;
  }

  return true;
}

/** Non-competition boards cannot satisfy status/year filters. */
function sectionAllowedWithoutCompetition(filters: {
  status: Competition["statusPublic"] | null;
  year: number | null;
}) {
  return filters.status == null && filters.year == null;
}

export function BoardsHome({
  boards,
  templates,
  archived,
  unreadByBoard,
  isDelegate,
  today,
}: {
  boards: HomeBoard[];
  templates: HomeBoard[];
  archived: HomeBoard[];
  unreadByBoard: Record<number, number>;
  isDelegate: boolean;
  /** `YYYY-MM-DD` in America/Mexico_City from the server. */
  today: string;
}) {
  const [filters, setFilters] = useQueryStates(filterParsers, {
    history: "replace",
    shallow: true,
  });

  const years = useMemo(() => {
    const set = new Set<number>();
    for (const board of [...boards, ...archived]) {
      const start = board.competition?.startDate;
      if (start && /^\d{4}/.test(start)) {
        set.add(Number(start.slice(0, 4)));
      }
    }
    return [...set].sort((a, b) => b - a);
  }, [boards, archived]);

  const { pendientes, active, blank, past } = useMemo(
    () => partitionHomeBoards(boards, today),
    [boards, today],
  );

  const filtered = useMemo(() => {
    const allowNonCompetition = sectionAllowedWithoutCompetition(filters);
    const match = (board: HomeBoard) => boardMatchesFilters(board, filters);

    return {
      pendientes: allowNonCompetition ? pendientes.filter(match) : [],
      active: active.filter(match),
      blank: allowNonCompetition ? blank.filter(match) : [],
      templates: allowNonCompetition ? templates.filter(match) : [],
      past: past.filter(match),
      archived: archived.filter(match),
    };
  }, [filters, pendientes, active, blank, templates, past, archived]);

  const filtersActive =
    Boolean(filters.q.trim()) ||
    filters.mine ||
    filters.status != null ||
    filters.year != null;

  const anyVisible =
    filtered.pendientes.length > 0 ||
    filtered.active.length > 0 ||
    filtered.blank.length > 0 ||
    filtered.templates.length > 0 ||
    filtered.past.length > 0 ||
    filtered.archived.length > 0;

  const showActiveEmpty = !filtersActive;

  return (
    <div className="mx-auto w-full max-w-5xl flex-1 space-y-10 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Mis tableros
          </h1>
          <p className="mt-1 text-muted-foreground">
            {isDelegate
              ? "Tableros de organización AMS, plantillas y tableros en blanco."
              : "Tableros de organización asignados a tus competencias AMS."}
          </p>
        </div>
        {isDelegate && (
          <div className="flex flex-wrap gap-2">
            <CreateBoardDialog mode="blank" />
            <CreateBoardDialog mode="template" />
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:flex-wrap sm:items-end">
        <div className="min-w-0 flex-1 space-y-1.5 sm:min-w-48">
          <Label htmlFor="boards-filter-q">Buscar</Label>
          <Input
            id="boards-filter-q"
            value={filters.q}
            placeholder="Nombre, ciudad…"
            onChange={(event) =>
              void setFilters({ q: event.target.value || null })
            }
          />
        </div>
        <div className="space-y-1.5 sm:w-44">
          <Label htmlFor="boards-filter-status">Estado</Label>
          <Select
            value={filters.status ?? "all"}
            onValueChange={(value) => {
              void setFilters({
                status: STATUS_VALUES.includes(
                  value as (typeof STATUS_VALUES)[number],
                )
                  ? (value as (typeof STATUS_VALUES)[number])
                  : null,
              });
            }}
          >
            <SelectTrigger id="boards-filter-status" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              {STATUS_VALUES.map((status) => (
                <SelectItem key={status} value={status}>
                  {formatPublicStatus(status)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5 sm:w-28">
          <Label htmlFor="boards-filter-year">Año</Label>
          <Select
            value={filters.year ? String(filters.year) : "all"}
            onValueChange={(value) =>
              void setFilters({ year: value === "all" ? null : Number(value) })
            }
          >
            <SelectTrigger id="boards-filter-year" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              {years.map((year) => (
                <SelectItem key={year} value={String(year)}>
                  {year}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2 pb-2 sm:pb-2.5">
          <Checkbox
            id="boards-filter-mine"
            checked={filters.mine}
            onCheckedChange={(checked) =>
              void setFilters({ mine: checked === true ? true : null })
            }
          />
          <Label htmlFor="boards-filter-mine" className="font-normal">
            Solo míos
          </Label>
        </div>
        {filtersActive ? (
          <Button
            type="button"
            variant="ghost"
            className="sm:ml-auto"
            onClick={() =>
              void setFilters({
                q: null,
                mine: null,
                status: null,
                year: null,
              })
            }
          >
            Limpiar filtros
          </Button>
        ) : null}
      </div>

      {filtersActive && !anyVisible ? (
        <div className="rounded-lg border border-dashed p-10 text-center">
          <p className="text-muted-foreground">
            Sin resultados con estos filtros.
          </p>
        </div>
      ) : null}

      {filtered.pendientes.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-medium tracking-tight">
            Pendientes de delegados
          </h2>
          <BoardList
            boards={filtered.pendientes}
            unreadByBoard={unreadByBoard}
            emptyMessage="No hay tablero de pendientes."
            showBlankBadge={false}
          />
        </section>
      )}

      {(showActiveEmpty || filtered.active.length > 0) && (
        <section className="space-y-4">
          <h2 className="text-lg font-medium tracking-tight">Activos</h2>
          <BoardList
            boards={filtered.active}
            unreadByBoard={unreadByBoard}
            emptyMessage={
              isDelegate
                ? "Aún no hay tableros activos. Crea uno en blanco o asígnalo desde el panel del calendario."
                : "Aún no tienes tableros. Un delegado puede asignarlos desde el panel del calendario o invitarte."
            }
          />
        </section>
      )}

      {filtered.blank.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-medium tracking-tight">
            Sin competencia
          </h2>
          <BoardList
            boards={filtered.blank}
            unreadByBoard={unreadByBoard}
            emptyMessage="No hay tableros en blanco."
            showBlankBadge={false}
          />
        </section>
      )}

      {isDelegate &&
        (filtered.templates.length > 0 || !filtersActive) && (
          <section className="space-y-4">
            <h2 className="text-lg font-medium tracking-tight">Plantillas</h2>
            <BoardList
              boards={filtered.templates}
              unreadByBoard={unreadByBoard}
              emptyMessage="No hay plantillas. Crea una nueva para empezar."
              showBlankBadge={false}
            />
          </section>
        )}

      {filtered.past.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-medium tracking-tight">Pasadas</h2>
          <BoardList
            boards={filtered.past}
            unreadByBoard={unreadByBoard}
            emptyMessage="No hay tableros de competencias pasadas."
          />
        </section>
      )}

      {filtered.archived.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-medium tracking-tight">Archivados</h2>
          <BoardList
            boards={filtered.archived}
            unreadByBoard={unreadByBoard}
            emptyMessage="No hay tableros archivados."
          />
        </section>
      )}
    </div>
  );
}
