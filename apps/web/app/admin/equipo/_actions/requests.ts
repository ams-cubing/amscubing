"use server";

import type { Route } from "next";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  APPROVED_LIST_TITLE,
  HACIENDO_LIST_TITLE,
  moveCompetitionCardToList,
} from "@workspace/db/board-card-move";
import { EQUIPMENT_CARD_TITLE } from "@workspace/db/data/ams-board-template";
import {
  cancelEquipmentRequest,
  confirmEquipmentRequest,
} from "@workspace/db/equipment";
import { runAction, type ActionResult } from "@workspace/server/action";
import { log } from "@workspace/server/log";

import { getCalendarUrl } from "@/lib/urls";

import {
  formId,
  formJson,
  inEquipmentTx,
  notifyEquipmentConfirmed,
  requireEquipmentActor,
} from "../_lib/action-helpers";

export async function cancelEquipmentRequestAction(
  _state: ActionResult | null,
  data: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireEquipmentActor();
    const requestId = formId(data, "requestId");
    const cancelled = await inEquipmentTx(async (tx) => {
      const result = await cancelEquipmentRequest(tx, {
        actorId: actor.id,
        requestId,
      });
      await moveCompetitionCardToList(tx, {
        competitionId: result.competitionId,
        titles: [EQUIPMENT_CARD_TITLE],
        listTitle: HACIENDO_LIST_TITLE,
        allowDowngrade: true,
        actorId: actor.id,
      });
      return result;
    });
    log.info("web.equipment.request_cancelled", {
      requestId,
      competitionId: cancelled.competitionId,
      actorId: actor.id,
    });
    return { ok: true, message: "Solicitud cancelada" };
  });
}

const guardianLine = z.object({
  typeId: z.number().int().positive(),
  quantity: z.number().int().min(0).max(1000),
  guardianUserId: z.string().min(1),
});

const confirmationLinesSchema = z.object({
  itemIds: z.array(z.number().int().positive()).max(500),
  autoPick: z.array(guardianLine).max(200),
  bulk: z.array(guardianLine).max(200),
});

export async function confirmEquipmentRequestAction(
  _state: ActionResult | null,
  data: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    const actor = await requireEquipmentActor();
    const requestId = formId(data, "requestId");
    const lines = formJson(data, "lines", confirmationLinesSchema);

    const result = await inEquipmentTx(async (tx) => {
      const confirmed = await confirmEquipmentRequest(tx, {
        actorId: actor.id,
        requestId,
        ...lines,
      });
      await moveCompetitionCardToList(tx, {
        competitionId: confirmed.competitionId,
        titles: [EQUIPMENT_CARD_TITLE],
        listTitle: APPROVED_LIST_TITLE,
        actorId: actor.id,
      });
      await notifyEquipmentConfirmed(tx, {
        actorId: actor.id,
        competitionId: confirmed.competitionId,
        requestId,
      });
      return confirmed;
    });

    log.info("web.equipment.request_confirmed", {
      requestId,
      competitionId: result.competitionId,
      actorId: actor.id,
    });
    redirect(
      `${getCalendarUrl()}/panel/competencias/${result.competitionId}?guardado=equipo` as Route,
    );
  }, "Revisa el equipo que vas a confirmar.");
}
