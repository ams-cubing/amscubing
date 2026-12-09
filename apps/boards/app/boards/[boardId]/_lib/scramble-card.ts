import { SCRAMBLE_GENERATION_CARD_TITLE } from "@workspace/db/data/ams-board-template";

export function isScrambleGenerationCard(title: string) {
  return title.trim() === SCRAMBLE_GENERATION_CARD_TITLE;
}
