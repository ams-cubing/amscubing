import { CUSTOM_EMAIL_CARD_TITLE } from "@workspace/db/data/ams-board-template";

export function isCustomEmailCard(title: string) {
  return title.trim() === CUSTOM_EMAIL_CARD_TITLE;
}
