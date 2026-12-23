"use client";

import {
  ExternalLink,
  LayoutDashboard,
  LoaderCircle,
  Replace,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import {
  BOARD_TEMPLATE_KEYS,
  BOARD_TEMPLATE_LABELS,
  type BoardTemplateKey,
} from "@workspace/db/data/board-templates";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import { Label } from "@workspace/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";

import { getBoardsUrl } from "@/lib/urls";

import {
  assignBoardToCompetition,
  setCompetitionBoardsToolsBeta,
  switchCompetitionBoardTemplate,
} from "../_actions/assign-board";

export type BoardTemplateState = {
  templateKey: BoardTemplateKey | null;
  boardsToolsBeta: boolean;
  hasActivity: boolean;
};

export function BoardAssignControls({
  competitionId,
  boardId,
  isChampionship,
  boardState,
  embedded = false,
}: {
  competitionId: number;
  boardId: number | null;
  isChampionship: boolean;
  boardState: BoardTemplateState | null;
  embedded?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const expectedTemplate: BoardTemplateKey = isChampionship
    ? "championship"
    : "competition";
  const [chosenTemplate, setTemplateKey] = useState<BoardTemplateKey | null>(
    null,
  );
  const [createWithToolsBeta, setCreateWithToolsBeta] = useState(false);
  const templateKey = chosenTemplate ?? expectedTemplate;
  const boardsUrl = getBoardsUrl();

  const currentTemplate = boardState?.templateKey ?? null;
  const canSwitch = Boolean(boardId && boardState && !boardState.hasActivity);
  const mismatch = Boolean(boardId && currentTemplate !== expectedTemplate);
  const toolsBetaEnabled = boardState?.boardsToolsBeta ?? false;

  const templateSelect = (
    <Select
      value={templateKey}
      disabled={pending}
      onValueChange={(value) => setTemplateKey(value as BoardTemplateKey)}
    >
      <SelectTrigger aria-label="Plantilla">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {BOARD_TEMPLATE_KEYS.map((key) => (
          <SelectItem key={key} value={key}>
            {BOARD_TEMPLATE_LABELS[key]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  function run(
    action: () => Promise<{ error?: string; boardId?: number }>,
    success: string,
  ) {
    startTransition(async () => {
      const result = await action();
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(success);
      router.refresh();
    });
  }

  return (
    <div className={embedded ? "space-y-3" : "space-y-2 rounded-lg border p-4"}>
      {!embedded && <div className="text-sm font-medium">Tablero AMS</div>}
      <p className="text-sm text-muted-foreground">
        {boardId
          ? `Plantilla: ${currentTemplate ? BOARD_TEMPLATE_LABELS[currentTemplate] : "personalizada"}.`
          : "Asigna un tablero clonado de una plantilla AMS para organizadores."}
        {mismatch &&
          ` La competencia es ${isChampionship ? "un campeonato" : "una competencia normal"}.`}
      </p>
      <div className="flex flex-wrap gap-2">
        {boardId ? (
          <>
            <Button asChild>
              <a
                href={`${boardsUrl}/boards/${boardId}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink className="size-4" />
                Abrir tablero
              </a>
            </Button>
            {canSwitch && (
              <>
                {templateSelect}
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending || templateKey === currentTemplate}
                  onClick={() =>
                    run(
                      () =>
                        switchCompetitionBoardTemplate(
                          competitionId,
                          templateKey,
                        ),
                      "Plantilla del tablero cambiada",
                    )
                  }
                >
                  {pending ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : (
                    <Replace className="size-4" />
                  )}
                  Cambiar plantilla
                </Button>
              </>
            )}
          </>
        ) : (
          <>
            {templateSelect}
            <Button
              type="button"
              disabled={pending}
              onClick={() =>
                run(
                  () =>
                    assignBoardToCompetition(
                      competitionId,
                      templateKey,
                      createWithToolsBeta,
                    ),
                  "Tablero asignado",
                )
              }
            >
              {pending ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <LayoutDashboard className="size-4" />
              )}
              Asignar tablero
            </Button>
          </>
        )}
      </div>
      {!boardId && (
        <div className="flex items-start gap-3 pt-1">
          <Checkbox
            id={`boards-tools-beta-${competitionId}`}
            checked={createWithToolsBeta}
            disabled={pending}
            onCheckedChange={(checked) =>
              setCreateWithToolsBeta(checked === true)
            }
          />
          <div className="space-y-1 leading-none">
            <Label htmlFor={`boards-tools-beta-${competitionId}`}>
              Activar herramientas nuevas del tablero (beta)
            </Label>
            <p className="text-xs text-muted-foreground">
              Presupuesto, categorías/horario, detalles, staff y correos
              informativo/final en el tablero; costos y correo personalizado en
              el panel.
            </p>
          </div>
        </div>
      )}
      {boardId && (
        <div className="flex items-start gap-3 pt-1">
          <Checkbox
            id={`boards-tools-beta-toggle-${competitionId}`}
            checked={toolsBetaEnabled}
            disabled={pending}
            onCheckedChange={(checked) =>
              run(
                () =>
                  setCompetitionBoardsToolsBeta(
                    competitionId,
                    checked === true,
                  ),
                checked === true
                  ? "Herramientas nuevas del tablero activadas"
                  : "Herramientas nuevas del tablero desactivadas",
              )
            }
          />
          <div className="space-y-1 leading-none">
            <Label htmlFor={`boards-tools-beta-toggle-${competitionId}`}>
              Herramientas nuevas del tablero (beta)
            </Label>
            <p className="text-xs text-muted-foreground">
              Presupuesto, categorías/horario, detalles, staff y correos
              informativo/final en el tablero; costos y correo personalizado en
              el panel.
            </p>
          </div>
        </div>
      )}
      {boardId && boardState?.hasActivity && mismatch && (
        <p className="text-xs text-muted-foreground">
          El tablero ya tiene actividad, así que su plantilla no se puede
          cambiar.
        </p>
      )}
    </div>
  );
}
