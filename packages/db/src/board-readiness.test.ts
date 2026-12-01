import { describe, expect, it } from "vitest";

import {
  COMPETITION_BOARD_TEMPLATE,
  ORGANIZER_DUTIES_CARD_TITLE,
  VENUE_PERMISSION_CARD_TITLE,
} from "./data/ams-board-template";
import { CHAMPIONSHIP_BOARD_TEMPLATE } from "./data/ams-championship-template";
import {
  APPROVED_LIST_TITLE,
  HECHO_LIST_TITLE,
  ORGANIZER_DUTIES_CARD_TITLE as DUTIES_TITLE_EXPORT,
  PRE_VENUE_CONFIRM_COPY,
  RESOURCES_LIST_TITLE,
  cardPhase,
  isListTitle,
  normalizeListTitle,
  resolvePreVenueConfirmStage,
} from "./board-readiness-labels";

describe("list title helpers", () => {
  it("normalizes titles", () => {
    expect(normalizeListTitle("  Hecho ")).toBe("hecho");
  });

  it("matches template list titles", () => {
    expect(isListTitle("hecho", HECHO_LIST_TITLE)).toBe(true);
    expect(isListTitle("Aprobado", APPROVED_LIST_TITLE)).toBe(true);
    expect(isListTitle("Recursos", RESOURCES_LIST_TITLE)).toBe(true);
    expect(isListTitle("Por Hacer", HECHO_LIST_TITLE)).toBe(false);
  });
});

describe("cardPhase", () => {
  it("counts during-competition cards as post-celebration", () => {
    expect(cardPhase(["#5e4db2"])).toBe("post_celebrate");
    expect(cardPhase(["#5e4db2", "#9f8fef"])).toBe("post_celebrate");
  });
});

describe("venue permission card", () => {
  it("is present in both board templates under a stable title", () => {
    expect(
      COMPETITION_BOARD_TEMPLATE.cards.some(
        (card) => card.title === VENUE_PERMISSION_CARD_TITLE,
      ),
    ).toBe(true);
    expect(
      CHAMPIONSHIP_BOARD_TEMPLATE.cards.some(
        (card) => card.title === VENUE_PERMISSION_CARD_TITLE,
      ),
    ).toBe(true);
    expect(isListTitle("permiso de sede", VENUE_PERMISSION_CARD_TITLE)).toBe(
      true,
    );
  });
});

describe("organizer duties card", () => {
  it("is present in both templates and re-exported for readiness", () => {
    expect(DUTIES_TITLE_EXPORT).toBe(ORGANIZER_DUTIES_CARD_TITLE);
    expect(
      COMPETITION_BOARD_TEMPLATE.cards.some(
        (card) => card.title === ORGANIZER_DUTIES_CARD_TITLE,
      ),
    ).toBe(true);
    expect(
      CHAMPIONSHIP_BOARD_TEMPLATE.cards.some(
        (card) => card.title === ORGANIZER_DUTIES_CARD_TITLE,
      ),
    ).toBe(true);
  });
});

describe("resolvePreVenueConfirmStage", () => {
  it("requires Responsabilidades before Permiso de sede", () => {
    expect(
      resolvePreVenueConfirmStage({
        hasDutiesCard: true,
        dutiesReady: false,
        hasVenueCard: true,
        venueReady: false,
      }),
    ).toBe("duties_pending");
    expect(PRE_VENUE_CONFIRM_COPY.duties_pending.label).toBe(
      "Responsabilidades pendientes",
    );
    expect(PRE_VENUE_CONFIRM_COPY.duties_pending.readyToApply).toBe(false);
  });

  it("shows Permiso de sede after duties are approved", () => {
    expect(
      resolvePreVenueConfirmStage({
        hasDutiesCard: true,
        dutiesReady: true,
        hasVenueCard: true,
        venueReady: false,
      }),
    ).toBe("venue_pending");
  });

  it("is ready to confirm venue when duties and permiso are approved", () => {
    expect(
      resolvePreVenueConfirmStage({
        hasDutiesCard: true,
        dutiesReady: true,
        hasVenueCard: true,
        venueReady: true,
      }),
    ).toBe("venue_ready");
    expect(PRE_VENUE_CONFIRM_COPY.venue_ready.readyToApply).toBe(true);
  });

  it("skips duties when the card is absent", () => {
    expect(
      resolvePreVenueConfirmStage({
        hasDutiesCard: false,
        dutiesReady: true,
        hasVenueCard: true,
        venueReady: false,
      }),
    ).toBe("venue_pending");
  });
});

describe.each([COMPETITION_BOARD_TEMPLATE, CHAMPIONSHIP_BOARD_TEMPLATE])(
  "$key template",
  (template) => {
    const colorByKey = new Map(template.labels.map((l) => [l.key, l.color]));
    const phaseByLabelKey: Record<string, string> = {
      pre_announce: "pre_announce",
      pre_organization: "pre_announce",
      post_announce: "post_announce",
      post_celebrate: "post_celebrate",
      during_competition: "post_celebrate",
      resources: "resources",
    };
    const phasePrecedence = [
      "resources",
      "post_celebrate",
      "post_announce",
      "pre_announce",
    ];

    it("has unique card titles and known lists and labels", () => {
      const titles = template.cards.map((card) => card.title);
      expect(new Set(titles).size).toBe(titles.length);
      for (const card of template.cards) {
        expect(template.lists).toContain(card.list);
        for (const key of card.labels) expect(colorByKey.has(key)).toBe(true);
      }
    });

    it("puts every card in the phase of its phase label", () => {
      for (const card of template.cards) {
        const phases = card.labels
          .map((key) => phaseByLabelKey[key])
          .filter(Boolean);
        expect(phases.length, card.title).toBeGreaterThan(0);
        const expected = phasePrecedence.find((phase) =>
          phases.includes(phase),
        );
        const colors = card.labels.map((key) => colorByKey.get(key)!);
        expect(cardPhase(colors), card.title).toBe(expected);
      }
    });
  },
);
