import {
  competitionStatusChangedEmail,
  competitionStatusChangedSubject,
  dateRequestAcceptedOrganizerEmail,
  dateRequestAcceptedOrganizerSubject,
  dateRequestDeclinedOrganizerEmail,
  dateRequestDeclinedOrganizerSubject,
  dateRequestDelegateEmail,
  dateRequestDelegateSubject,
  dateRequestOrganizerEmail,
  dateRequestOrganizerSubject,
  delegateAssignedEmail,
  delegateAssignedSubject,
  delegateRemovedEmail,
  delegateRemovedSubject,
  formatUltimatumSubject,
  isDeliverableEmail,
  organizerAssignedEmail,
  organizerAssignedSubject,
  organizerRemovedEmail,
  organizerRemovedSubject,
  sendEmail,
  ultimatumEmail,
} from "@workspace/email";

import { getCalendarUrl } from "@/lib/urls";

function panelUrl() {
  return `${getCalendarUrl()}/panel`;
}

function competitionPanelUrl(competitionId: number) {
  return `${getCalendarUrl()}/panel/competencias/${competitionId}`;
}

function dateRequestPanelUrl(dateRequestId: number) {
  return `${getCalendarUrl()}/panel/solicitudes-fecha/${dateRequestId}`;
}

function myCompetitionsUrl() {
  return `${getCalendarUrl()}/mis-competencias`;
}

export async function sendDelegateAssignedEmail(input: {
  to: string;
  recipientName: string;
  city: string;
  startDate: string;
  endDate: string;
}) {
  if (!isDeliverableEmail(input.to)) return;

  await sendEmail({
    to: input.to,
    subject: delegateAssignedSubject(input),
    html: delegateAssignedEmail({
      recipientName: input.recipientName,
      city: input.city,
      startDate: input.startDate,
      endDate: input.endDate,
      panelUrl: panelUrl(),
    }),
  });
}

export async function sendDelegateRemovedEmail(input: {
  to: string;
  recipientName: string;
  city: string;
  startDate: string;
  endDate: string;
}) {
  if (!isDeliverableEmail(input.to)) return;

  await sendEmail({
    to: input.to,
    subject: delegateRemovedSubject(input),
    html: delegateRemovedEmail({
      recipientName: input.recipientName,
      city: input.city,
      startDate: input.startDate,
      endDate: input.endDate,
      panelUrl: panelUrl(),
    }),
  });
}

export async function sendUltimatumEmail(input: {
  to: string;
  deadline: Date;
  message?: string;
  competitionName?: string | null;
}) {
  if (!isDeliverableEmail(input.to)) return;

  await sendEmail({
    to: input.to,
    subject: formatUltimatumSubject(input.competitionName),
    html: ultimatumEmail({
      deadline: input.deadline,
      message: input.message,
      competitionName: input.competitionName,
    }),
  });
}

export async function sendDateRequestDelegateEmail(input: {
  to: string;
  delegateName: string;
  city: string;
  startDate: string;
  endDate: string;
  dateRequestId?: number;
  competitionId?: number;
}) {
  if (!isDeliverableEmail(input.to)) return;

  const href =
    input.dateRequestId != null
      ? dateRequestPanelUrl(input.dateRequestId)
      : input.competitionId != null
        ? competitionPanelUrl(input.competitionId)
        : panelUrl();

  await sendEmail({
    to: input.to,
    subject: dateRequestDelegateSubject(input),
    html: dateRequestDelegateEmail({
      delegateName: input.delegateName,
      city: input.city,
      startDate: input.startDate,
      endDate: input.endDate,
      panelUrl: href,
    }),
  });
}

export async function sendDateRequestOrganizerEmail(input: {
  to: string;
  organizerName: string;
  city: string;
  startDate: string;
  endDate: string;
  delegateName: string | null;
  delegateEmail: string | null;
  pendingConfirmation: boolean;
}) {
  if (!isDeliverableEmail(input.to)) return;

  await sendEmail({
    to: input.to,
    subject: dateRequestOrganizerSubject(input),
    html: dateRequestOrganizerEmail({
      organizerName: input.organizerName,
      city: input.city,
      startDate: input.startDate,
      endDate: input.endDate,
      delegateName: input.delegateName,
      delegateEmail: input.delegateEmail,
      pendingConfirmation: input.pendingConfirmation,
      myCompetitionsUrl: myCompetitionsUrl(),
    }),
  });
}

export async function sendDateRequestAcceptedOrganizerEmail(input: {
  to: string;
  organizerName: string;
  city: string;
  startDate: string;
  endDate: string;
  delegateName: string;
  delegateEmail: string;
}) {
  if (!isDeliverableEmail(input.to)) return;

  await sendEmail({
    to: input.to,
    subject: dateRequestAcceptedOrganizerSubject(input),
    html: dateRequestAcceptedOrganizerEmail({
      organizerName: input.organizerName,
      city: input.city,
      startDate: input.startDate,
      endDate: input.endDate,
      delegateName: input.delegateName,
      delegateEmail: input.delegateEmail,
      myCompetitionsUrl: myCompetitionsUrl(),
    }),
  });
}

export async function sendDateRequestDeclinedOrganizerEmail(input: {
  to: string;
  organizerName: string;
  city: string;
  startDate: string;
  endDate: string;
  nextDelegateName: string | null;
  reason: string;
}) {
  if (!isDeliverableEmail(input.to)) return;

  await sendEmail({
    to: input.to,
    subject: dateRequestDeclinedOrganizerSubject(input),
    html: dateRequestDeclinedOrganizerEmail({
      organizerName: input.organizerName,
      city: input.city,
      startDate: input.startDate,
      endDate: input.endDate,
      nextDelegateName: input.nextDelegateName,
      reason: input.reason,
      myCompetitionsUrl: myCompetitionsUrl(),
    }),
  });
}

export async function sendOrganizerAssignedEmail(input: {
  to: string;
  recipientName: string;
  city: string;
  startDate: string;
  endDate: string;
}) {
  if (!isDeliverableEmail(input.to)) return;

  await sendEmail({
    to: input.to,
    subject: organizerAssignedSubject(input),
    html: organizerAssignedEmail({
      recipientName: input.recipientName,
      city: input.city,
      startDate: input.startDate,
      endDate: input.endDate,
      myCompetitionsUrl: myCompetitionsUrl(),
    }),
  });
}

export async function sendOrganizerRemovedEmail(input: {
  to: string;
  recipientName: string;
  city: string;
  startDate: string;
  endDate: string;
}) {
  if (!isDeliverableEmail(input.to)) return;

  await sendEmail({
    to: input.to,
    subject: organizerRemovedSubject(input),
    html: organizerRemovedEmail({
      recipientName: input.recipientName,
      city: input.city,
      startDate: input.startDate,
      endDate: input.endDate,
      myCompetitionsUrl: myCompetitionsUrl(),
    }),
  });
}

export async function sendCompetitionStatusChangedEmail(input: {
  to: string;
  recipientName: string;
  city: string;
  statusLabel: string;
}) {
  if (!isDeliverableEmail(input.to)) return;

  await sendEmail({
    to: input.to,
    subject: competitionStatusChangedSubject(input),
    html: competitionStatusChangedEmail({
      recipientName: input.recipientName,
      city: input.city,
      statusLabel: input.statusLabel,
      myCompetitionsUrl: myCompetitionsUrl(),
    }),
  });
}
