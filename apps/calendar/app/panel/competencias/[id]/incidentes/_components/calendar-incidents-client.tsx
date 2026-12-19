"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import {
  COMMON_INCIDENT_NOTES,
  INCIDENT_ATTEMPTS,
  incidentAttemptLabel,
  incidentRoundLabel,
  MAX_INCIDENT_ROUNDS,
  type IncidentAttempt,
} from "@workspace/db/competition-incident-labels";
import type { CompetitionIncidentEntry } from "@workspace/db/competition-incidents";
import { WCA_EVENTS } from "@workspace/db/competition-format-rules";
import type {
  IncidentCompetitorOption,
  IncidentEventOption,
} from "@workspace/server/wca-incident-options";
import { Button } from "@workspace/ui/components/button";
import { CompetitorCombobox } from "@workspace/ui/components/competitor-combobox";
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
  removeIncidentFromCalendar,
  saveIncidentFromCalendar,
  saveIncidentsSheetUrlFromCalendar,
  type CalendarIncidentDelegateOption,
} from "../_actions/incident-actions";

type Draft = {
  incidentId?: number;
  eventId: string;
  roundNumber: number;
  attempt: IncidentAttempt;
  registrantId: number | null;
  competitorName: string;
  wcaId: string;
  notes: string;
  delegateUserId: string;
};

const NO_DELEGATE = "none";

/** Below `md` every row renders as a two-column card labelled by `data-label`. */
const RESPONSIVE_TBODY =
  "block divide-y md:table-row-group [&>tr]:grid [&>tr]:grid-flow-row-dense [&>tr]:grid-cols-2 [&>tr]:py-2 md:[&>tr]:table-row md:[&>tr]:py-0 [&>tr>td]:min-w-0 [&>tr>td]:before:mb-1 [&>tr>td]:before:block [&>tr>td]:before:text-[11px] [&>tr>td]:before:font-semibold [&>tr>td]:before:uppercase [&>tr>td]:before:text-muted-foreground [&>tr>td]:before:content-[attr(data-label)] md:[&>tr>td]:before:content-none";

function eventName(eventId: string) {
  return WCA_EVENTS.find((event) => event.id === eventId)?.name ?? eventId;
}

function emptyDraft(
  events: IncidentEventOption[],
  delegates: CalendarIncidentDelegateOption[],
): Draft {
  return {
    eventId: events[0]?.eventId ?? WCA_EVENTS[0]?.id ?? "333",
    roundNumber: 1,
    attempt: "1",
    registrantId: null,
    competitorName: "",
    wcaId: "",
    notes: "",
    delegateUserId: delegates.length === 1 ? delegates[0]!.userId : "",
  };
}

function draftFromIncident(incident: CompetitionIncidentEntry): Draft {
  return {
    incidentId: incident.id,
    eventId: incident.eventId,
    roundNumber: incident.roundNumber,
    attempt: incident.attempt,
    registrantId: incident.registrantId,
    competitorName: incident.competitorName,
    wcaId: incident.wcaId ?? "",
    notes: incident.notes,
    delegateUserId: incident.delegateUserId ?? "",
  };
}

export function CalendarIncidentsClient({
  competitionId,
  initialIncidents,
  initialSheetUrl,
  competitors,
  events,
  delegates,
  wcifLoaded,
}: {
  competitionId: number;
  initialIncidents: CompetitionIncidentEntry[];
  initialSheetUrl: string | null;
  competitors: IncidentCompetitorOption[];
  events: IncidentEventOption[];
  delegates: CalendarIncidentDelegateOption[];
  wcifLoaded: boolean;
}) {
  const [incidents, setIncidents] =
    React.useState<CompetitionIncidentEntry[]>(initialIncidents);
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [sheetUrl, setSheetUrl] = React.useState(initialSheetUrl ?? "");
  const [savedSheetUrl, setSavedSheetUrl] = React.useState(
    initialSheetUrl ?? "",
  );
  const [pending, startTransition] = React.useTransition();
  const router = useRouter();

  const eventOptions: IncidentEventOption[] = React.useMemo(() => {
    const base =
      events.length > 0
        ? [...events]
        : WCA_EVENTS.map((event) => ({
            eventId: event.id,
            roundCount: MAX_INCIDENT_ROUNDS,
          }));
    if (draft?.eventId && !base.some((e) => e.eventId === draft.eventId)) {
      base.push({ eventId: draft.eventId, roundCount: MAX_INCIDENT_ROUNDS });
    }
    return base;
  }, [events, draft?.eventId]);

  const maxRoundsForDraft = React.useMemo(() => {
    if (!draft) return MAX_INCIDENT_ROUNDS;
    return (
      eventOptions.find((e) => e.eventId === draft.eventId)?.roundCount ??
      MAX_INCIDENT_ROUNDS
    );
  }, [draft, eventOptions]);

  const delegateOptions = React.useMemo(() => {
    if (
      !draft?.delegateUserId ||
      delegates.some((d) => d.userId === draft.delegateUserId)
    ) {
      return delegates;
    }
    const existing = incidents.find((i) => i.id === draft.incidentId);
    return [
      ...delegates,
      {
        userId: draft.delegateUserId,
        name: existing?.delegateName ?? "Delegado anterior",
      },
    ];
  }, [delegates, draft, incidents]);

  function handleCompetitorChange(nextName: string) {
    setDraft((current) => {
      if (!current) return current;
      const match = competitors.find(
        (c) => c.name.toLowerCase() === nextName.trim().toLowerCase(),
      );
      return {
        ...current,
        competitorName: nextName,
        registrantId: match ? match.registrantId : null,
        wcaId: match?.wcaId ?? "",
      };
    });
  }

  function handleCompetitorSelect(competitor: IncidentCompetitorOption) {
    setDraft((current) =>
      current
        ? {
            ...current,
            competitorName: competitor.name,
            registrantId: competitor.registrantId,
            wcaId: competitor.wcaId ?? "",
          }
        : current,
    );
  }

  function saveSheetUrl() {
    const next = sheetUrl.trim();
    if (next === savedSheetUrl) return;
    startTransition(async () => {
      try {
        const result = await saveIncidentsSheetUrlFromCalendar({
          competitionId,
          url: next,
        });
        if (!result.ok) {
          toast.error(result.message);
          return;
        }
        setSavedSheetUrl(result.url ?? "");
        setSheetUrl(result.url ?? "");
        toast.success(result.message);
        router.refresh();
      } catch {
        toast.error("No se pudo guardar el enlace");
      }
    });
  }

  function saveDraft() {
    if (!draft) return;
    if (!draft.competitorName.trim()) {
      toast.error("Escribe el nombre del competidor");
      return;
    }
    startTransition(async () => {
      try {
        const result = await saveIncidentFromCalendar({
          competitionId,
          incidentId: draft.incidentId,
          eventId: draft.eventId,
          roundNumber: draft.roundNumber,
          attempt: draft.attempt,
          registrantId: draft.registrantId,
          competitorName: draft.competitorName,
          wcaId: draft.wcaId || null,
          notes: draft.notes,
          delegateUserId: draft.delegateUserId || null,
        });
        if (!result.ok) {
          toast.error(result.message);
          return;
        }
        setIncidents(result.incidents);
        setDraft(null);
        toast.success(result.message);
        router.refresh();
      } catch {
        toast.error("No se pudo guardar la incidente");
      }
    });
  }

  function removeIncident(incident: CompetitionIncidentEntry) {
    startTransition(async () => {
      try {
        const result = await removeIncidentFromCalendar({
          competitionId,
          incidentId: incident.id,
        });
        if (!result.ok) {
          toast.error(result.message);
          return;
        }
        setIncidents(result.incidents);
        if (draft?.incidentId === incident.id) {
          setDraft(null);
        }
        toast.success(result.message);
        router.refresh();
      } catch {
        toast.error("No se pudo eliminar la incidente");
      }
    });
  }

  const editRow = (rowNumber: number) =>
    draft ? (
      <tr key={draft.incidentId ?? "new"} className="bg-muted/30 align-top">
        <td className="hidden px-2 py-2 text-muted-foreground md:table-cell">
          {rowNumber}
        </td>
        <td data-label="Categoría" className="col-span-2 px-2 py-2 md:col-span-1">
          <Select
            value={draft.eventId}
            onValueChange={(eventId) =>
              setDraft({ ...draft, eventId, roundNumber: 1 })
            }
          >
            <SelectTrigger aria-label="Categoría" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {eventOptions.map((event) => (
                <SelectItem key={event.eventId} value={event.eventId}>
                  {eventName(event.eventId)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </td>
        <td data-label="Ronda" className="px-2 py-2">
          <Select
            value={String(draft.roundNumber)}
            onValueChange={(round) =>
              setDraft({ ...draft, roundNumber: Number(round) })
            }
          >
            <SelectTrigger aria-label="Ronda" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: maxRoundsForDraft }, (_, i) => i + 1).map(
                (round) => (
                  <SelectItem key={round} value={String(round)}>
                    {incidentRoundLabel(round)}
                  </SelectItem>
                ),
              )}
            </SelectContent>
          </Select>
        </td>
        <td data-label="Intento" className="px-2 py-2">
          <Select
            value={draft.attempt}
            onValueChange={(attempt) =>
              setDraft({ ...draft, attempt: attempt as IncidentAttempt })
            }
          >
            <SelectTrigger aria-label="Intento" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {INCIDENT_ATTEMPTS.map((attempt) => (
                <SelectItem key={attempt} value={attempt}>
                  {incidentAttemptLabel(attempt)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </td>
        <td data-label="Competidor" className="col-span-2 px-2 py-2 md:col-span-1">
          {competitors.length > 0 ? (
            <CompetitorCombobox
              competitors={competitors}
              name={draft.competitorName}
              placeholder="Nombre del competidor"
              onNameChange={handleCompetitorChange}
              onSelect={handleCompetitorSelect}
            />
          ) : (
            <Input
              aria-label="Competidor"
              value={draft.competitorName}
              placeholder="Nombre del competidor"
              onChange={(event) => handleCompetitorChange(event.target.value)}
            />
          )}
        </td>
        <td data-label="WCA ID" className="px-2 py-2 font-mono text-xs">
          {draft.wcaId || (
            <span className="text-muted-foreground">
              {draft.registrantId != null ? "Nuevo" : "—"}
            </span>
          )}
        </td>
        <td
          data-label="Notas"
          className="col-span-2 space-y-1.5 px-2 py-2 md:col-span-1"
        >
          <Select
            value=""
            onValueChange={(incident) =>
              setDraft({
                ...draft,
                notes: incident,
              })
            }
          >
            <SelectTrigger
              aria-label="Plantilla de incidente común"
              size="sm"
              className="w-full"
            >
              <SelectValue placeholder="Plantilla de incidente común…" />
            </SelectTrigger>
            <SelectContent className="max-w-md">
              {COMMON_INCIDENT_NOTES.map((incident) => (
                <SelectItem
                  key={incident}
                  value={incident}
                  className="whitespace-normal"
                >
                  {incident}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            aria-label="Notas"
            value={draft.notes}
            placeholder="Detalle de la incidente"
            onChange={(event) =>
              setDraft({ ...draft, notes: event.target.value })
            }
          />
        </td>
        <td data-label="Delegado" className="px-2 py-2">
          <Select
            value={draft.delegateUserId || NO_DELEGATE}
            onValueChange={(userId) =>
              setDraft({
                ...draft,
                delegateUserId: userId === NO_DELEGATE ? "" : userId,
              })
            }
          >
            <SelectTrigger aria-label="Delegado" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_DELEGATE}>—</SelectItem>
              {delegateOptions.map((delegate) => (
                <SelectItem key={delegate.userId} value={delegate.userId}>
                  {delegate.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </td>
        <td className="col-span-2 px-2 py-2 md:col-span-1">
          <div className="flex gap-1">
            <Button
              type="button"
              size="sm"
              disabled={pending}
              onClick={saveDraft}
            >
              {draft.incidentId ? "Guardar" : "Agregar"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={pending}
              onClick={() => setDraft(null)}
            >
              Cancelar
            </Button>
          </div>
        </td>
      </tr>
    ) : null;

  return (
    <div className="space-y-6">
      <div className="bg-card space-y-3 rounded-lg border p-4 shadow-sm">
        <div className="space-y-1">
          <Label htmlFor="calendar-incidents-sheet-url">
            Enlace al Excel de respaldo (opcional)
          </Label>
          <p className="text-muted-foreground text-xs">
            Se comparte con la tarjeta de captura de resultados del tablero.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            id="calendar-incidents-sheet-url"
            type="url"
            value={sheetUrl}
            placeholder="https://docs.google.com/spreadsheets/..."
            className="max-w-xl"
            onChange={(event) => setSheetUrl(event.target.value)}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending || sheetUrl.trim() === savedSheetUrl}
            onClick={saveSheetUrl}
          >
            Guardar enlace
          </Button>
          {savedSheetUrl ? (
            <a
              href={savedSheetUrl}
              target="_blank"
              rel="noreferrer"
              className="text-primary inline-flex items-center gap-1 text-xs hover:underline"
            >
              Abrir Excel
              <ExternalLink className="size-3" />
            </a>
          ) : null}
        </div>
      </div>

      <div className="bg-card space-y-4 rounded-lg border p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Incidentes registradas</h2>
            <p className="text-muted-foreground text-xs">
              {wcifLoaded
                ? "Los competidores y categorías salen del WCIF público de la competencia."
                : "No se pudo leer el WCIF (¿falta la URL WCA?); escribe el nombre y el WCA ID a mano."}
            </p>
          </div>
          {!draft ? (
            <Button
              type="button"
              size="sm"
              disabled={pending}
              onClick={() => setDraft(emptyDraft(eventOptions, delegates))}
            >
              <Plus className="size-4" />
              Nueva incidente
            </Button>
          ) : null}
        </div>


        {incidents.length === 0 && !draft ? (
          <p className="text-muted-foreground text-sm">
            Aún no hay incidentes registradas.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-md border">
            <table className="block w-full text-sm md:table md:min-w-[56rem]">
              <thead className="hidden bg-muted/50 text-left md:table-header-group text-xs font-semibold uppercase text-muted-foreground">
                <tr>
                  <th className="w-10 px-2 py-2">#</th>
                  <th className="w-40 px-2 py-2">Categoría</th>
                  <th className="w-20 px-2 py-2">Ronda</th>
                  <th className="w-20 px-2 py-2">Intento</th>
                  <th className="px-2 py-2">Competidor</th>
                  <th className="w-32 px-2 py-2">WCA ID</th>
                  <th className="px-2 py-2">Notas</th>
                  <th className="w-40 px-2 py-2">Delegado</th>
                  <th className="w-24 px-2 py-2" />
                </tr>
              </thead>
              <tbody className={RESPONSIVE_TBODY}>
                {incidents.map((incident, index) =>
                  draft?.incidentId === incident.id ? (
                    editRow(index + 1)
                  ) : (
                    <tr key={incident.id} className="align-top">
                      <td className="hidden px-2 py-2 text-muted-foreground md:table-cell">
                        {index + 1}
                      </td>
                      <td
                        data-label="Categoría"
                        className="col-span-2 px-2 py-2 md:col-span-1"
                      >
                        {eventName(incident.eventId)}
                      </td>
                      <td data-label="Ronda" className="px-2 py-2">
                        {incidentRoundLabel(incident.roundNumber)}
                      </td>
                      <td data-label="Intento" className="px-2 py-2">
                        {incidentAttemptLabel(incident.attempt)}
                      </td>
                      <td
                        data-label="Competidor"
                        className="col-span-2 px-2 py-2 font-medium wrap-break-word md:col-span-1"
                      >
                        {incident.competitorName}
                      </td>
                      <td data-label="WCA ID" className="px-2 py-2 font-mono text-xs">
                        {incident.wcaId ?? (
                          <span className="text-muted-foreground">Nuevo</span>
                        )}
                      </td>
                      <td
                        data-label="Notas"
                        className="col-span-2 whitespace-pre-wrap px-2 py-2 wrap-break-word md:col-span-1"
                      >
                        {incident.notes}
                      </td>
                      <td data-label="Delegado" className="px-2 py-2">
                        {incident.delegateName ?? (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="col-span-2 px-2 py-2 md:col-span-1">
                        <div className="flex gap-1">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-8"
                            aria-label={`Editar incidente ${index + 1}`}
                            disabled={pending}
                            onClick={() =>
                              setDraft(draftFromIncident(incident))
                            }
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-8"
                            aria-label={`Eliminar incidente ${index + 1}`}
                            disabled={pending}
                            onClick={() => removeIncident(incident)}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ),
                )}
                {draft && draft.incidentId == null
                  ? editRow(incidents.length + 1)
                  : null}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
