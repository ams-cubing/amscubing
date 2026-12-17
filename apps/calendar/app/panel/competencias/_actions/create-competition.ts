"use server";

import { db } from "@workspace/db";
import {
  APPROVED_LIST_TITLE,
  moveCompetitionCardToList,
} from "@workspace/db/board-card-move";
import {
  assertInitialStatuses,
  normalizeStatusIntent,
} from "@workspace/db/competition-transitions";
import { SOCIAL_PUBLISH_CARD_TITLE } from "@workspace/db/data/ams-board-template";
import {
  competitionNotificationRow,
  insertNotifications,
  notificationUsersByIds,
  userIdsByWcaIds,
} from "@workspace/db/notifications";
import {
  competitions,
  competitionDelegates,
  competitionOrganizers,
  logs,
} from "@workspace/db/schema";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import {
  sendDelegateAssignedEmail,
  sendOrganizerAssignedEmail,
} from "@/lib/calendar-emails";
import {
  publishCompetitionSocialAnnouncement,
  refreshTorneoDeRubikCoverBestEffort,
} from "@workspace/social";
import { holdAvailability, toDateOnlyString } from "@/lib/availability-dates";
import { getErrorMessage } from "@/lib/handle-error";
import { createCompetitionSchema } from "../../_lib/validations";
import { notificationAppUrls } from "@/lib/notification-urls";
import { requireDelegate } from "@/lib/session";
import { syncAnnouncedCompetitionFromWcaBestEffort } from "@/lib/sync-competition-from-wca";
import { assignBoardToCompetitionById } from "./assign-board";
import { log } from "@workspace/server/log";

export async function createCompetition(
  data: z.infer<typeof createCompetitionSchema>,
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
    const validatedData = createCompetitionSchema.parse(data);

    const initialStatuses = normalizeStatusIntent({
      statusPublic: validatedData.statusPublic,
      statusInternal: validatedData.statusInternal,
    });
    assertInitialStatuses(initialStatuses);

    const startDateStr = toDateOnlyString(validatedData.startDate);
    const endDateStr = toDateOnlyString(validatedData.endDate);

    let newCompetitionId: number | undefined;

    const trelloUrl = validatedData.trelloUrl;
    const trelloAssignedAt = trelloUrl ? new Date() : null;

    let announcedSocial: {
      wcaCompetitionUrl: string;
      facebookPostId: string;
      instagramMediaId: string | null;
    } | null = null;

    if (initialStatuses.statusPublic === "announced") {
      const published = await publishCompetitionSocialAnnouncement({
        wcaCompetitionUrl: validatedData.wcaCompetitionUrl || "",
        city: validatedData.city,
        name: validatedData.name || null,
        startDate: startDateStr!,
        endDate: endDateStr!,
        capacity: validatedData.capacity ?? 50,
        socialCustomText: "",
      });
      if (!published.ok) {
        return { success: false, message: published.message };
      }
      announcedSocial = {
        wcaCompetitionUrl: published.wcaCompetitionUrl,
        facebookPostId: published.facebookPostId,
        instagramMediaId: published.instagramMediaId,
      };
    }

    // All DB changes in a transaction
    await db.transaction(async (tx) => {
      const [newCompetition] = await tx
        .insert(competitions)
        .values({
          name: validatedData.name || null,
          city: validatedData.city,
          stateId: validatedData.stateId,
          requestedByUserId: null,
          trelloUrl: validatedData.trelloUrl || null,
          wcaCompetitionUrl:
            announcedSocial?.wcaCompetitionUrl ||
            validatedData.wcaCompetitionUrl ||
            null,
          capacity: validatedData.capacity ?? 50,
          isChampionship: validatedData.isChampionship,
          startDate: startDateStr!,
          endDate: endDateStr!,
          statusPublic: initialStatuses.statusPublic,
          statusInternal: initialStatuses.statusInternal,
          trelloAssignedAt: trelloAssignedAt,
          notes: validatedData.notes || null,
          announcedPostedAt: announcedSocial ? new Date() : null,
          facebookPostId: announcedSocial?.facebookPostId ?? null,
          instagramMediaId: announcedSocial?.instagramMediaId ?? null,
        })
        .returning();

      newCompetitionId = newCompetition!.id;

      const delegateAssignments = validatedData.delegateWcaIds.map((wcaId) => ({
        competitionId: newCompetitionId,
        delegateWcaId: wcaId,
        isPrimary: wcaId === validatedData.primaryDelegateWcaId,
        status: "accepted" as const,
      }));

      if (delegateAssignments.length > 0) {
        await tx.insert(competitionDelegates).values(delegateAssignments);

        for (const wcaId of validatedData.delegateWcaIds) {
          await holdAvailability(tx, wcaId, startDateStr!, endDateStr!);
        }
      }

      const organizerAssignments = validatedData.organizerUserIds.map(
        (userId) => ({
          competitionId: newCompetitionId,
          organizerUserId: userId,
          isPrimary: userId === validatedData.primaryOrganizerUserId,
        }),
      );

      if (organizerAssignments.length > 0) {
        await tx.insert(competitionOrganizers).values(organizerAssignments);
      }

      await tx.insert(logs).values({
        action: "create_competition",
        targetType: "competition",
        targetId: String(newCompetitionId),
        actorId: session.user.id,
        details: validatedData,
      });

      const [usersByWca, organizersById] = await Promise.all([
        userIdsByWcaIds(tx, validatedData.delegateWcaIds),
        notificationUsersByIds(tx, validatedData.organizerUserIds),
      ]);
      const urls = notificationAppUrls();
      await insertNotifications(tx, [
        ...validatedData.delegateWcaIds.flatMap((wcaId) => {
          const recipient = usersByWca.get(wcaId);
          if (!recipient) return [];
          return [
            competitionNotificationRow({
              recipient,
              actorId: session.user.id,
              type: "delegate_added",
              urls,
              competitionId: newCompetitionId!,
              city: validatedData.city,
            }),
          ];
        }),
        ...validatedData.organizerUserIds.flatMap((userId) => {
          const recipient = organizersById.get(userId);
          if (!recipient) return [];
          return [
            competitionNotificationRow({
              recipient,
              actorId: session.user.id,
              type: "organizer_added",
              urls,
              competitionId: newCompetitionId!,
              city: validatedData.city,
            }),
          ];
        }),
      ]);
    });

    try {
      const delegates = await db.query.user.findMany({
        where: (u, { inArray }) =>
          inArray(u.wcaId, validatedData.delegateWcaIds),
        columns: { email: true, name: true },
      });

      for (const d of delegates) {
        if (!d.email || !d.name) continue;
        try {
          await sendDelegateAssignedEmail({
            to: d.email,
            recipientName: d.name,
            city: validatedData.city,
            startDate: startDateStr!,
            endDate: endDateStr!,
          });
        } catch (err) {
          log.error("calendar.delegate_email_failed", { error: err });
        }
      }
    } catch (err) {
      log.error("calendar.delegate_emails_fetch_failed", { error: err });
    }

    try {
      const organizers = await db.query.user.findMany({
        where: (u, { inArray }) =>
          inArray(u.id, validatedData.organizerUserIds),
        columns: { email: true, name: true },
      });

      for (const o of organizers) {
        if (!o.email || !o.name) continue;
        try {
          await sendOrganizerAssignedEmail({
            to: o.email,
            recipientName: o.name,
            city: validatedData.city,
            startDate: startDateStr!,
            endDate: endDateStr!,
          });
        } catch (err) {
          log.error("calendar.organizer_email_failed", { error: err });
        }
      }
    } catch (err) {
      log.error("calendar.organizer_emails_fetch_failed", { error: err });
    }

    updateTag("competitions");
    updateTag("competition-public-status-counts");
    updateTag("competition-status-internal-counts");
    updateTag("competition-state-counts");
    updateTag("competition-delegates-counts");
    revalidatePath("/panel/competencias");
    revalidatePath("/panel");
    revalidatePath("/");

    let message = "Competencia creada exitosamente";

    if (validatedData.assignBoard && newCompetitionId) {
      const assignResult = await assignBoardToCompetitionById(
        newCompetitionId,
        validatedData.isChampionship ? "championship" : "competition",
        validatedData.boardsToolsBeta ?? false,
      );
      if (assignResult.error) {
        message = `Competencia creada, pero no se pudo asignar el tablero: ${assignResult.error}`;
      } else {
        message = "Competencia y tablero creados exitosamente";
        if (announcedSocial) {
          await moveCompetitionCardToList(db, {
            competitionId: newCompetitionId,
            titles: [SOCIAL_PUBLISH_CARD_TITLE],
            listTitle: APPROVED_LIST_TITLE,
            actorId: session.user.id,
          });
        }
      }
    }

    if (announcedSocial && newCompetitionId) {
      const sync = await syncAnnouncedCompetitionFromWcaBestEffort({
        competitionId: newCompetitionId,
        actorId: session.user.id,
        wcaCompetitionUrl: announcedSocial.wcaCompetitionUrl,
      });
      if (!sync.ok) {
        message = `${message}. Aviso: no se sincronizaron los datos desde la WCA.`;
      }
      await refreshTorneoDeRubikCoverBestEffort();
    }

    return {
      success: true,
      message,
      competitionId: newCompetitionId,
    };
  } catch (error) {
    log.error("calendar.create_competition_failed", { error });
    return {
      success: false,
      message: getErrorMessage(error),
    };
  }
}
