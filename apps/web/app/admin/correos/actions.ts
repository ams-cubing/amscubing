"use server";

import { revalidatePath } from "next/cache";

import { db } from "@workspace/db";
import {
  dismissEmailFailures,
  getPendingEmailFailuresByIds,
  listEmailFailures,
  markEmailFailureRetryFailed,
  markEmailFailureSent,
} from "@workspace/db/email-failures";
import { sendEmail, sendEmails } from "@workspace/email";
import {
  ActionError,
  runAction,
  type ActionResult,
} from "@workspace/server/action";
import { log } from "@workspace/server/log";

import { requireDelegateAdminPage } from "@/app/admin/_lib/admin-access";

const MAX_BATCH_RETRY = 90;

export async function retryEmailFailureAction(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    await requireDelegateAdminPage();
    const id = Number(formData.get("id"));
    if (!Number.isInteger(id) || id <= 0) {
      throw new ActionError("Correo inválido");
    }

    const [row] = await getPendingEmailFailuresByIds(db, [id]);
    if (!row || row.status !== "pending") {
      throw new ActionError("Este correo ya no está pendiente");
    }

    const result = await sendEmail({
      to: row.toEmail,
      subject: row.subject,
      html: row.html,
      replyTo: row.replyTo ?? undefined,
      context: row.context ?? undefined,
      skipFailureRecord: true,
    });

    if (result.ok) {
      await markEmailFailureSent(db, [row.id]);
      log.info("admin.email_failure.retried_ok", { failureId: row.id });
      revalidatePath("/admin/correos");
      return { ok: true, message: "Correo reenviado correctamente" };
    }

    await markEmailFailureRetryFailed(db, [row.id], {
      errorMessage:
        "errorMessage" in result
          ? result.errorMessage
          : `Error: ${result.reason}`,
      errorCode: "errorCode" in result ? result.errorCode : result.reason,
    });
    log.warn("admin.email_failure.retried_failed", {
      failureId: row.id,
      reason: result.reason,
    });
    revalidatePath("/admin/correos");
    throw new ActionError(
      "No se pudo reenviar el correo. Revisa el límite de Resend e intenta más tarde.",
    );
  });
}

export async function retryPendingEmailFailuresBatchAction(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    await requireDelegateAdminPage();
    const requestedLimit = Number(formData.get("limit") ?? MAX_BATCH_RETRY);
    const limit = Number.isInteger(requestedLimit)
      ? Math.min(Math.max(requestedLimit, 1), MAX_BATCH_RETRY)
      : MAX_BATCH_RETRY;

    const pendingRows = await listEmailFailures(db, {
      status: "pending",
      limit,
    });
    if (pendingRows.length === 0) {
      throw new ActionError("No hay correos pendientes por reintentar");
    }

    const result = await sendEmails(
      pendingRows.map((row) => ({
        to: row.toEmail,
        subject: row.subject,
        html: row.html,
        replyTo: row.replyTo ?? undefined,
        context: row.context ?? undefined,
        skipFailureRecord: true,
      })),
    );

    const sentIds = pendingRows.slice(0, result.sent).map((r) => r.id);
    const failedIds = pendingRows.slice(result.sent).map((r) => r.id);

    if (sentIds.length > 0) {
      await markEmailFailureSent(db, sentIds);
    }
    if (failedIds.length > 0) {
      await markEmailFailureRetryFailed(db, failedIds, {
        errorMessage:
          "errorMessage" in result
            ? result.errorMessage
            : "reason" in result
              ? `Error: ${result.reason}`
              : null,
        errorCode:
          "errorCode" in result
            ? result.errorCode
            : "reason" in result
              ? result.reason
              : null,
      });
    }

    log.info("admin.email_failure.batch_retried", {
      attempted: pendingRows.length,
      sent: sentIds.length,
      failed: failedIds.length,
    });
    revalidatePath("/admin/correos");

    if (failedIds.length > 0 && sentIds.length === 0) {
      throw new ActionError(
        `No se pudo reenviar ninguno de los ${failedIds.length} correos. Revisa el límite diario de Resend.`,
      );
    }
    if (failedIds.length > 0) {
      return {
        ok: true,
        message: `Se reenviaron ${sentIds.length} correos; ${failedIds.length} siguen pendientes para reintentar después.`,
      };
    }
    return {
      ok: true,
      message: `Se reenviaron ${sentIds.length} correos pendientes.`,
    };
  });
}

export async function dismissEmailFailureAction(
  _prevState: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    await requireDelegateAdminPage();
    const id = Number(formData.get("id"));
    if (!Number.isInteger(id) || id <= 0) {
      throw new ActionError("Correo inválido");
    }

    const updated = await dismissEmailFailures(db, [id]);
    if (updated === 0) {
      throw new ActionError("No se encontró el correo");
    }

    log.info("admin.email_failure.dismissed", { failureId: id });
    revalidatePath("/admin/correos");
    return { ok: true, message: "Correo descartado" };
  });
}
