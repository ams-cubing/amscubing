import { describe, expect, it } from "vitest";

import {
  competedCompetitorRecipientsFromWcif,
  competitorRecipientsFromWcif,
} from "./wca-authenticated-wcif";

describe("competitorRecipientsFromWcif", () => {
  it("keeps accepted competing people with deliverable email", () => {
    const recipients = competitorRecipientsFromWcif([
      {
        name: "Ana",
        email: "ana@example.com",
        registration: { status: "accepted", isCompeting: true },
      },
      {
        name: "Bob",
        email: "bob@example.com",
        registration: { status: "accepted" },
      },
      {
        name: "Skip",
        email: "skip@example.com",
        registration: { status: "accepted", isCompeting: false },
      },
      {
        name: "Pending",
        email: "pending@example.com",
        registration: { status: "pending", isCompeting: true },
      },
      {
        name: "Stub",
        email: "2016TEST01@ams.placeholder",
        registration: { status: "accepted", isCompeting: true },
      },
      {
        name: "Typo",
        email: "juanramonsanchezramirez@gmail",
        registration: { status: "accepted", isCompeting: true },
      },
      {
        name: "Dup",
        email: "ANA@example.com",
        registration: { status: "accepted", isCompeting: true },
      },
    ]);

    expect(recipients).toEqual([
      { name: "Ana", email: "ana@example.com" },
      { name: "Bob", email: "bob@example.com" },
    ]);
  });
});

describe("competedCompetitorRecipientsFromWcif", () => {
  const persons = [
    {
      name: "Ana",
      email: "ana@example.com",
      registrantId: 1,
      registration: { status: "accepted", isCompeting: true },
    },
    {
      name: "Bob",
      email: "bob@example.com",
      registrantId: 2,
      registration: { status: "accepted" },
    },
    {
      name: "No show",
      email: "noshow@example.com",
      registrantId: 3,
      registration: { status: "accepted", isCompeting: true },
    },
  ];

  it("returns no recipients when WCIF has no results yet", () => {
    expect(competedCompetitorRecipientsFromWcif(persons, null)).toEqual({
      recipients: [],
      hasResults: false,
    });
  });

  it("keeps only accepted competitors present in results", () => {
    expect(
      competedCompetitorRecipientsFromWcif(persons, new Set([1, 2])),
    ).toEqual({
      recipients: [
        { name: "Ana", email: "ana@example.com" },
        { name: "Bob", email: "bob@example.com" },
      ],
      hasResults: true,
    });
  });
});
