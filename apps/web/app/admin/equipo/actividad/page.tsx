import { Suspense } from "react";
import { Button } from "@workspace/ui/components/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import {
  EQUIPMENT_EVENT_LABELS,
  type EquipmentEventAction,
} from "@workspace/db/equipment-labels";

import { EventTimeline } from "../_components/event-timeline";
import { getActivity, getGuardians } from "../_lib/queries";
import Loading from "../loading";

type SearchParams = Promise<{
  actor?: string;
  guardian?: string;
  accion?: string;
}>;

const ACTIONS = Object.keys(EQUIPMENT_EVENT_LABELS) as EquipmentEventAction[];
const ALL = "all";

async function PageContent({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const action = ACTIONS.includes(params.accion as EquipmentEventAction)
    ? (params.accion as EquipmentEventAction)
    : undefined;
  const actorId = params.actor && params.actor !== ALL ? params.actor : undefined;
  const guardianUserId =
    params.guardian && params.guardian !== ALL ? params.guardian : undefined;
  const [events, people] = await Promise.all([
    getActivity({ actorId, guardianUserId, action }),
    getGuardians(),
  ]);

  return (
    <div className="space-y-6">
      <form
        action="/admin/equipo/actividad"
        className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]"
      >
        <Select name="actor" defaultValue={actorId ?? ALL}>
          <SelectTrigger aria-label="Persona que registró" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Cualquier persona que registró</SelectItem>
            {people.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select name="guardian" defaultValue={guardianUserId ?? ALL}>
          <SelectTrigger aria-label="Guardián" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Cualquier guardián</SelectItem>
            {people.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select name="accion" defaultValue={action ?? ALL}>
          <SelectTrigger aria-label="Acción" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Cualquier acción</SelectItem>
            {ACTIONS.map((value) => (
              <SelectItem key={value} value={value}>
                {EQUIPMENT_EVENT_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button type="submit" variant="outline">
          Filtrar
        </Button>
      </form>
      <div className="bg-card rounded-lg border p-4">
        <EventTimeline events={events} showSku />
      </div>
    </div>
  );
}

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold md:text-3xl">Actividad del equipo</h1>
        <p className="text-muted-foreground mt-2 text-sm md:text-base">
          Quién cambió qué y cuándo: altas, estados, transferencias, préstamos y
          devoluciones.
        </p>
      </div>
      <Suspense fallback={<Loading />}>
        <PageContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
