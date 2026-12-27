import { relations } from "drizzle-orm";

import { amsCompetitionScaleConfig } from "./ams-scale";
import { account, session, user } from "./auth";
import {
  boardInvites,
  boardLists,
  boardMembers,
  boards,
  cardAttachments,
  cardActivities,
  cardComments,
  cardLabels,
  cardMembers,
  cards,
  checklistItems,
  checklists,
  labels,
} from "./boards";
import {
  availability,
  competitionDelegates,
  competitionOrganizers,
  competitions,
  competitionStaffMembers,
  logs,
} from "./competitions";
import {
  competitionEmailSendRecipients,
  competitionEmailSends,
} from "./competition-email-sends";
import { competitionEmailSendRequests } from "./competition-email-send-requests";
import { dateRequests } from "./date-requests";
import {
  equipmentAcquisitionLines,
  equipmentAcquisitions,
  equipmentEvents,
  equipmentItems,
  equipmentLoanLines,
  equipmentLoans,
  equipmentStock,
  equipmentTypes,
} from "./equipment";
import { amsFormResponses, amsForms, amsFormVersions } from "./forms";
import { regions, states } from "./geo";
import { notifications } from "./notifications";

export const userRelations = relations(user, ({ one, many }) => ({
  sessions: many(session),
  accounts: many(account),
  region: one(regions, {
    fields: [user.regionId],
    references: [regions.id],
  }),
  delegatedCompetitions: many(competitionDelegates),
  organizedCompetitions: many(competitionOrganizers),
  requestedCompetitionEmailSends: many(competitionEmailSendRequests, {
    relationName: "competitionEmailSendRequester",
  }),
  reviewedCompetitionEmailSends: many(competitionEmailSendRequests, {
    relationName: "competitionEmailSendReviewer",
  }),
  requestedCompetitions: many(competitions, {
    relationName: "competitionRequester",
  }),
  requestedDateRequests: many(dateRequests, {
    relationName: "dateRequestRequester",
  }),
  proposedDateRequests: many(dateRequests, {
    relationName: "dateRequestProposedDelegate",
  }),
  availability: many(availability),
  activityLogs: many(logs),
  cardMemberships: many(cardMembers),
  cardComments: many(cardComments),
  receivedNotifications: many(notifications, {
    relationName: "notificationRecipient",
  }),
  actedNotifications: many(notifications, {
    relationName: "notificationActor",
  }),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, {
    fields: [session.userId],
    references: [user.id],
  }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, {
    fields: [account.userId],
    references: [user.id],
  }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  recipient: one(user, {
    fields: [notifications.recipientId],
    references: [user.id],
    relationName: "notificationRecipient",
  }),
  actor: one(user, {
    fields: [notifications.actorId],
    references: [user.id],
    relationName: "notificationActor",
  }),
}));

export const statesRelations = relations(states, ({ one, many }) => ({
  region: one(regions, {
    fields: [states.regionId],
    references: [regions.id],
  }),
  competitions: many(competitions),
}));

export const regionsRelations = relations(regions, ({ many }) => ({
  states: many(states),
  users: many(user),
}));

export const competitionsRelations = relations(
  competitions,
  ({ one, many }) => ({
    state: one(states, {
      fields: [competitions.stateId],
      references: [states.id],
    }),
    requester: one(user, {
      fields: [competitions.requestedByUserId],
      references: [user.id],
      relationName: "competitionRequester",
    }),
    delegates: many(competitionDelegates),
    organizers: many(competitionOrganizers),
    staffMembers: many(competitionStaffMembers),
    emailSends: many(competitionEmailSends),
    emailSendRequests: many(competitionEmailSendRequests),
    dateRequests: many(dateRequests),
    board: one(boards, {
      fields: [competitions.boardId],
      references: [boards.id],
    }),
  }),
);

export const competitionEmailSendsRelations = relations(
  competitionEmailSends,
  ({ one, many }) => ({
    competition: one(competitions, {
      fields: [competitionEmailSends.competitionId],
      references: [competitions.id],
    }),
    sentBy: one(user, {
      fields: [competitionEmailSends.sentByUserId],
      references: [user.id],
    }),
    recipients: many(competitionEmailSendRecipients),
  }),
);

export const competitionEmailSendRecipientsRelations = relations(
  competitionEmailSendRecipients,
  ({ one }) => ({
    send: one(competitionEmailSends, {
      fields: [competitionEmailSendRecipients.sendId],
      references: [competitionEmailSends.id],
    }),
  }),
);

export const competitionEmailSendRequestsRelations = relations(
  competitionEmailSendRequests,
  ({ one }) => ({
    competition: one(competitions, {
      fields: [competitionEmailSendRequests.competitionId],
      references: [competitions.id],
    }),
    requestedBy: one(user, {
      fields: [competitionEmailSendRequests.requestedByUserId],
      references: [user.id],
      relationName: "competitionEmailSendRequester",
    }),
    reviewedBy: one(user, {
      fields: [competitionEmailSendRequests.reviewedByUserId],
      references: [user.id],
      relationName: "competitionEmailSendReviewer",
    }),
  }),
);

export const dateRequestsRelations = relations(dateRequests, ({ one }) => ({
  state: one(states, {
    fields: [dateRequests.stateId],
    references: [states.id],
  }),
  requester: one(user, {
    fields: [dateRequests.requestedByUserId],
    references: [user.id],
    relationName: "dateRequestRequester",
  }),
  proposedDelegate: one(user, {
    fields: [dateRequests.proposedDelegateWcaId],
    references: [user.wcaId],
    relationName: "dateRequestProposedDelegate",
  }),
  competition: one(competitions, {
    fields: [dateRequests.competitionId],
    references: [competitions.id],
  }),
}));

export const boardsRelations = relations(boards, ({ one, many }) => ({
  competition: one(competitions, {
    fields: [boards.competitionId],
    references: [competitions.id],
  }),
  lists: many(boardLists),
  labels: many(labels),
  members: many(boardMembers),
  invites: many(boardInvites),
}));

export const boardMembersRelations = relations(boardMembers, ({ one }) => ({
  board: one(boards, {
    fields: [boardMembers.boardId],
    references: [boards.id],
  }),
  user: one(user, {
    fields: [boardMembers.userId],
    references: [user.id],
  }),
}));

export const boardInvitesRelations = relations(boardInvites, ({ one }) => ({
  board: one(boards, {
    fields: [boardInvites.boardId],
    references: [boards.id],
  }),
  createdBy: one(user, {
    fields: [boardInvites.createdByUserId],
    references: [user.id],
  }),
}));

export const boardListsRelations = relations(boardLists, ({ one, many }) => ({
  board: one(boards, {
    fields: [boardLists.boardId],
    references: [boards.id],
  }),
  cards: many(cards),
}));

export const cardsRelations = relations(cards, ({ one, many }) => ({
  list: one(boardLists, {
    fields: [cards.listId],
    references: [boardLists.id],
  }),
  cardLabels: many(cardLabels),
  checklists: many(checklists),
  attachments: many(cardAttachments),
  members: many(cardMembers),
  comments: many(cardComments),
  activities: many(cardActivities),
}));

export const labelsRelations = relations(labels, ({ one, many }) => ({
  board: one(boards, {
    fields: [labels.boardId],
    references: [boards.id],
  }),
  cardLabels: many(cardLabels),
}));

export const cardLabelsRelations = relations(cardLabels, ({ one }) => ({
  card: one(cards, {
    fields: [cardLabels.cardId],
    references: [cards.id],
  }),
  label: one(labels, {
    fields: [cardLabels.labelId],
    references: [labels.id],
  }),
}));

export const checklistsRelations = relations(checklists, ({ one, many }) => ({
  card: one(cards, {
    fields: [checklists.cardId],
    references: [cards.id],
  }),
  items: many(checklistItems),
}));

export const checklistItemsRelations = relations(checklistItems, ({ one }) => ({
  checklist: one(checklists, {
    fields: [checklistItems.checklistId],
    references: [checklists.id],
  }),
  organizer: one(user, {
    fields: [checklistItems.organizerUserId],
    references: [user.id],
  }),
}));

export const cardAttachmentsRelations = relations(
  cardAttachments,
  ({ one }) => ({
    card: one(cards, {
      fields: [cardAttachments.cardId],
      references: [cards.id],
    }),
  }),
);

export const cardMembersRelations = relations(cardMembers, ({ one }) => ({
  card: one(cards, {
    fields: [cardMembers.cardId],
    references: [cards.id],
  }),
  user: one(user, {
    fields: [cardMembers.userId],
    references: [user.id],
  }),
}));

export const cardCommentsRelations = relations(cardComments, ({ one }) => ({
  card: one(cards, {
    fields: [cardComments.cardId],
    references: [cards.id],
  }),
  author: one(user, {
    fields: [cardComments.authorId],
    references: [user.id],
  }),
}));

export const cardActivitiesRelations = relations(cardActivities, ({ one }) => ({
  card: one(cards, {
    fields: [cardActivities.cardId],
    references: [cards.id],
  }),
  actor: one(user, {
    fields: [cardActivities.actorId],
    references: [user.id],
  }),
}));

export const competitionDelegatesRelations = relations(
  competitionDelegates,
  ({ one }) => ({
    competition: one(competitions, {
      fields: [competitionDelegates.competitionId],
      references: [competitions.id],
    }),
    delegate: one(user, {
      fields: [competitionDelegates.delegateWcaId],
      references: [user.wcaId],
    }),
  }),
);

export const competitionOrganizersRelations = relations(
  competitionOrganizers,
  ({ one }) => ({
    competition: one(competitions, {
      fields: [competitionOrganizers.competitionId],
      references: [competitions.id],
    }),
    organizer: one(user, {
      fields: [competitionOrganizers.organizerUserId],
      references: [user.id],
    }),
  }),
);

export const competitionStaffMembersRelations = relations(
  competitionStaffMembers,
  ({ one }) => ({
    competition: one(competitions, {
      fields: [competitionStaffMembers.competitionId],
      references: [competitions.id],
    }),
    createdBy: one(user, {
      fields: [competitionStaffMembers.createdByUserId],
      references: [user.id],
    }),
  }),
);

export const logsRelations = relations(logs, ({ one }) => ({
  actor: one(user, {
    fields: [logs.actorId],
    references: [user.id],
  }),
}));

export const availabilityRelations = relations(availability, ({ one }) => ({
  user: one(user, {
    fields: [availability.userWcaId],
    references: [user.wcaId],
  }),
}));

export const equipmentTypesRelations = relations(
  equipmentTypes,
  ({ many }) => ({
    items: many(equipmentItems),
    stock: many(equipmentStock),
  }),
);

export const equipmentItemsRelations = relations(equipmentItems, ({ one }) => ({
  type: one(equipmentTypes, {
    fields: [equipmentItems.typeId],
    references: [equipmentTypes.id],
  }),
  guardian: one(user, {
    fields: [equipmentItems.guardianUserId],
    references: [user.id],
  }),
  acquisition: one(equipmentAcquisitions, {
    fields: [equipmentItems.acquisitionId],
    references: [equipmentAcquisitions.id],
  }),
}));

export const equipmentStockRelations = relations(equipmentStock, ({ one }) => ({
  type: one(equipmentTypes, {
    fields: [equipmentStock.typeId],
    references: [equipmentTypes.id],
  }),
  guardian: one(user, {
    fields: [equipmentStock.guardianUserId],
    references: [user.id],
  }),
}));

export const equipmentAcquisitionsRelations = relations(
  equipmentAcquisitions,
  ({ one, many }) => ({
    lines: many(equipmentAcquisitionLines),
    createdBy: one(user, {
      fields: [equipmentAcquisitions.createdByUserId],
      references: [user.id],
    }),
  }),
);

export const equipmentAcquisitionLinesRelations = relations(
  equipmentAcquisitionLines,
  ({ one }) => ({
    acquisition: one(equipmentAcquisitions, {
      fields: [equipmentAcquisitionLines.acquisitionId],
      references: [equipmentAcquisitions.id],
    }),
    type: one(equipmentTypes, {
      fields: [equipmentAcquisitionLines.typeId],
      references: [equipmentTypes.id],
    }),
  }),
);

export const equipmentLoansRelations = relations(
  equipmentLoans,
  ({ one, many }) => ({
    borrower: one(user, {
      fields: [equipmentLoans.borrowerUserId],
      references: [user.id],
    }),
    lentBy: one(user, {
      fields: [equipmentLoans.lentByUserId],
      references: [user.id],
    }),
    competition: one(competitions, {
      fields: [equipmentLoans.competitionId],
      references: [competitions.id],
    }),
    lines: many(equipmentLoanLines),
  }),
);

export const equipmentLoanLinesRelations = relations(
  equipmentLoanLines,
  ({ one }) => ({
    loan: one(equipmentLoans, {
      fields: [equipmentLoanLines.loanId],
      references: [equipmentLoans.id],
    }),
    type: one(equipmentTypes, {
      fields: [equipmentLoanLines.typeId],
      references: [equipmentTypes.id],
    }),
    item: one(equipmentItems, {
      fields: [equipmentLoanLines.itemId],
      references: [equipmentItems.id],
    }),
  }),
);

export const equipmentEventsRelations = relations(
  equipmentEvents,
  ({ one }) => ({
    actor: one(user, {
      fields: [equipmentEvents.actorId],
      references: [user.id],
    }),
    item: one(equipmentItems, {
      fields: [equipmentEvents.itemId],
      references: [equipmentItems.id],
    }),
    type: one(equipmentTypes, {
      fields: [equipmentEvents.typeId],
      references: [equipmentTypes.id],
    }),
    loan: one(equipmentLoans, {
      fields: [equipmentEvents.loanId],
      references: [equipmentLoans.id],
    }),
  }),
);

export const amsCompetitionScaleConfigRelations = relations(
  amsCompetitionScaleConfig,
  ({ one }) => ({
    updatedBy: one(user, {
      fields: [amsCompetitionScaleConfig.updatedByUserId],
      references: [user.id],
    }),
  }),
);

export const amsFormsRelations = relations(amsForms, ({ one, many }) => ({
  createdBy: one(user, {
    fields: [amsForms.createdByUserId],
    references: [user.id],
  }),
  publishedVersion: one(amsFormVersions, {
    fields: [amsForms.publishedVersionId],
    references: [amsFormVersions.id],
    relationName: "amsFormPublishedVersion",
  }),
  versions: many(amsFormVersions, { relationName: "amsFormVersions" }),
  responses: many(amsFormResponses),
}));

export const amsFormVersionsRelations = relations(
  amsFormVersions,
  ({ one, many }) => ({
    form: one(amsForms, {
      fields: [amsFormVersions.formId],
      references: [amsForms.id],
      relationName: "amsFormVersions",
    }),
    publishedBy: one(user, {
      fields: [amsFormVersions.publishedByUserId],
      references: [user.id],
    }),
    responses: many(amsFormResponses),
  }),
);

export const amsFormResponsesRelations = relations(
  amsFormResponses,
  ({ one }) => ({
    form: one(amsForms, {
      fields: [amsFormResponses.formId],
      references: [amsForms.id],
    }),
    version: one(amsFormVersions, {
      fields: [amsFormResponses.formVersionId],
      references: [amsFormVersions.id],
    }),
    respondent: one(user, {
      fields: [amsFormResponses.respondentUserId],
      references: [user.id],
    }),
  }),
);
