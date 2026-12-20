"use server";

import { headers } from "next/headers";

import { db } from "@workspace/db";
import { FormsError, submitFormResponse } from "@workspace/db/forms";
import { consumeRateLimit } from "@workspace/db/rate-limit";
import {
  ActionError,
  runAction,
  type ActionResult,
} from "@workspace/server/action";
import { log } from "@workspace/server/log";

import { auth } from "@/lib/auth";

function getClientIp(headersList: Headers) {
  const forwarded = headersList.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headersList.get("x-real-ip") || null;
}

function parseAnswersJson(raw: FormDataEntryValue | null) {
  if (typeof raw !== "string" || !raw.trim()) {
    throw new ActionError("Respuestas inválidas.");
  }
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new ActionError("Respuestas inválidas.");
  }
}

export async function submitPublicFormAction(
  _state: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    const headersList = await headers();
    const session = await auth.api.getSession({ headers: headersList });
    const slug = String(formData.get("slug") ?? "").trim();
    if (!slug) throw new ActionError("Formulario no válido.");

    const ip = getClientIp(headersList);
    const limits = await Promise.all([
      ...(session?.user
        ? [
            consumeRateLimit({
              key: `web:form-submit:user:${session.user.id}`,
              windowMs: 10 * 60 * 1000,
              max: 10,
            }),
          ]
        : []),
      ...(ip
        ? [
            consumeRateLimit({
              key: `web:form-submit:ip:${ip}`,
              windowMs: 10 * 60 * 1000,
              max: 20,
            }),
          ]
        : []),
    ]);
    if (limits.some((limit) => !limit.allowed)) {
      throw new ActionError("Demasiados envíos. Espera unos minutos.");
    }

    const answers = parseAnswersJson(formData.get("answers"));
    const rawCompId = String(formData.get("competitionId") ?? "").trim();
    const competitionId =
      rawCompId && /^\d+$/.test(rawCompId) ? Number(rawCompId) : null;

    try {
      const result = await submitFormResponse(db, {
        slug,
        competitionId,
        respondentUserId: session?.user?.id ?? null,
        answers,
      });
      log.info("web.form_submitted", {
        slug,
        competitionId,
        responseId: result.responseId,
        userId: session?.user?.id ?? null,
      });
      return { ok: true, message: "Respuesta enviada. Gracias." };
    } catch (error) {
      throw new ActionError(
        error instanceof FormsError
          ? error.message
          : "No se pudo enviar el formulario.",
      );
    }
  });
}
