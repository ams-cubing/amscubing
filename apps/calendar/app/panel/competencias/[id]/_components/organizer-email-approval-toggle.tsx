"use client";

import { ActionForm } from "@workspace/ui/components/action-form";

import { SubmitButton } from "./submit-button";
import { setOrganizerEmailSendWithoutApprovalAction } from "../_actions/organizer-email-approval";

export function OrganizerEmailApprovalToggle({
  competitionId,
  userId,
  allowed,
}: {
  competitionId: number;
  userId: string;
  allowed: boolean;
}) {
  return (
    <ActionForm action={setOrganizerEmailSendWithoutApprovalAction}>
      <input type="hidden" name="competitionId" value={competitionId} />
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="allow" value={allowed ? "0" : "1"} />
      <SubmitButton
        variant={allowed ? "secondary" : "outline"}
        size="sm"
        className="h-7 px-2 text-xs"
        pendingLabel="Guardando…"
        title={
          allowed
            ? "Puede enviar correos sin aprobación de un delegado"
            : "Permitir que envíe correos sin aprobación"
        }
      >
        {allowed ? "Correos sin aprobación: sí" : "Puede enviar correos sin aprobación"}
      </SubmitButton>
    </ActionForm>
  );
}
