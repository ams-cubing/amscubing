"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Textarea } from "@workspace/ui/components/textarea";

import {
  loadVenuePermissionCard,
  saveVenuePermissionFromCard,
  type VenuePermissionData,
} from "../../_actions/venue-permission-actions";
import type { BoardDetail } from "../../_lib/types";

export function CardVenuePermissionSection({
  board,
  cardId,
  readOnly,
}: {
  board: BoardDetail;
  cardId: number;
  readOnly?: boolean;
}) {
  const router = useRouter();
  const [data, setData] = React.useState<VenuePermissionData | null>();
  const [venueName, setVenueName] = React.useState("");
  const [venueAddress, setVenueAddress] = React.useState("");
  const [venueMapsUrl, setVenueMapsUrl] = React.useState("");
  const [venueContactName, setVenueContactName] = React.useState("");
  const [venueFurnitureExtras, setVenueFurnitureExtras] = React.useState("");
  const [venueTerms, setVenueTerms] = React.useState("");
  const [pending, startTransition] = React.useTransition();

  const apply = React.useCallback((next: VenuePermissionData | null) => {
    setData(next);
    if (!next) return;
    setVenueName(next.venueName ?? "");
    setVenueAddress(next.venueAddress ?? "");
    setVenueMapsUrl(next.venueMapsUrl ?? "");
    setVenueContactName(next.venueContactName ?? "");
    setVenueFurnitureExtras(next.venueFurnitureExtras ?? "");
    setVenueTerms(next.venueTerms ?? "");
  }, []);

  React.useEffect(() => {
    if (!board.competition) return;
    let cancelled = false;
    loadVenuePermissionCard({ boardId: board.id, cardId })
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
          toast.error("No se pudieron cargar los datos de la sede");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [apply, board.competition, board.id, cardId]);

  if (!board.competition) {
    return (
      <section className="space-y-2 rounded-lg border border-dashed p-4">
        <h3 className="text-sm font-semibold">Datos de la sede</h3>
        <p className="text-muted-foreground text-sm">
          Este tablero no está ligado a una competencia.
        </p>
      </section>
    );
  }

  if (data === undefined) {
    return (
      <section className="space-y-2 rounded-lg border p-4">
        <h3 className="text-sm font-semibold">Datos de la sede</h3>
        <p className="text-muted-foreground text-sm">Cargando…</p>
      </section>
    );
  }

  if (data === null) {
    return (
      <section className="space-y-2 rounded-lg border border-dashed p-4">
        <h3 className="text-sm font-semibold">Datos de la sede</h3>
        <p className="text-muted-foreground text-sm">
          No se pudieron cargar los datos de la sede.
        </p>
      </section>
    );
  }

  const editable = !readOnly && !pending;
  const trimmedMapsUrl = venueMapsUrl.trim();
  const hasSafeMapsUrl =
    trimmedMapsUrl.startsWith("https://") ||
    trimmedMapsUrl.startsWith("http://");

  function handleSave(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await saveVenuePermissionFromCard({
        boardId: board.id,
        cardId,
        venueName,
        venueAddress,
        venueMapsUrl,
        venueContactName,
        venueFurnitureExtras,
        venueTerms,
      });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      apply(result.data);
      toast.success(result.message);
      router.refresh();
    });
  }

  return (
    <section className="space-y-4 rounded-lg border p-4">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold">Datos de la sede</h3>
        <p className="text-muted-foreground text-xs">
          Registra la información de la sede y las condiciones acordadas antes
          de adjuntar el permiso firmado.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor={`venue-name-${cardId}`}>Nombre de la sede</Label>
            <Input
              id={`venue-name-${cardId}`}
              value={venueName}
              onChange={(event) => setVenueName(event.target.value)}
              placeholder="Ej. Centro Cultural Municipal"
              maxLength={200}
              disabled={!editable}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`venue-contact-${cardId}`}>
              Encargado o persona que autoriza
            </Label>
            <Input
              id={`venue-contact-${cardId}`}
              value={venueContactName}
              onChange={(event) => setVenueContactName(event.target.value)}
              placeholder="Nombre completo y cargo (opcional)"
              maxLength={200}
              disabled={!editable}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`venue-address-${cardId}`}>Dirección</Label>
          <Input
            id={`venue-address-${cardId}`}
            value={venueAddress}
            onChange={(event) => setVenueAddress(event.target.value)}
            placeholder="Calle, número, colonia, código postal, ciudad"
            maxLength={500}
            disabled={!editable}
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor={`venue-maps-${cardId}`}>Link de Google Maps</Label>
            {hasSafeMapsUrl ? (
              <a
                href={trimmedMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary inline-flex items-center gap-1 text-xs underline-offset-4 hover:underline"
              >
                Abrir en Maps
                <ExternalLink className="size-3" />
              </a>
            ) : null}
          </div>
          <Input
            id={`venue-maps-${cardId}`}
            type="url"
            value={venueMapsUrl}
            onChange={(event) => setVenueMapsUrl(event.target.value)}
            placeholder="https://maps.google.com/..."
            maxLength={500}
            disabled={!editable}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`venue-furniture-${cardId}`}>
            Mobiliario y extras
          </Label>
          <Textarea
            id={`venue-furniture-${cardId}`}
            value={venueFurnitureExtras}
            onChange={(event) => setVenueFurnitureExtras(event.target.value)}
            placeholder="Cantidad de mesas/tablones, sillas, equipo de audio, proyector, premios o cualquier otro apoyo con el que cuente la sede."
            rows={3}
            maxLength={2000}
            disabled={!editable}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`venue-terms-${cardId}`}>
            Costo, depósito, seguro, cancelación y horarios de
            montaje/desmontaje
          </Label>
          <Textarea
            id={`venue-terms-${cardId}`}
            value={venueTerms}
            onChange={(event) => setVenueTerms(event.target.value)}
            placeholder="Costo por día (máx. $1,200 MXN sin autorización del delegado), depósito, seguro si aplica, condiciones de cancelación y horarios acordados de montaje y desmontaje."
            rows={3}
            maxLength={2000}
            disabled={!editable}
          />
        </div>

        {!readOnly ? (
          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? "Guardando…" : "Guardar datos de la sede"}
            </Button>
          </div>
        ) : null}
      </form>
    </section>
  );
}
