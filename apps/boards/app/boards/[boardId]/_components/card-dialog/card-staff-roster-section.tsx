"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Bell, Copy, ExternalLink, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";

import {
  recommendedScramblers,
  recommendedStaffMinimum,
} from "@workspace/db/competition-format-rules";
import type { CompetitionStaffEntry } from "@workspace/db/competition-staff";
import {
  CATEGORIES_CARD_TITLE,
  COMPETITION_DETAILS_CARD_TITLE,
} from "@workspace/db/data/ams-board-template";
import {
  STAFF_ACTIVITIES,
  STAFF_ACTIVITY_LABELS,
  STAFF_COURSE_STATUS_LABELS,
  type StaffActivity,
  type StaffCourseStatus,
} from "@workspace/db/staff-labels";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";

import {
  loadStaffRosterCard,
  lookupStaffWcaPerson,
  notifyIncompleteStaffFromCard,
  removeStaffMemberFromCard,
  saveStaffMemberFromCard,
  type StaffRosterData,
  type StaffRosterMutationResult,
} from "../../_actions/staff-roster-actions";
import type { StaffCardMode } from "../../_lib/staff-cards";
import type { BoardDetail } from "../../_lib/types";

const STAFF_WCA_ID_RE = /^\d{4}[A-Z]{4}\d{2}$/;

type Draft = {
  memberId?: number;
  entry: "wca" | "manual";
  name: string;
  wcaId: string;
  email: string;
  activities: StaffActivity[];
};

const EMPTY_DRAFT: Draft = {
  entry: "wca",
  name: "",
  wcaId: "",
  email: "",
  activities: [],
};

function draftFromMember(member: CompetitionStaffEntry): Draft {
  return {
    memberId: member.id,
    entry: member.wcaId ? "wca" : "manual",
    name: member.name,
    wcaId: member.wcaId ?? "",
    email: member.email ?? "",
    activities: member.activities,
  };
}

const dateFormat = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeZone: "America/Mexico_City",
});

function courseHint(member: CompetitionStaffEntry) {
  switch (member.course?.status) {
    case "outdated":
      return member.course.enrolledInCurrent
        ? "Completó una versión anterior y ya está cursando la versión vigente."
        : "Completó una versión anterior; necesita tomar la versión vigente.";
    case "in_progress":
      return "Aún no termina el curso.";
    case "not_enrolled":
      return "Comparte con esta persona el enlace del curso.";
    case "no_account":
      return member.wcaId || member.email
        ? "Pídele que inicie sesión en cursos con su cuenta WCA."
        : "Agrega su WCA ID, o su nombre y correo, para ver su avance.";
    default:
      return null;
  }
}

function CourseStatus({ member }: { member: CompetitionStaffEntry }) {
  const progress = member.course;
  if (!progress) return null;
  if (progress.status === "completed") {
    return (
      <div className="space-y-0.5 text-right">
        <Badge variant="brand">{STAFF_COURSE_STATUS_LABELS.completed}</Badge>
        <p className="text-muted-foreground text-xs">
          {dateFormat.format(new Date(progress.completedAt))}
          {progress.source === "wordpress" ? " · en WordPress" : null}
        </p>
        {progress.folio ? (
          <p className="text-muted-foreground font-mono text-[11px]">
            {progress.folio}
          </p>
        ) : null}
      </div>
    );
  }
  if (progress.status === "outdated") {
    return (
      <div className="space-y-0.5 text-right">
        <Badge variant="secondary">
          {STAFF_COURSE_STATUS_LABELS.outdated}
          {progress.previousVersionLabel
            ? ` (${progress.previousVersionLabel})`
            : ""}
        </Badge>
        <p className="text-muted-foreground text-xs">
          {dateFormat.format(new Date(progress.completedAt))}
          {progress.source === "wordpress" ? " · en WordPress" : null}
        </p>
      </div>
    );
  }
  return (
    <Badge variant="outline">
      {STAFF_COURSE_STATUS_LABELS[progress.status]}
    </Badge>
  );
}

type TrainingFilter = "all" | "pending" | StaffCourseStatus;

const TRAINING_STATUS_FILTERS: { value: StaffCourseStatus; label: string }[] = [
  { value: "completed", label: "Completó" },
  { value: "outdated", label: "Versión anterior" },
  { value: "in_progress", label: "En progreso" },
  { value: "not_enrolled", label: "No iniciado" },
  { value: "no_account", label: "Sin cuenta AMS" },
];

export function CardStaffRosterSection({
  board,
  cardId,
  mode,
  readOnly,
}: {
  board: BoardDetail;
  cardId: number;
  mode: StaffCardMode;
  readOnly?: boolean;
}) {
  const [data, setData] = React.useState<StaffRosterData | null>();
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [lookup, setLookup] = React.useState<
    | { status: "idle" }
    | { status: "loading" }
    | { status: "ok"; name: string }
    | { status: "error"; message: string }
  >({ status: "idle" });
  const [filter, setFilter] = React.useState<TrainingFilter>("all");
  const [confirmNotify, setConfirmNotify] = React.useState(false);
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();

  React.useEffect(() => {
    if (!board.competition) return;
    let cancelled = false;
    loadStaffRosterCard({ boardId: board.id, cardId })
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
          toast.error("No se pudo cargar la lista de staff");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [board.competition, board.id, cardId]);

  const draftEntry = draft?.entry;
  const draftWcaId = draft?.wcaId ?? "";

  React.useEffect(() => {
    if (draftEntry !== "wca") {
      setLookup({ status: "idle" });
      return;
    }
    const wcaId = draftWcaId.trim().toUpperCase();
    if (!STAFF_WCA_ID_RE.test(wcaId)) {
      setLookup({ status: "idle" });
      return;
    }
    let cancelled = false;
    setLookup({ status: "loading" });
    lookupStaffWcaPerson({ boardId: board.id, cardId, wcaId })
      .then((result) => {
        if (cancelled) return;
        if (result.ok) {
          setLookup({ status: "ok", name: result.name });
          setDraft((current) =>
            current && current.entry === "wca"
              ? { ...current, name: result.name, wcaId: result.wcaId }
              : current,
          );
        } else {
          setLookup({ status: "error", message: result.message });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLookup({
            status: "error",
            message: "No se pudo consultar la WCA",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [board.id, cardId, draftEntry, draftWcaId]);

  const heading = <h3 className="text-sm font-semibold">Staff</h3>;

  if (!board.competition) {
    return (
      <section className="space-y-2 rounded-lg border border-dashed p-4">
        {heading}
        <p className="text-muted-foreground text-sm">
          Este tablero no está ligado a una competencia; no se puede llevar la
          lista de staff.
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
          No se pudo cargar la lista de staff.
        </p>
      </section>
    );
  }

  const { course, members } = data;
  const completed = members.filter(
    (member) => member.course?.status === "completed",
  ).length;
  const incompleteCount = course ? members.length - completed : 0;
  const visibleMembers =
    mode === "training" && course
      ? members.filter((member) => {
          if (filter === "all") return true;
          if (filter === "pending") return member.course?.status !== "completed";
          return member.course?.status === filter;
        })
      : members;
  const filterOptions: { value: TrainingFilter; label: string; count: number }[] =
    mode === "training" && course
      ? [
          { value: "all", label: "Todos", count: members.length },
          { value: "pending", label: "Pendientes", count: incompleteCount },
          ...TRAINING_STATUS_FILTERS.map((opt) => ({
            value: opt.value,
            label: opt.label,
            count: members.filter((m) => m.course?.status === opt.value).length,
          })).filter((opt) => opt.count > 0 || filter === opt.value),
        ]
      : [];

  const notifyIncomplete = () => {
    setConfirmNotify(false);
    startTransition(async () => {
      try {
        const result = await notifyIncompleteStaffFromCard({
          boardId: board.id,
          cardId,
        });
        if (result.ok) {
          toast.success(result.message);
          router.refresh();
        } else {
          toast.error(result.message);
        }
      } catch {
        toast.error("No se pudieron enviar los recordatorios");
      }
    });
  };
  const activityCounts = STAFF_ACTIVITIES.map((activity) => ({
    activity,
    count: members.filter((member) => member.activities.includes(activity))
      .length,
  }));
  const scramblerCount =
    activityCounts.find((row) => row.activity === "scrambler")?.count ?? 0;
  const competition = board.competition;
  const eventIds = (competition?.eventsPlan ?? []).map(
    (event) => event.eventId,
  );
  const staffMinimum =
    competition?.stationCount == null
      ? null
      : recommendedStaffMinimum({
          stationCount: competition.stationCount,
          zoneCount: competition.zoneCount,
        });
  const scramblerRec = competition
    ? recommendedScramblers({
        capacity: competition.capacity,
        eventIds,
      })
    : null;

  const runMutation = (
    action: () => Promise<StaffRosterMutationResult>,
    onSuccess?: () => void,
  ) => {
    startTransition(async () => {
      try {
        const result = await action();
        if (result.ok) {
          setData(result.data);
          onSuccess?.();
          toast.success(result.message);
          router.refresh();
        } else {
          toast.error(result.message);
        }
      } catch {
        toast.error("No se pudo actualizar la lista de staff");
      }
    });
  };

  const save = () => {
    if (!draft) return;
    if (draft.entry === "wca") {
      const wcaId = draft.wcaId.trim().toUpperCase();
      if (!STAFF_WCA_ID_RE.test(wcaId)) {
        toast.error("Escribe un WCA ID válido (ej. 2016TORO03)");
        return;
      }
      if (lookup.status === "loading") {
        toast.error("Espera a que se cargue el nombre");
        return;
      }
      if (lookup.status !== "ok") {
        toast.error(
          lookup.status === "error"
            ? lookup.message
            : "Escribe un WCA ID válido (ej. 2016TORO03)",
        );
        return;
      }
    } else {
      if (!draft.name.trim()) {
        toast.error("Escribe el nombre");
        return;
      }
      if (!draft.email.trim()) {
        toast.error("Escribe el correo");
        return;
      }
    }
    runMutation(
      () =>
        saveStaffMemberFromCard({
          boardId: board.id,
          cardId,
          memberId: draft.memberId,
          name:
            draft.entry === "manual"
              ? draft.name
              : lookup.status === "ok"
                ? lookup.name
                : draft.name,
          wcaId: draft.entry === "wca" ? draft.wcaId : "",
          email: draft.email,
          activities: draft.activities,
        }),
      () => setDraft(null),
    );
  };

  const remove = (member: CompetitionStaffEntry) => {
    runMutation(
      () =>
        removeStaffMemberFromCard({
          boardId: board.id,
          cardId,
          memberId: member.id,
        }),
      () => {
        if (draft?.memberId === member.id) setDraft(null);
      },
    );
  };

  const copyCourseLink = async () => {
    if (!course) return;
    try {
      await navigator.clipboard.writeText(course.url);
      toast.success("Enlace del curso copiado");
    } catch {
      toast.error("No se pudo copiar el enlace");
    }
  };

  const form = draft ? (
    <div className="space-y-3 rounded-md border p-3">
      {draft.entry === "wca" ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor={`staff-wca-${cardId}`}>WCA ID</Label>
            <Input
              id={`staff-wca-${cardId}`}
              value={draft.wcaId}
              maxLength={10}
              placeholder="2016TORO03"
              disabled={pending}
              autoFocus
              autoCapitalize="characters"
              onChange={(e) =>
                setDraft({
                  ...draft,
                  wcaId: e.target.value.toUpperCase(),
                  name: "",
                })
              }
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`staff-name-${cardId}`}>Nombre</Label>
            <Input
              id={`staff-name-${cardId}`}
              value={
                lookup.status === "ok"
                  ? lookup.name
                  : lookup.status === "loading"
                    ? "Buscando…"
                    : ""
              }
              readOnly
              disabled={pending}
            />
            {lookup.status === "error" ? (
              <p className="text-destructive text-xs">{lookup.message}</p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`staff-email-${cardId}`}>Correo (opcional)</Label>
            <Input
              id={`staff-email-${cardId}`}
              type="email"
              value={draft.email}
              maxLength={254}
              disabled={pending}
              onChange={(e) => setDraft({ ...draft, email: e.target.value })}
            />
          </div>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor={`staff-name-${cardId}`}>Nombre</Label>
            <Input
              id={`staff-name-${cardId}`}
              value={draft.name}
              maxLength={120}
              disabled={pending}
              autoFocus
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`staff-email-${cardId}`}>Correo</Label>
            <Input
              id={`staff-email-${cardId}`}
              type="email"
              value={draft.email}
              maxLength={254}
              disabled={pending}
              onChange={(e) => setDraft({ ...draft, email: e.target.value })}
            />
          </div>
        </div>
      )}
      <button
        type="button"
        className="text-muted-foreground hover:text-foreground text-xs underline-offset-2 hover:underline"
        disabled={pending}
        onClick={() =>
          setDraft({
            ...draft,
            entry: draft.entry === "wca" ? "manual" : "wca",
            wcaId: draft.entry === "wca" ? "" : draft.wcaId,
            name: draft.entry === "wca" ? "" : draft.name,
          })
        }
      >
        {draft.entry === "wca" ? "No tiene WCA ID" : "Tiene WCA ID"}
      </button>
      <fieldset className="space-y-2">
        <legend className="text-muted-foreground text-xs font-semibold uppercase">
          Actividades
        </legend>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {STAFF_ACTIVITIES.map((activity) => {
            const id = `staff-activity-${cardId}-${activity}`;
            return (
              <div key={activity} className="flex items-center gap-2">
                <Checkbox
                  id={id}
                  checked={draft.activities.includes(activity)}
                  disabled={pending}
                  onCheckedChange={(checked) =>
                    setDraft({
                      ...draft,
                      activities:
                        checked === true
                          ? [...draft.activities, activity]
                          : draft.activities.filter((a) => a !== activity),
                    })
                  }
                />
                <Label htmlFor={id} className="font-normal">
                  {STAFF_ACTIVITY_LABELS[activity]}
                </Label>
              </div>
            );
          })}
        </div>
      </fieldset>
      <p className="text-muted-foreground text-xs">
        {draft.entry === "wca"
          ? "Con el WCA ID obtenemos el nombre y vemos si ya completó el curso de staff. El correo es opcional para recordatorios."
          : "Sin WCA ID hace falta el nombre y el correo para identificar a la persona y ver su avance en el curso."}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={pending} onClick={save}>
          {draft.memberId ? "Guardar cambios" : "Agregar"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => setDraft(null)}
        >
          Cancelar
        </Button>
      </div>
    </div>
  ) : null;

  return (
    <section className="space-y-4 rounded-lg border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          {heading}
          <p className="text-muted-foreground mt-1 text-xs leading-5">
            {mode === "planning"
              ? "Registra a las personas de staff y sus actividades. Compárteles el curso de staff: su avance aparece en la tarjeta de capacitación."
              : "La misma lista de la planeación de staff, con el avance de cada persona en el curso de staff de la AMS."}
          </p>
        </div>
        {mode === "training" && course && members.length > 0 ? (
          <Badge variant={completed === members.length ? "brand" : "outline"}>
            {completed} de {members.length} completaron el curso
          </Badge>
        ) : null}
      </div>

      {course ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-auto min-h-8 max-w-full shrink whitespace-normal py-1.5 text-left"
            asChild
          >
            <a href={course.url} target="_blank" rel="noreferrer">
              <ExternalLink className="shrink-0" />
              {mode === "planning" ? "Tomar el curso de Staff" : course.title}
            </a>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={copyCourseLink}
          >
            <Copy />
            Copiar enlace
          </Button>
          {mode === "training" && !readOnly && incompleteCount > 0 ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={pending}
              onClick={() => setConfirmNotify((prev) => !prev)}
            >
              <Bell />
              Recordar a pendientes ({incompleteCount})
            </Button>
          ) : null}
        </div>
      ) : null}

      {confirmNotify && mode === "training" && !readOnly && incompleteCount > 0 ? (
        <div className="bg-muted/40 space-y-2 rounded-md border p-3 text-xs">
          <p className="text-foreground font-medium">
            Enviar recordatorio del curso de staff
          </p>
          <p className="text-muted-foreground leading-5">
            Se enviará una notificación en la plataforma (a quienes tienen
            cuenta AMS) y un correo electrónico (a quienes tienen correo
            registrado) a las {incompleteCount} persona(s) de staff que aún no
            completan el curso.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              disabled={pending}
              onClick={notifyIncomplete}
            >
              Enviar recordatorio
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => setConfirmNotify(false)}
            >
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}

      {filterOptions.length > 0 && members.length > 0 ? (
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filtrar staff por avance en el curso"
        >
          {filterOptions.map((opt) => (
            <Button
              key={opt.value}
              type="button"
              size="sm"
              variant={filter === opt.value ? "default" : "outline"}
              className="h-7 px-2.5 text-xs"
              onClick={() => setFilter(opt.value)}
            >
              {opt.label} ({opt.count})
            </Button>
          ))}
        </div>
      ) : null}

      {mode === "planning" ? (
        <div className="space-y-1">
          <p className="text-sm">
            {activityCounts
              .map(
                ({ activity, count }) =>
                  `${STAFF_ACTIVITY_LABELS[activity]}: ${count}`,
              )
              .join(" · ")}
          </p>
          {staffMinimum == null ? (
            <p className="text-muted-foreground text-xs">
              Mínimo recomendado: estaciones + 4 (+4 por cada zona extra).
              Define estaciones en{" "}
              <span className="font-medium">
                {COMPETITION_DETAILS_CARD_TITLE}
              </span>{" "}
              o{" "}
              <span className="font-medium">
                {CATEGORIES_CARD_TITLE}
              </span>
              .
            </p>
          ) : (
            <p className="text-muted-foreground text-xs">
              Mínimo recomendado:{" "}
              <span className="text-foreground font-medium">{staffMinimum}</span>{" "}
              ({competition?.stationCount} estaciones
              {competition && competition.zoneCount > 1
                ? `, ${competition.zoneCount} zonas`
                : ""}
              ). Lista actual: {members.length}.
            </p>
          )}
          {scramblerRec ? (
            <p className="text-muted-foreground text-xs">
              Mezcladores: mínimo{" "}
              <span className="text-foreground font-medium">
                {scramblerRec.count}
              </span>
              ; en la lista hay {scramblerCount}.
              {scramblerRec.demoEventIds.length > 0
                ? " Hay categorías que requieren demostrar eficiencia de mezclado."
                : null}
              {scramblerCount < scramblerRec.count &&
              scramblerRec.demoEventIds.length > 0 ? (
                <span className="text-foreground">
                  {" "}
                  Faltan mezcladores para las categorías exigentes.
                </span>
              ) : null}
            </p>
          ) : (
            <p className="text-muted-foreground text-xs">
              Mezcladores: mínimo 2 con menos de 80 competidores, recomendable 4
              con más de 80.
            </p>
          )}
        </div>
      ) : null}

      {members.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          {mode === "planning"
            ? "Aún no hay staff en la lista."
            : "Aún no hay staff en la lista. Agrégalo aquí o en la tarjeta de planeación de staff."}
        </p>
      ) : visibleMembers.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          No hay personas de staff con este filtro.
        </p>
      ) : (
        <ul className="divide-y rounded-md border">
          {visibleMembers.map((member) => {
            const hint = mode === "training" ? courseHint(member) : null;
            return (
              <li
                key={member.id}
                className="flex flex-wrap items-start justify-between gap-3 px-3 py-2"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm font-medium wrap-break-word">
                    {member.name}
                  </p>
                  {member.wcaId || member.email ? (
                    <p className="text-muted-foreground text-xs wrap-anywhere">
                      {[member.wcaId, member.email].filter(Boolean).join(" · ")}
                    </p>
                  ) : null}
                  {member.activities.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {member.activities.map((activity) => (
                        <Badge key={activity} variant="secondary">
                          {STAFF_ACTIVITY_LABELS[activity]}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                  {hint ? (
                    <p className="text-muted-foreground text-xs">{hint}</p>
                  ) : null}
                </div>
                <div className="flex items-start gap-1">
                  {mode === "training" ? (
                    <CourseStatus member={member} />
                  ) : null}
                  {!readOnly ? (
                    <>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="size-8"
                        aria-label={`Editar a ${member.name}`}
                        disabled={pending}
                        onClick={() => setDraft(draftFromMember(member))}
                      >
                        <Pencil />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="size-8"
                        aria-label={`Quitar a ${member.name}`}
                        disabled={pending}
                        onClick={() => remove(member)}
                      >
                        <Trash2 />
                      </Button>
                    </>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {readOnly
        ? null
        : (form ?? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => setDraft(EMPTY_DRAFT)}
            >
              Agregar persona
            </Button>
          ))}
    </section>
  );
}
