"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";

import { db } from "@workspace/db";
import { setOrganizerEmailSendWithoutApproval } from "@workspace/db/competition-email-send-requests";
import {
  ActionError,
  runAction,
  type ActionResult,
} from "@workspace/server/action";

import { requireDelegate } from "@/lib/session";

import { loadEmailActorForCompetition } from "../_lib/competition-email-approval";

const schema = z.object({
  competitionId: z.coerce.number().int().positive(),
  userId: z.string().min(1),
  allow: z.enum(["1", "0"]),
});

export async function setOrganizerEmailSendWithoutApprovalAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    const auth = await requireDelegate();
    if (!auth.ok) throw new ActionError(auth.message);

    const input = schema.parse({
      competitionId: formData.get("competitionId"),
      userId: formData.get("userId"),
      allow: formData.get("allow"),
    });

    const actor = await loadEmailActorForCompetition({
      competitionId: input.competitionId,
      userId: auth.session.user.id,
      wcaId: auth.session.user.wcaId ?? null,
    });
    if (!actor.isDelegate) {
      throw new ActionError(
        "Solo un delegado de la competencia puede cambiar este permiso.",
      );
    }

    const updated = await setOrganizerEmailSendWithoutApproval(db, {
      competitionId: input.competitionId,
      organizerUserId: input.userId,
      allowed: input.allow === "1",
    });
    if (!updated) throw new ActionError("Organizador no encontrado");

    revalidatePath(`/panel/competencias/${input.competitionId}`);
    updateTag(`competition-${input.competitionId}`);
    return {
      ok: true,
      message:
        input.allow === "1"
          ? "Este organizador puede enviar correos sin aprobación."
          : "Este organizador necesita aprobación para enviar correos.",
    };
  });
}
