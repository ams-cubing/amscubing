"use client";

import * as React from "react";
import { toast } from "sonner";

import { ORGANIZER_DUTIES_CARD_TITLE } from "@workspace/db/data/ams-board-template";
import { MAX_ORGANIZER_ROLE_DESCRIPTION_LENGTH } from "@workspace/db/organizer-roles";
import { Button } from "@workspace/ui/components/button";
import { Label } from "@workspace/ui/components/label";
import { Textarea } from "@workspace/ui/components/textarea";

import {
  loadOrganizerRolesCard,
  saveOrganizerRolesFromCard,
  type OrganizerRolesData,
} from "../../_actions/organizer-roles-actions";
import type { BoardDetail } from "../../_lib/types";

export function isOrganizerDutiesCard(title: string) {
  return title.trim() === ORGANIZER_DUTIES_CARD_TITLE;
}

export function CardOrganizerRolesSection({
  board,
  cardId,
  readOnly,
}: {
  board: BoardDetail;
  cardId: number;
  readOnly?: boolean;
}) {
  const [data, setData] = React.useState<OrganizerRolesData | null>();
  const [drafts, setDrafts] = React.useState<Record<string, string>>({});
  const [pending, startTransition] = React.useTransition();

  const apply = React.useCallback((next: OrganizerRolesData | null) => {
    setData(next);
    if (!next) return;
    setDrafts(
      Object.fromEntries(
        next.organizers.map((organizer) => [
          organizer.userId,
          organizer.roleDescription ?? "",
        ]),
      ),
    );
  }, []);

  React.useEffect(() => {
    if (!board.competition) return;
    let cancelled = false;
    loadOrganizerRolesCard({ boardId: board.id, cardId })
      .then((result) => {
        if (cancelled) return;
        if (result.ok) apply(result.data);
        else {
          setData(null);
          toast.error(result.message);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setData(null);
          toast.error("No se pudieron cargar los roles de organizadores");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [apply, board.competition, board.id, cardId]);

  const heading = (
    <h3 className="text-sm font-semibold">Roles de los organizadores</h3>
  );

  if (!board.competition) {
    return (
      <section className="space-y-2 rounded-lg border border-dashed p-4">
        {heading}
        <p className="text-muted-foreground text-sm">
          Este tablero no está ligado a una competencia; no se pueden guardar
          roles de organizadores.
        </p>
      </section>
    );
  }

  if (data === undefined) {
    return (
      <section className="space-y-2 rounded-lg border p-4">
        {heading}
        <p className="text-muted-foreground text-sm">Cargando roles…</p>
      </section>
    );
  }

  if (data === null) {
    return (
      <section className="space-y-2 rounded-lg border border-dashed p-4">
        {heading}
        <p className="text-muted-foreground text-sm">
          No se pudieron cargar los roles. Recarga la tarjeta para reintentar.
        </p>
      </section>
    );
  }

  const dirty = data.organizers.some(
    (organizer) =>
      (drafts[organizer.userId] ?? "") !== (organizer.roleDescription ?? ""),
  );

  const handleSave = () => {
    startTransition(async () => {
      const result = await saveOrganizerRolesFromCard({
        boardId: board.id,
        cardId,
        roles: data.organizers.map((organizer) => ({
          userId: organizer.userId,
          roleDescription: drafts[organizer.userId] ?? "",
        })),
      });
      if (result.ok) {
        apply(result.data);
        toast.success("Roles de organizadores guardados");
      } else {
        toast.error(result.message);
      }
    });
  };

  return (
    <section className="space-y-4 rounded-lg border p-4">
      <div>
        {heading}
        <p className="text-muted-foreground mt-1 text-xs leading-5">
          Cada organizador describe qué va a cubrir en esta competencia (sede,
          inscripción, staff, premios, difusión, etc.).
        </p>
      </div>

      {data.organizers.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Aún no hay organizadores registrados en esta competencia.
        </p>
      ) : (
        <ul className="space-y-4">
          {data.organizers.map((organizer) => {
            const fieldId = `organizer-role-${cardId}-${organizer.userId}`;
            const value = drafts[organizer.userId] ?? "";
            return (
              <li key={organizer.userId} className="space-y-2">
                <Label htmlFor={fieldId} className="text-sm font-medium">
                  {organizer.name}
                  {organizer.isPrimary ? (
                    <span className="text-muted-foreground font-normal">
                      {" "}
                      · principal
                    </span>
                  ) : null}
                </Label>
                <Textarea
                  id={fieldId}
                  value={value}
                  onChange={(event) => {
                    const next = event.target.value;
                    setDrafts((prev) => ({
                      ...prev,
                      [organizer.userId]: next,
                    }));
                  }}
                  disabled={readOnly || pending}
                  rows={3}
                  maxLength={MAX_ORGANIZER_ROLE_DESCRIPTION_LENGTH}
                  placeholder="Ej. Coordinación de sede y logística el día del evento"
                />
                <p className="text-muted-foreground text-[11px]">
                  {value.length}/{MAX_ORGANIZER_ROLE_DESCRIPTION_LENGTH}
                </p>
              </li>
            );
          })}
        </ul>
      )}

      {!readOnly && data.organizers.length > 0 ? (
        <Button
          type="button"
          size="sm"
          onClick={handleSave}
          disabled={pending || !dirty}
        >
          {pending ? "Guardando…" : "Guardar roles"}
        </Button>
      ) : null}
    </section>
  );
}
