import { VENUE_PERMISSION_CARD_TITLE } from "@workspace/db/data/ams-board-template";

export function isVenuePermissionCard(title: string) {
  return title.trim() === VENUE_PERMISSION_CARD_TITLE;
}
