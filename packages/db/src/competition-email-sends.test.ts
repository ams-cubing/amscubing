import { describe, expect, it, vi } from "vitest";

vi.mock("./index", () => ({ db: {} }));

import {
  COMPETITION_EMAIL_SEND_LIST_COLUMNS,
  competitionEmailSendStatusFromBatch,
  getCompetitionEmailSend,
  listCompetitionEmailSends,
  recipientsAfterBatchSend,
  recordCompetitionEmailSend,
} from "./competition-email-sends";

const recipients = [
  { name: "Ana", email: "ana@example.com" },
  { name: "Luis", email: "luis@example.com" },
  { name: "Mia", email: "mia@example.com" },
];

describe("recipientsAfterBatchSend", () => {
  it("marks the first sentCount recipients as delivered", () => {
    expect(recipientsAfterBatchSend(recipients, 2)).toEqual([
      { name: "Ana", email: "ana@example.com", status: "sent" },
      { name: "Luis", email: "luis@example.com", status: "sent" },
      { name: "Mia", email: "mia@example.com", status: "failed" },
    ]);
  });
});

describe("competitionEmailSendStatusFromBatch", () => {
  it("records simulated, full, and partial sends", () => {
    expect(
      competitionEmailSendStatusFromBatch({
        ok: true,
        sent: 3,
        simulated: true,
      }),
    ).toBe("simulated");
    expect(competitionEmailSendStatusFromBatch({ ok: true, sent: 3 })).toBe(
      "sent",
    );
    expect(competitionEmailSendStatusFromBatch({ ok: false, sent: 1 })).toBe(
      "partial",
    );
    expect(
      competitionEmailSendStatusFromBatch({ ok: false, sent: 0 }),
    ).toBeNull();
  });
});

describe("COMPETITION_EMAIL_SEND_LIST_COLUMNS", () => {
  it("omits html from list queries", () => {
    expect(COMPETITION_EMAIL_SEND_LIST_COLUMNS).not.toHaveProperty("html");
    expect(COMPETITION_EMAIL_SEND_LIST_COLUMNS.subject).toBeTruthy();
  });
});

describe("recordCompetitionEmailSend", () => {
  it("inserts the send and recipient rows", async () => {
    const inserted: { table: string; values: unknown }[] = [];
    const tx = {
      insert: (table: { _: { name?: string } } | unknown) => ({
        values: (values: unknown) => {
          inserted.push({
            table: String(
              (table as { [key: string]: unknown })?.constructor?.name ??
                "table",
            ),
            values,
          });
          return {
            returning: async () => [{ id: 41 }],
          };
        },
      }),
    };
    const db = {
      transaction: async (fn: (handle: typeof tx) => Promise<number>) => fn(tx),
    };

    const id = await recordCompetitionEmailSend(db as never, {
      competitionId: 7,
      kind: "informative",
      channel: "resend",
      status: "partial",
      subject: "Aviso",
      html: "<p>Hola</p>",
      replyTo: "delegado@example.com",
      sentByUserId: "user-1",
      recipients: recipientsAfterBatchSend(recipients, 2),
    });

    expect(id).toBe(41);
    expect(inserted).toHaveLength(2);
    expect(inserted[0]?.values).toMatchObject({
      competitionId: 7,
      kind: "informative",
      status: "partial",
      html: "<p>Hola</p>",
      recipientCount: 2,
      attemptedCount: 3,
    });
    expect(inserted[1]?.values).toEqual([
      {
        sendId: 41,
        name: "Ana",
        email: "ana@example.com",
        status: "sent",
      },
      {
        sendId: 41,
        name: "Luis",
        email: "luis@example.com",
        status: "sent",
      },
      {
        sendId: 41,
        name: "Mia",
        email: "mia@example.com",
        status: "failed",
      },
    ]);
  });
});

function chain(result: unknown) {
  const api: Record<string, unknown> = {};
  const next = () => api;
  api.from = next;
  api.leftJoin = next;
  api.where = next;
  api.orderBy = next;
  api.limit = async () => result;
  api.then = undefined;
  return api;
}

describe("listCompetitionEmailSends", () => {
  it("returns list rows without html", async () => {
    const rows = [
      {
        id: 1,
        competitionId: 7,
        kind: "final",
        channel: "manual",
        status: "sent",
        subject: "Gracias",
        replyTo: null,
        sentByUserId: "user-1",
        sentAt: new Date("2026-12-01T18:00:00Z"),
        recipientCount: 10,
        attemptedCount: 10,
        sentByName: "Leo",
      },
    ];
    const db = {
      select: (columns: Record<string, unknown>) => {
        expect(columns).not.toHaveProperty("html");
        return chain(rows);
      },
    };

    const listed = await listCompetitionEmailSends(db as never, {
      competitionId: 7,
      kind: "final",
    });
    expect(listed).toHaveLength(1);
    expect(listed[0]).not.toHaveProperty("html");
    expect(listed[0]?.sentByName).toBe("Leo");
  });
});

describe("getCompetitionEmailSend", () => {
  it("returns html and recipients for one send", async () => {
    const sendRow = {
      id: 9,
      competitionId: 7,
      kind: "custom",
      channel: "resend",
      status: "sent",
      subject: "Aviso",
      replyTo: "d@example.com",
      sentByUserId: "user-1",
      sentAt: new Date("2026-12-02T18:00:00Z"),
      recipientCount: 1,
      attemptedCount: 1,
      html: "<p>Cuerpo</p>",
      sentByName: "Leo",
    };
    let calls = 0;
    const db = {
      select: (columns: Record<string, unknown>) => {
        calls += 1;
        if (calls === 1) {
          expect(columns).toHaveProperty("html");
          return chain([sendRow]);
        }
        return {
          from: () => ({
            where: () => ({
              orderBy: async () => [
                { name: "Ana", email: "ana@example.com", status: "sent" },
              ],
            }),
          }),
        };
      },
    };

    const detail = await getCompetitionEmailSend(db as never, {
      competitionId: 7,
      sendId: 9,
    });
    expect(detail?.html).toBe("<p>Cuerpo</p>");
    expect(detail?.recipients).toEqual([
      { name: "Ana", email: "ana@example.com", status: "sent" },
    ]);
  });
});
