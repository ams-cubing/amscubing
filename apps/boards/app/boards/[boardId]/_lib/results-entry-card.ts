import { RESULTS_ENTRY_CARD_TITLE } from "@workspace/db/data/ams-board-template";
import { CHAMPIONSHIP_RESULTS_ENTRY_CARD_TITLE } from "@workspace/db/data/ams-championship-template";

const RESULTS_ENTRY_TITLES = new Set([
  RESULTS_ENTRY_CARD_TITLE,
  CHAMPIONSHIP_RESULTS_ENTRY_CARD_TITLE,
]);

export function isResultsEntryCard(title: string) {
  return RESULTS_ENTRY_TITLES.has(title.trim());
}
