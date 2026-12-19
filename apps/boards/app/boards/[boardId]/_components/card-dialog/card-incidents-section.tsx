"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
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
  loadIncidentsCard,
  removeIncidentFromCard,
  saveIncidentFromCard,
  saveIncidentsSheetUrl,
  type IncidentsCardData,
  type IncidentsMutationResult,
} from "../../_actions/incident-actions";
import type { BoardDetail } from "../../_lib/types";
import { CardFallbackLinks } from "./card-fallback-links";
import { WcaEventIcon } from "./wca-event-label";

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

type CompetitorOption = IncidentsCardData["competitors"][number];

function eventName(eventId: string) {
  return WCA_EVENTS.find((event) => event.id === eventId)?.name ?? eventId;
}

function emptyDraft(data: IncidentsCardData): Draft {
  return {
    eventId: data.events[0]?.eventId ?? "",
    roundNumber: 1,
    attempt: "1",
    registrantId: null,
    competitorName: "",
    wcaId: "",
    notes: "",
    delegateUserId: data.delegates.length === 1 ? data.delegates[0]!.userId : "",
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

function SheetUrlField({
  boardId,
  cardId,
  initialUrl,
  readOnly,
  onSaved,
}: {
  boardId: number;
  cardId: number;
  initialUrl: string | null;
  readOnly?: boolean;
  onSaved: (url: string | null) => void;
}) {
  const [value, setValue] = React.useState(initialUrl ?? "");
  const [saved, setSaved] = React.useState(initialUrl ?? "");
  const [pending, startTransition] = React.useTransition();
  const router = useRouter();

  const save = () => {
    const next = value.trim();
    if (next === saved) return;
    startTransition(async () => {
      try {
        const result = await saveIncidentsSheetUrl({ boardId, cardId, url: next });
        if (!result.ok) {
          toast.error(result.message);
          return;
        }
        setSaved(result.url ?? "");
        setValue(result.url ?? "");
        onSaved(result.url);
        toast.success(result.message);
        router.refresh();
      } catch {
        toast.error("No se pudo guardar el enlace");
      }
    });
  };

  return (
    <div className="space-y-2">
      {!readOnly ? (
        <div className="space-y-1.5">
          <Label htmlFor={`incidents-sheet-${cardId}`}>
            Excel de incidentes (respaldo)
          </Label>
          <Input
            id={`incidents-sheet-${cardId}`}
            type="url"
            inputMode="url"
            placeholder="https://docs.google.com/spreadsheets/…"
            value={value}
            maxLength={2000}
            disabled={pending}
            onChange={(event) => setValue(event.target.value)}
            onBlur={save}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                save();
              }
            }}
          />
        </div>
      ) : null}
      {saved ? (
        <CardFallbackLinks
          note="Si la tabla falla, registra las incidentes en el Excel:"
          links={[{ name: "Excel de incidentes", url: saved }]}
        />
      ) : readOnly ? (
        <p className="text-muted-foreground text-xs">
          Aún no hay Excel de incidentes enlazado.
        </p>
      ) : null}
    </div>
  );
}

export function CardIncidentsSection({
  board,
  cardId,
  readOnly,
}: {
  board: BoardDetail;
  cardId: number;
  readOnly?: boolean;
}) {
  const [data, setData] = React.useState<IncidentsCardData | null>();
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [pending, startTransition] = React.useTransition();

  React.useEffect(() => {
    if (!board.competition) return;
    let cancelled = false;
    loadIncidentsCard({ boardId: board.id, cardId })
      .then((result) => {
        if (cancelled) return;
        if (result.ok) setData(result.data);
        else {
          setData(null);
          toast.error(result.message);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setData(null);
          toast.error("No se pudieron cargar las incidentes");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [board.competition, board.id, cardId]);

  const heading = <h3 className="text-sm font-semibold">Incidentes</h3>;

  if (!board.competition) {
    return (
      <section className="space-y-2 rounded-lg border border-dashed p-4">
        {heading}
        <p className="text-muted-foreground text-sm">
          Este tablero no está ligado a una competencia; no se pueden registrar
          incidentes.
        </p>
      </section>
    );
  }

  if (data === undefined) {
    return (
      <section className="space-y-2 rounded-lg border p-4">
        {heading}
        <p className="text-muted-foreground text-sm">Cargando…</p>
      </section>
    );
  }

  if (data === null) {
    return (
      <section className="space-y-2 rounded-lg border border-dashed p-4">
        {heading}
        <p className="text-muted-foreground text-sm">
          No se pudieron cargar las incidentes.
        </p>
        {board.competition.incidentsSheetUrl ? (
          <CardFallbackLinks
            links={[
              {
                name: "Excel de incidentes",
                url: board.competition.incidentsSheetUrl,
              },
            ]}
          />
        ) : null}
      </section>
    );
  }

  const sheetField = (
    <SheetUrlField
      boardId={board.id}
      cardId={cardId}
      initialUrl={data.sheetUrl}
      readOnly={readOnly}
      onSaved={(url) => setData({ ...data, sheetUrl: url })}
    />
  );

  if (!data.toolsEnabled) {
    return (
      <section className="space-y-3 rounded-lg border p-4">
        {heading}
        <p className="text-muted-foreground text-xs leading-5">
          Enlaza aquí el Excel donde se registran las incidentes de las
          papeletas.
        </p>
        {sheetField}
      </section>
    );
  }

  const { incidents, competitors, events, delegates } = data;
  const competitorsByName = new Map(
    competitors.map((competitor) => [competitor.name, competitor]),
  );
  const draftEvent = draft
    ? events.find((event) => event.eventId === draft.eventId)
    : undefined;
  const roundCount = draftEvent?.roundCount ?? MAX_INCIDENT_ROUNDS;
  const eventOptions =
    events.length > 0
      ? events.map((event) => event.eventId)
      : WCA_EVENTS.map((event) => event.id);
  if (draft?.eventId && !eventOptions.includes(draft.eventId)) {
    eventOptions.push(draft.eventId);
  }
  const delegateOptions = [...delegates];
  if (
    draft?.delegateUserId &&
    !delegateOptions.some((delegate) => delegate.userId === draft.delegateUserId)
  ) {
    const existing = incidents.find(
      (incident) => incident.delegateUserId === draft.delegateUserId,
    );
    delegateOptions.push({
      userId: draft.delegateUserId,
      name: existing?.delegateName ?? "Delegado",
    });
  }

  const runMutation = (
    action: () => Promise<IncidentsMutationResult>,
    onSuccess?: () => void,
  ) => {
    startTransition(async () => {
      try {
        const result = await action();
        if (result.ok) {
          setData({ ...data, incidents: result.incidents });
          onSuccess?.();
          toast.success(result.message);
        } else {
          toast.error(result.message);
        }
      } catch {
        toast.error("No se pudieron actualizar las incidentes");
      }
    });
  };

  const save = () => {
    if (!draft) return;
    if (!draft.eventId) {
      toast.error("Elige la categoría");
      return;
    }
    if (!draft.competitorName.trim()) {
      toast.error("Elige al competidor");
      return;
    }
    runMutation(
      () =>
        saveIncidentFromCard({
          boardId: board.id,
          cardId,
          incidentId: draft.incidentId,
          eventId: draft.eventId,
          roundNumber: draft.roundNumber,
          attempt: draft.attempt,
          registrantId: draft.registrantId,
          competitorName: draft.competitorName,
          wcaId: draft.wcaId || null,
          notes: draft.notes,
          delegateUserId: draft.delegateUserId || null,
        }),
      () => setDraft(null),
    );
  };

  const remove = (incident: CompetitionIncidentEntry) => {
    if (!window.confirm("¿Eliminar esta incidente?")) return;
    runMutation(
      () =>
        removeIncidentFromCard({
          boardId: board.id,
          cardId,
          incidentId: incident.id,
        }),
      () => {
        if (draft?.incidentId === incident.id) setDraft(null);
      },
    );
  };

  const setCompetitorName = (name: string) => {
    setDraft((current) => {
      if (!current) return current;
      const match = competitorsByName.get(name.trim());
      return {
        ...current,
        competitorName: name,
        registrantId: match?.registrantId ?? null,
        wcaId: match?.wcaId ?? "",
      };
    });
  };

  const selectCompetitor = (competitor: CompetitorOption) => {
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
  };

  const editRow = (rowNumber: number) =>
    draft ? (
      <tr key="draft" className="bg-muted/30 align-top">
        <td className="hidden px-2 py-2 text-muted-foreground md:table-cell">
          {rowNumber}
        </td>
        <td data-label="Categoría" className="col-span-2 px-2 py-2 md:col-span-1">
          <Select
            value={draft.eventId}
            disabled={pending}
            onValueChange={(eventId) =>
              setDraft({ ...draft, eventId, roundNumber: 1 })
            }
          >
            <SelectTrigger aria-label="Categoría" className="w-full">
              <SelectValue placeholder="Elige…" />
            </SelectTrigger>
            <SelectContent>
              {eventOptions.map((eventId) => (
                <SelectItem key={eventId} value={eventId}>
                  <WcaEventIcon eventId={eventId} />
                  {eventName(eventId)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </td>
        <td data-label="Ronda" className="px-2 py-2">
          <Select
            value={String(draft.roundNumber)}
            disabled={pending}
            onValueChange={(round) =>
              setDraft({ ...draft, roundNumber: Number(round) })
            }
          >
            <SelectTrigger aria-label="Ronda" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from(
                { length: Math.max(roundCount, draft.roundNumber) },
                (_, index) => index + 1,
              ).map((round) => (
                <SelectItem key={round} value={String(round)}>
                  {incidentRoundLabel(round)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </td>
        <td data-label="Intento" className="px-2 py-2">
          <Select
            value={draft.attempt}
            disabled={pending}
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
              disabled={pending}
              onNameChange={setCompetitorName}
              onSelect={selectCompetitor}
              autoFocus
            />
          ) : (
            <Input
              aria-label="Competidor"
              className="h-9"
              placeholder="Nombre"
              value={draft.competitorName}
              maxLength={200}
              disabled={pending}
              autoFocus
              onChange={(event) => setCompetitorName(event.target.value)}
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
            disabled={pending}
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
            className="h-9"
            value={draft.notes}
            maxLength={2000}
            placeholder="Qué pasó y cómo se resolvió"
            disabled={pending}
            onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                save();
              }
            }}
          />
        </td>
        <td data-label="Delegado" className="px-2 py-2">
          <Select
            value={draft.delegateUserId || NO_DELEGATE}
            disabled={pending}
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
            <Button type="button" size="sm" disabled={pending} onClick={save}>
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
    <section className="space-y-4 rounded-lg border p-4">
      <div>
        {heading}
        <p className="text-muted-foreground mt-1 text-xs leading-5">
          Registra las incidentes de las papeletas durante la captura. Los
          competidores salen del WCIF de la competencia.
        </p>
        {!data.wcifLoaded ? (
          <p className="text-muted-foreground mt-1 text-xs leading-5">
            No se pudo leer el WCIF (¿falta la URL WCA?); escribe el nombre y el
            WCA ID a mano.
          </p>
        ) : null}
      </div>

      {sheetField}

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
                {readOnly ? null : <th className="w-20 px-2 py-2" />}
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
                      <span className="inline-flex items-center gap-1.5">
                        <WcaEventIcon eventId={incident.eventId} />
                        {eventName(incident.eventId)}
                      </span>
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
                    {readOnly ? null : (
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
                            <Pencil />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-8"
                            aria-label={`Eliminar incidente ${index + 1}`}
                            disabled={pending}
                            onClick={() => remove(incident)}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      </td>
                    )}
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

      {readOnly || draft ? null : (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => setDraft(emptyDraft(data))}
        >
          Agregar incidente
        </Button>
      )}
    </section>
  );
}
