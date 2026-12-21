"use client";

import * as React from "react";
import { MessageSquare } from "lucide-react";

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/avatar";
import { Button } from "@workspace/ui/components/button";
import {
  Timeline,
  TimelineConnector,
  TimelineContent,
  TimelineDescription,
  TimelineDot,
  TimelineItem,
  TimelineTime,
} from "@workspace/ui/components/timeline";

import { formatCommentTime, initials } from "../../_lib/card-format";
import type { BoardCard } from "../../_lib/types";
import type { TeamPerson } from "../../_lib/team";
import { CommentBody } from "./comment-body";
import { MentionTextarea } from "./mention-textarea";

type TimelineComment = {
  kind: "comment";
  id: string;
  at: Date;
  comment: BoardCard["comments"][number];
};

type TimelineActivity = {
  kind: "activity";
  id: string;
  at: Date;
  activity: BoardCard["activities"][number];
};

type TimelineEntry = TimelineComment | TimelineActivity;

function activityCopy(
  activity: BoardCard["activities"][number],
): string {
  const actorName = activity.actor?.name?.trim() || "Sistema";
  const details = (activity.details ?? {}) as Record<string, unknown>;
  switch (activity.action) {
    case "moved_list": {
      const from =
        typeof details.fromListTitle === "string"
          ? details.fromListTitle
          : "?";
      const to =
        typeof details.toListTitle === "string" ? details.toListTitle : "?";
      return `${actorName} movió esta tarjeta de ${from} a ${to}`;
    }
    case "member_assigned": {
      const userName =
        typeof details.userName === "string" && details.userName.trim()
          ? details.userName
          : "alguien";
      return `${actorName} asignó a ${userName}`;
    }
    case "member_unassigned": {
      const userName =
        typeof details.userName === "string" && details.userName.trim()
          ? details.userName
          : "alguien";
      return `${actorName} quitó a ${userName}`;
    }
    case "checklist_item_toggled": {
      const title =
        typeof details.title === "string" && details.title.trim()
          ? details.title
          : "un ítem";
      return details.done
        ? `${actorName} marcó «${title}»`
        : `${actorName} desmarcó «${title}»`;
    }
    case "card_created":
      return `${actorName} creó esta tarjeta`;
    case "card_archived":
      return `${actorName} archivó esta tarjeta`;
    case "card_unarchived":
      return `${actorName} desarchivó esta tarjeta`;
    case "card_updated": {
      if (typeof details.summary === "string" && details.summary.trim()) {
        return `${actorName} ${details.summary.trim()}`;
      }
      const fields = Array.isArray(details.fields)
        ? details.fields.filter((f): f is string => typeof f === "string")
        : [];
      if (fields.includes("title") && fields.includes("description")) {
        return `${actorName} actualizó el título y la descripción`;
      }
      if (fields.includes("title")) {
        return `${actorName} actualizó el título`;
      }
      if (fields.includes("description")) {
        return `${actorName} actualizó la descripción`;
      }
      if (fields.includes("dueDate")) {
        return `${actorName} actualizó la fecha límite`;
      }
      return `${actorName} actualizó la tarjeta`;
    }
    default:
      return `${actorName} realizó un cambio`;
  }
}

export function CardCommentsSection({
  card,
  team,
  currentUserId,
  commentBody,
  pending,
  onCommentBodyChange,
  onDelete,
  onEdit,
  onAdd,
}: {
  card: BoardCard;
  team: TeamPerson[];
  currentUserId?: string | null;
  commentBody: string;
  pending: boolean;
  onCommentBodyChange: (value: string) => void;
  onDelete: (commentId: number) => void;
  onEdit: (commentId: number, body: string) => void;
  onAdd: () => void;
}) {
  const [editingId, setEditingId] = React.useState<number | null>(null);
  const [editBody, setEditBody] = React.useState("");

  const timeline = React.useMemo(() => {
    const items: TimelineEntry[] = [
      ...card.comments.map(
        (comment): TimelineComment => ({
          kind: "comment",
          id: `comment-${comment.id}`,
          at: new Date(comment.createdAt),
          comment,
        }),
      ),
      ...(card.activities ?? []).map(
        (activity): TimelineActivity => ({
          kind: "activity",
          id: `activity-${activity.id}`,
          at: new Date(activity.createdAt),
          activity,
        }),
      ),
    ];
    items.sort((a, b) => a.at.getTime() - b.at.getTime());
    return items;
  }, [card.activities, card.comments]);

  return (
    <div className="flex min-h-0 min-w-0 flex-col border-t bg-muted/20 lg:h-full lg:overflow-hidden lg:border-t-0 lg:border-l">
      <div className="flex shrink-0 items-center gap-2 border-b px-4 py-3">
        <MessageSquare className="size-4 shrink-0" />
        <h3 className="min-w-0 text-sm font-medium">Comentarios y actividad</h3>
      </div>
      <div className="min-w-0 space-y-4 px-4 py-4 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        {timeline.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aún no hay comentarios ni actividad.
          </p>
        ) : (
          <Timeline className="gap-0 [--timeline-dot-size:2rem]">
          {timeline.map((item) => {
            if (item.kind === "activity") {
              return (
                <TimelineItem key={item.id} className="min-w-0 pb-4">
                  <TimelineDot className="border-0">
                    <Avatar className="size-8 shrink-0">
                      <AvatarImage
                        src={item.activity.actor?.image || undefined}
                        alt={item.activity.actor?.name || "Sistema"}
                      />
                      <AvatarFallback>
                        {initials(item.activity.actor?.name || "?")}
                      </AvatarFallback>
                    </Avatar>
                  </TimelineDot>
                  <TimelineConnector />
                  <TimelineContent className="min-w-0 space-y-0.5">
                    <TimelineDescription>
                      {activityCopy(item.activity)}
                    </TimelineDescription>
                    <TimelineTime
                      dateTime={new Date(item.activity.createdAt).toISOString()}
                      className="block"
                    >
                      {formatCommentTime(item.activity.createdAt)}
                    </TimelineTime>
                  </TimelineContent>
                </TimelineItem>
              );
            }

            const comment = item.comment;
            const canEdit = currentUserId === comment.author.id;
            const editing = editingId === comment.id;
            return (
              <TimelineItem key={item.id} className="min-w-0 pb-4">
                <TimelineDot className="border-0">
                  <Avatar className="size-8 shrink-0">
                    <AvatarImage
                      src={comment.author.image || undefined}
                      alt={comment.author.name}
                    />
                    <AvatarFallback>
                      {initials(comment.author.name)}
                    </AvatarFallback>
                  </Avatar>
                </TimelineDot>
                <TimelineConnector />
                <TimelineContent className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="min-w-0 wrap-break-word text-sm font-medium">
                      {comment.author.name}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {formatCommentTime(comment.createdAt)}
                      {comment.editedAt ? " · editado" : ""}
                    </span>
                  </div>
                  {editing ? (
                    <div className="space-y-2">
                      <MentionTextarea
                        value={editBody}
                        team={team}
                        disabled={pending}
                        onChange={setEditBody}
                      />
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={pending || !editBody.trim()}
                          onClick={() => {
                            if (!editBody.trim()) return;
                            onEdit(comment.id, editBody);
                            setEditingId(null);
                            setEditBody("");
                          }}
                        >
                          Guardar
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={pending}
                          onClick={() => {
                            setEditingId(null);
                            setEditBody("");
                          }}
                        >
                          Cancelar
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <CommentBody body={comment.body} team={team} />
                      <div className="flex flex-wrap gap-1">
                        {canEdit ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs text-muted-foreground"
                            disabled={pending}
                            onClick={() => {
                              setEditingId(comment.id);
                              setEditBody(comment.body);
                            }}
                          >
                            Editar
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs text-muted-foreground"
                          onClick={() => onDelete(comment.id)}
                        >
                          Eliminar
                        </Button>
                      </div>
                    </>
                  )}
                </TimelineContent>
              </TimelineItem>
            );
          })}
          </Timeline>
        )}
      </div>
      <form
        className="flex shrink-0 flex-col gap-2 border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
        onSubmit={(e) => {
          e.preventDefault();
          if (!commentBody.trim()) return;
          onAdd();
        }}
      >
        <MentionTextarea
          value={commentBody}
          team={team}
          disabled={pending}
          onChange={onCommentBodyChange}
        />
        <Button
          type="submit"
          size="sm"
          className="w-full sm:w-auto sm:self-start"
          disabled={pending || !commentBody.trim()}
        >
          Comentar
        </Button>
      </form>
    </div>
  );
}
