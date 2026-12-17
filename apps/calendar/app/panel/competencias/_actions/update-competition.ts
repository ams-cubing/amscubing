"use server";

import { db } from "@workspace/db";
import {
  APPROVED_LIST_TITLE,
  moveCompetitionCardToList,
} from "@workspace/db/board-card-move";
import { competitionBoardName } from "@workspace/db/clone-board";
import {
  resolveStatusChange,
  type ResolveStatusChangeResult,
} from "@workspace/db/competition-transitions";
import { SOCIAL_PUBLISH_CARD_TITLE } from "@workspace/db/data/ams-board-template";
import { syncOrganizerDutiesChecklist } from "@workspace/db/organizer-duties-checklist";
import {
  competitionNotificationRow,
  formatInternalStatusLabel,
  formatPublicStatusLabel,
  insertNotifications,
  notificationUsersByIds,
  userIdsByWcaIds,
} from "@workspace/db/notifications";
import {
  boards,
  competitions,
  competitionDelegates,
  competitionOrganizers,
  logs,
} from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import {
  sendCompetitionStatusChangedEmail,
  sendDelegateAssignedEmail,
  sendDelegateRemovedEmail,
  sendOrganizerAssignedEmail,
  sendOrganizerRemovedEmail,
} from "@/lib/calendar-emails";
import {
  claimCompetitionSocialPublish,
  publishCompetitionSocialAnnouncement,
  refreshTorneoDeRubikCoverBestEffort,
  releaseCompetitionSocialPublish,
  SOCIAL_PUBLISH_CLAIM_REJECT_MESSAGE,
} from "@workspace/social";
import { syncAnnouncedCompetitionFromWcaBestEffort } from "@/lib/sync-competition-from-wca";
import {
  holdAvailability,
  restoreAvailability,
  toDateOnlyString,
} from "@/lib/availability-dates";
import { getErrorMessage } from "@/lib/handle-error";
import { notificationAppUrls } from "@/lib/notification-urls";
import { requireDelegate } from "@/lib/session";
import { updateCompetitionSchema } from "../../_lib/validations";
import { log } from "@workspace/server/log";

export async function updateCompetition(
  competitionId: number,
  data: z.infer<typeof updateCompetitionSchema>,
): Promise<{
  success: boolean;
  message: string;
  competitionId?: number;
}> {
  try {
    const authResult = await requireDelegate();
    if (!authResult.ok) {
      return { success: false, message: authResult.message };
    }
    const { session } = authResult;

    // Validate input
    const validatedData = updateCompetitionSchema.parse(data);

    const startDateStr = toDateOnlyString(validatedData.startDate);
    const endDateStr = toDateOnlyString(validatedData.endDate);

    // Fetch existing trelloUrl to detect changes
    const existingCompetition = await db.query.competitions.findFirst({
      where: (c, { eq: eqFn }) => eqFn(c.id, competitionId),
      columns: {
        trelloUrl: true,
        trelloAssignedAt: true,
        statusPublic: true,
        statusInternal: true,
        city: true,
        capacity: true,
        announcedPostedAt: true,
        facebookPostId: true,
        instagramMediaId: true,
        socialCustomText: true,
        socialTags: true,
        socialFlyerUrl: true,
      },
      with: {
        state: { columns: { name: true } },
      },
    });

    const newTrelloUrl = validatedData.trelloUrl || null;
    const trelloUrlChanged = existingCompetition?.trelloUrl !== newTrelloUrl;

    // Fetch all existing delegate assignments (including declined) so we can
    // preserve pending status and decline history.
    const existingDelegatesRows = await db.query.competitionDelegates.findMany({
      where: (cd, { eq: eqFn }) => eqFn(cd.competitionId, competitionId),
      columns: { delegateWcaId: true, status: true, isPrimary: true },
    });

    const previousByWcaId = new Map(
      existingDelegatesRows.map((r) => [r.delegateWcaId, r]),
    );
    const previousActiveWcaIds = existingDelegatesRows
      .filter((r) => r.status !== "declined")
      .map((r) => r.delegateWcaId);
    const newDelegateWcaIds = validatedData.delegateWcaIds;
    const addedDelegateWcaIds = newDelegateWcaIds.filter(
      (id) => !previousActiveWcaIds.includes(id),
    );
    const removedDelegateWcaIds = previousActiveWcaIds.filter(
      (id) => !newDelegateWcaIds.includes(id),
    );

    const existingOrganizersRows =
      await db.query.competitionOrganizers.findMany({
        where: (co, { eq }) => eq(co.competitionId, competitionId),
        columns: { organizerUserId: true },
      });

    const previousOrganizerUserIds = existingOrganizersRows.map(
      (r) => r.organizerUserId,
    );
    const newOrganizerUserIds = validatedData.organizerUserIds;
    const addedOrganizerUserIds = newOrganizerUserIds.filter(
      (id) => !previousOrganizerUserIds.includes(id),
    );
    const removedOrganizerUserIds = previousOrganizerUserIds.filter(
      (id) => !newOrganizerUserIds.includes(id),
    );

    const publicChanged =
      existingCompetition?.statusPublic !== validatedData.statusPublic;
    const internalChanged =
      existingCompetition?.statusInternal !== validatedData.statusInternal;

    let statusResolution: ResolveStatusChangeResult = { noop: true };
    let resolvedStatuses = {
      statusPublic: validatedData.statusPublic,
      statusInternal: validatedData.statusInternal,
    };

    if (existingCompetition && (publicChanged || internalChanged)) {
      statusResolution = resolveStatusChange(
        {
          statusPublic: existingCompetition.statusPublic,
          statusInternal: existingCompetition.statusInternal,
        },
        validatedData.statusPublic,
        validatedData.statusInternal,
      );
      if (!("noop" in statusResolution)) {
        resolvedStatuses = statusResolution.to;
      }
    }

    const transitioningToAnnounced =
      !("noop" in statusResolution) && statusResolution.id === "announce";
    const cancelling =
      !("noop" in statusResolution) && statusResolution.id === "cancel";

    let announcedSocial: {
      wcaCompetitionUrl: string;
      facebookPostId: string;
      instagramMediaId: string | null;
    } | null = null;

    if (
      transitioningToAnnounced &&
      !existingCompetition?.announcedPostedAt &&
      !existingCompetition?.facebookPostId
    ) {
      const claimed = await claimCompetitionSocialPublish(competitionId);
      if (!claimed) {
        return { success: false, message: SOCIAL_PUBLISH_CLAIM_REJECT_MESSAGE };
      }

      let published: Awaited<
        ReturnType<typeof publishCompetitionSocialAnnouncement>
      >;
      try {
        published = await publishCompetitionSocialAnnouncement({
          wcaCompetitionUrl: validatedData.wcaCompetitionUrl || "",
          city: validatedData.city,
          stateName: existingCompetition?.state?.name ?? null,
          name: validatedData.name || null,
          startDate: startDateStr!,
          endDate: endDateStr!,
          capacity:
            validatedData.capacity ?? existingCompetition?.capacity ?? 50,
          socialCustomText: existingCompetition?.socialCustomText ?? "",
          socialTags: existingCompetition?.socialTags,
          socialFlyerUrl: existingCompetition?.socialFlyerUrl,
        });
      } catch (err) {
        await releaseCompetitionSocialPublish(competitionId);
        throw err;
      }
      if (!published.ok) {
        await releaseCompetitionSocialPublish(competitionId);
        return { success: false, message: published.message };
      }
      announcedSocial = {
        wcaCompetitionUrl: published.wcaCompetitionUrl,
        facebookPostId: published.facebookPostId,
        instagramMediaId: published.instagramMediaId,
      };

      // Persist post ids before the main transaction so a later failure can't cause a repost.
      await db
        .update(competitions)
        .set({
          facebookPostId: announcedSocial.facebookPostId,
          instagramMediaId: announcedSocial.instagramMediaId,
          announcedPostedAt: new Date(),
          socialPublishClaimedAt: null,
          updatedAt: new Date(),
        })
        .where(eq(competitions.id, competitionId));
      await moveCompetitionCardToList(db, {
        competitionId,
        titles: [SOCIAL_PUBLISH_CARD_TITLE],
        listTitle: APPROVED_LIST_TITLE,
        actorId: session.user.id,
      });
    }

    // Use a transaction for all DB changes
    await db.transaction(async (tx) => {
      // Update the competition
      const updatePayload = {
        name: validatedData.name || null,
        city: validatedData.city,
        stateId: validatedData.stateId,
        trelloUrl: newTrelloUrl,
        wcaCompetitionUrl:
          announcedSocial?.wcaCompetitionUrl ||
          validatedData.wcaCompetitionUrl ||
          null,
        capacity: validatedData.capacity ?? 50,
        isChampionship: validatedData.isChampionship,
        startDate: startDateStr!,
        endDate: endDateStr!,
        statusPublic: resolvedStatuses.statusPublic,
        statusInternal: resolvedStatuses.statusInternal,
        trelloAssignedAt: existingCompetition?.trelloAssignedAt,
        notes: validatedData.notes || null,
        updatedAt: new Date(),
        announcedPostedAt: existingCompetition?.announcedPostedAt ?? null,
        facebookPostId: existingCompetition?.facebookPostId ?? null,
        instagramMediaId: existingCompetition?.instagramMediaId ?? null,
      };

      if (announcedSocial) {
        updatePayload.announcedPostedAt = new Date();
        updatePayload.facebookPostId = announcedSocial.facebookPostId;
        updatePayload.instagramMediaId = announcedSocial.instagramMediaId;
      }

      // If trelloUrl changed, set trelloAssignedAt to now
      if (trelloUrlChanged) {
        updatePayload.trelloAssignedAt = new Date();
      }

      await tx
        .update(competitions)
        .set(updatePayload)
        .where(eq(competitions.id, competitionId));

      await tx
        .update(boards)
        .set({
          name: competitionBoardName({
            name: updatePayload.name,
            city: updatePayload.city,
            startDate: updatePayload.startDate,
          }),
          updatedAt: new Date(),
        })
        .where(eq(boards.competitionId, competitionId));

      if (cancelling) {
        await tx
          .update(boards)
          .set({
            archivedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(boards.competitionId, competitionId));
      }

      // Delete existing delegate assignments
      await tx
        .delete(competitionDelegates)
        .where(eq(competitionDelegates.competitionId, competitionId));

      // Preserve pending/accepted for unchanged WCA IDs; new admin assigns → accepted.
      // Also keep declined history for rows not re-added (decline→next exclusions).
      const delegateAssignments = [
        ...validatedData.delegateWcaIds.map((wcaId) => {
          const previous = previousByWcaId.get(wcaId);
          const status =
            previous?.status === "pending"
              ? ("pending" as const)
              : ("accepted" as const);
          return {
            competitionId,
            delegateWcaId: wcaId,
            isPrimary: wcaId === validatedData.primaryDelegateWcaId,
            status,
          };
        }),
        ...existingDelegatesRows
          .filter(
            (r) =>
              r.status === "declined" &&
              !validatedData.delegateWcaIds.includes(r.delegateWcaId),
          )
          .map((r) => ({
            competitionId,
            delegateWcaId: r.delegateWcaId,
            isPrimary: false,
            status: "declined" as const,
          })),
      ];

      if (delegateAssignments.length > 0) {
        await tx.insert(competitionDelegates).values(delegateAssignments);
      }

      for (const wcaId of removedDelegateWcaIds) {
        const previous = previousByWcaId.get(wcaId);
        if (
          previous &&
          (previous.status === "pending" || previous.status === "accepted")
        ) {
          await restoreAvailability(tx, wcaId, startDateStr!, endDateStr!);
        }
      }

      for (const wcaId of addedDelegateWcaIds) {
        await holdAvailability(tx, wcaId, startDateStr!, endDateStr!);
      }

      // Delete existing organizer assignments
      await tx
        .delete(competitionOrganizers)
        .where(eq(competitionOrganizers.competitionId, competitionId));

      // Insert new organizer assignments
      const organizerAssignments = validatedData.organizerUserIds.map(
        (userId) => ({
          competitionId: competitionId,
          organizerUserId: userId,
          isPrimary: userId === validatedData.primaryOrganizerUserId,
        }),
      );

      if (organizerAssignments.length > 0) {
        await tx.insert(competitionOrganizers).values(organizerAssignments);
      }

      await syncOrganizerDutiesChecklist(tx, competitionId, session.user.id);

      await tx.insert(logs).values({
        action: "update_competition",
        targetType: "competition",
        targetId: String(competitionId),
        actorId: session.user.id,
        details: validatedData,
      });

      const [delegatesByWcaId, organizersById] = await Promise.all([
        userIdsByWcaIds(tx, [
          ...addedDelegateWcaIds,
          ...removedDelegateWcaIds,
          ...newDelegateWcaIds,
        ]),
        notificationUsersByIds(tx, [
          ...addedOrganizerUserIds,
          ...removedOrganizerUserIds,
          ...newOrganizerUserIds,
        ]),
      ]);
      const urls = notificationAppUrls();
      const assignedRecipientIds = new Set<string>();
      const city = validatedData.city;

      const assignmentRows = (
        [
          [addedDelegateWcaIds, delegatesByWcaId, "delegate_added"],
          [removedDelegateWcaIds, delegatesByWcaId, "delegate_removed"],
          [addedOrganizerUserIds, organizersById, "organizer_added"],
          [removedOrganizerUserIds, organizersById, "organizer_removed"],
        ] as const
      ).flatMap(([keys, recipients, type]) =>
        keys.flatMap((key) => {
          const recipient = recipients.get(key);
          if (!recipient) return [];
          assignedRecipientIds.add(recipient.id);
          return [
            competitionNotificationRow({
              recipient,
              actorId: session.user.id,
              type,
              urls,
              competitionId,
              city,
            }),
          ];
        }),
      );

      const statusChanged = !("noop" in statusResolution);
      const statusRows = statusChanged
        ? [
            ...newDelegateWcaIds.map((wcaId) => delegatesByWcaId.get(wcaId)),
            ...newOrganizerUserIds.map((userId) => organizersById.get(userId)),
          ].flatMap((recipient) => {
            if (!recipient || assignedRecipientIds.has(recipient.id)) {
              return [];
            }
            assignedRecipientIds.add(recipient.id);
            const statusLabel =
              existingCompetition?.statusPublic !==
              resolvedStatuses.statusPublic
                ? formatPublicStatusLabel(resolvedStatuses.statusPublic)
                : formatInternalStatusLabel(resolvedStatuses.statusInternal);
            return [
              competitionNotificationRow({
                recipient,
                actorId: session.user.id,
                type: "competition_status_changed",
                urls,
                competitionId,
                city,
                statusLabel,
                statusPublic: resolvedStatuses.statusPublic,
                statusInternal: resolvedStatuses.statusInternal,
              }),
            ];
          })
        : [];

      await insertNotifications(tx, [...assignmentRows, ...statusRows]);
    });

    // Notify newly added/removed delegates and organizers; status to remaining organizers
    try {
      if (addedDelegateWcaIds.length > 0) {
        const addedUsers = await db.query.user.findMany({
          where: (u, { inArray }) => inArray(u.wcaId, addedDelegateWcaIds),
          columns: { email: true, name: true },
        });

        for (const a of addedUsers) {
          if (!a.email || !a.name) continue;
          try {
            await sendDelegateAssignedEmail({
              to: a.email,
              recipientName: a.name,
              city: validatedData.city,
              startDate: startDateStr!,
              endDate: endDateStr!,
            });
          } catch (err) {
            log.error("calendar.added_delegate_email_failed", { error: err });
          }
        }
      }

      if (removedDelegateWcaIds.length > 0) {
        const removedUsers = await db.query.user.findMany({
          where: (u, { inArray }) => inArray(u.wcaId, removedDelegateWcaIds),
          columns: { email: true, name: true },
        });

        for (const r of removedUsers) {
          if (!r.email || !r.name) continue;
          try {
            await sendDelegateRemovedEmail({
              to: r.email,
              recipientName: r.name,
              city: validatedData.city,
              startDate: startDateStr!,
              endDate: endDateStr!,
            });
          } catch (err) {
            log.error("calendar.removed_delegate_email_failed", { error: err });
          }
        }
      }

      if (addedOrganizerUserIds.length > 0) {
        const addedUsers = await db.query.user.findMany({
          where: (u, { inArray }) => inArray(u.id, addedOrganizerUserIds),
          columns: { email: true, name: true },
        });

        for (const a of addedUsers) {
          if (!a.email || !a.name) continue;
          try {
            await sendOrganizerAssignedEmail({
              to: a.email,
              recipientName: a.name,
              city: validatedData.city,
              startDate: startDateStr!,
              endDate: endDateStr!,
            });
          } catch (err) {
            log.error("calendar.added_organizer_email_failed", { error: err });
          }
        }
      }

      if (removedOrganizerUserIds.length > 0) {
        const removedUsers = await db.query.user.findMany({
          where: (u, { inArray }) => inArray(u.id, removedOrganizerUserIds),
          columns: { email: true, name: true },
        });

        for (const r of removedUsers) {
          if (!r.email || !r.name) continue;
          try {
            await sendOrganizerRemovedEmail({
              to: r.email,
              recipientName: r.name,
              city: validatedData.city,
              startDate: startDateStr!,
              endDate: endDateStr!,
            });
          } catch (err) {
            log.error("calendar.removed_organizer_email_failed", {
              error: err,
            });
          }
        }
      }

      if (!("noop" in statusResolution)) {
        const statusLabel =
          existingCompetition?.statusPublic !== resolvedStatuses.statusPublic
            ? formatPublicStatusLabel(resolvedStatuses.statusPublic)
            : formatInternalStatusLabel(resolvedStatuses.statusInternal);
        const statusOrganizerUserIds = newOrganizerUserIds.filter(
          (id) => !addedOrganizerUserIds.includes(id),
        );

        if (statusOrganizerUserIds.length > 0) {
          const statusUsers = await db.query.user.findMany({
            where: (u, { inArray }) => inArray(u.id, statusOrganizerUserIds),
            columns: { email: true, name: true },
          });

          for (const u of statusUsers) {
            if (!u.email || !u.name) continue;
            try {
              await sendCompetitionStatusChangedEmail({
                to: u.email,
                recipientName: u.name,
                city: validatedData.city,
                statusLabel,
              });
            } catch (err) {
              log.error("calendar.organizer_status_email_failed", {
                error: err,
              });
            }
          }
        }
      }
    } catch (err) {
      log.error("calendar.notify_competition_team_failed", { error: err });
    }

    updateTag(`competition-${competitionId}`);
    updateTag("competitions");
    updateTag("competition-public-status-counts");
    updateTag("competition-status-internal-counts");
    updateTag("competition-state-counts");
    updateTag("competition-delegates-counts");
    revalidatePath("/panel/competencias", "layout");
    revalidatePath("/panel/competencias");
    revalidatePath("/panel");
    revalidatePath("/");

    let message = "Competencia actualizada exitosamente";

    if (transitioningToAnnounced) {
      const sync = await syncAnnouncedCompetitionFromWcaBestEffort({
        competitionId,
        actorId: session.user.id,
        wcaCompetitionUrl:
          announcedSocial?.wcaCompetitionUrl ||
          validatedData.wcaCompetitionUrl ||
          null,
      });
      if (!sync.ok) {
        message = `${message}. Aviso: no se sincronizaron los datos desde la WCA.`;
      }
    }

    if (announcedSocial) {
      await refreshTorneoDeRubikCoverBestEffort();
    }

    return {
      success: true,
      message,
    };
  } catch (error) {
    log.error("calendar.update_competition_failed", { error });
    return {
      success: false,
      message: getErrorMessage(error),
    };
  }
}
