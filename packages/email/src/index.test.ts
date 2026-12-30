import { describe, expect, it } from "vitest";

import {
  AMS_EMAIL,
  boardNotificationEmail,
  competitionBudgetSummaryTableHtml,
  competitionCubingMexicoAssignmentsUrl,
  competitionCubingMexicoLiveUrl,
  competitionGroupsUrl,
  competitionIlrUrl,
  competitionInformativeMarkdownBody,
  competitionInformativeSubject,
  competitionScheduleUrl,
  competitionStatusChangedEmail,
  competitionTeamEmailFooterHtml,
  competitionThankYouEmail,
  competitionThankYouSubject,
  dateRequestDeclinedOrganizerEmail,
  delegateAssignedEmail,
  delegateRemovedEmail,
  formatUltimatumSubject,
  isDeliverableEmail,
  markdownEmailBodyToHtml,
  mergeInformativeEmailOptionalFields,
  organizerAssignedEmail,
  organizerRemovedEmail,
  sendEmail,
  ultimatumEmail,
} from "./index";

describe("isDeliverableEmail", () => {
  it("rejects placeholder addresses", () => {
    expect(isDeliverableEmail("2020TEST01@ams.placeholder")).toBe(false);
  });

  it("rejects WCA typos without a dotted domain", () => {
    expect(isDeliverableEmail("juanramonsanchezramirez@gmail")).toBe(false);
    expect(isDeliverableEmail("user@hotmail")).toBe(false);
  });

  it("rejects empty, whitespace, and display-name forms", () => {
    expect(isDeliverableEmail("")).toBe(false);
    expect(isDeliverableEmail("   ")).toBe(false);
    expect(isDeliverableEmail("user name@example.com")).toBe(false);
    expect(isDeliverableEmail("Name <user@example.com>")).toBe(false);
    expect(isDeliverableEmail("a@b,c@d.com")).toBe(false);
  });

  it("accepts real addresses", () => {
    expect(isDeliverableEmail("user@example.com")).toBe(true);
    expect(isDeliverableEmail("  Ana.R+tag@Gmail.com  ")).toBe(true);
  });
});

describe("email brand layout", () => {
  it("wraps calendar templates with AMS chrome and CTA button", () => {
    const html = delegateAssignedEmail({
      recipientName: "Ana",
      city: "CDMX",
      startDate: "2026-01-01",
      endDate: "2026-01-02",
      panelUrl: "https://example.com/panel",
    });

    expect(html).toContain(AMS_EMAIL.navy);
    expect(html).toContain(AMS_EMAIL.red);
    expect(html).toContain(AMS_EMAIL.green);
    expect(html).toContain(AMS_EMAIL.logoUrl);
    expect(html).toContain(">AMS</span>");
    expect(html).toContain("Asociación Mexicana de Speedcubing");
    expect(html).toContain('href="https://example.com/panel"');
    expect(html).toContain(`background-color:${AMS_EMAIL.green}`);
    expect(html).toContain("Revisa el panel de competencias para más detalles");
  });

  it("wraps board notifications with title, competition, and CTA", () => {
    const html = boardNotificationEmail({
      recipientName: "Leo",
      title: "Nueva actividad",
      bodyHtml: "<p>Hay un comentario nuevo.</p>",
      ctaLabel: "Ver tablero",
      ctaHref: "https://example.com/board",
      competitionName: "UPEN Open <2026>",
    });

    expect(html).toContain(AMS_EMAIL.navy);
    expect(html).toContain(AMS_EMAIL.logoUrl);
    expect(html).toContain("Nueva actividad");
    expect(html).toContain("Competencia: <strong>UPEN Open &lt;2026&gt;</strong>");
    expect(html).toContain("Hay un comentario nuevo.");
    expect(html).toContain('href="https://example.com/board"');
    expect(html).toContain("Ver tablero");
    expect(html).toContain(`background-color:${AMS_EMAIL.green}`);
  });
});

describe("email templates escape HTML", () => {
  it("escapes delegate assigned template", () => {
    const html = delegateAssignedEmail({
      recipientName: "<script>",
      city: "CDMX &",
      startDate: "2026-01-01",
      endDate: "2026-01-02",
      panelUrl: "https://example.com/?q=1",
    });

    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("CDMX &amp;");
  });

  it("escapes delegate removed template", () => {
    const html = delegateRemovedEmail({
      recipientName: "A<b>",
      city: "City",
      startDate: "2026-01-01",
      endDate: "2026-01-02",
      panelUrl: "https://example.com",
    });

    expect(html).toContain("A&lt;b&gt;");
  });

  it("escapes ultimatum message and competition name", () => {
    expect(formatUltimatumSubject("UPEN Open 2026")).toBe(
      "Ultimátum enviado: UPEN Open 2026",
    );
    expect(formatUltimatumSubject(null)).toBe(
      "Ultimátum enviado para tu competencia",
    );

    const html = ultimatumEmail({
      deadline: new Date("2026-06-15"),
      message: 'Use "quotes" & symbols',
      competitionName: "León & <Open>",
    });

    expect(html).toContain("&quot;quotes&quot;");
    expect(html).toContain("&amp; symbols");
    expect(html).toContain("León &amp; &lt;Open&gt;");
  });

  it("escapes organizer assigned template", () => {
    const html = organizerAssignedEmail({
      recipientName: "<script>",
      city: "CDMX &",
      startDate: "2026-01-01",
      endDate: "2026-01-02",
      myCompetitionsUrl: "https://example.com/?q=1",
    });

    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("CDMX &amp;");
  });

  it("escapes organizer removed template", () => {
    const html = organizerRemovedEmail({
      recipientName: "A<b>",
      city: "City",
      startDate: "2026-01-01",
      endDate: "2026-01-02",
      myCompetitionsUrl: "https://example.com",
    });

    expect(html).toContain("A&lt;b&gt;");
  });

  it("escapes competition status changed template", () => {
    const html = competitionStatusChangedEmail({
      recipientName: "Ana",
      city: "León & Co",
      statusLabel: 'Anunciada "ya"',
      myCompetitionsUrl: "https://example.com",
    });

    expect(html).toContain("León &amp; Co");
    expect(html).toContain("Anunciada &quot;ya&quot;");
  });

  it("includes and escapes the decline reason for the organizer", () => {
    const html = dateRequestDeclinedOrganizerEmail({
      organizerName: "Org",
      city: "Puebla",
      startDate: "2027-02-06",
      endDate: "2027-02-07",
      nextDelegateName: null,
      reason: 'No puedo <script> ese fin & "más"',
      myCompetitionsUrl: "https://example.com/mis",
    });

    expect(html).toContain("Motivo del rechazo");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&amp;");
    expect(html).toContain("&quot;más&quot;");
  });
});

describe("sendEmail", () => {
  it("simulates send outside production", async () => {
    const result = await sendEmail({
      to: "user@example.com",
      subject: "Test",
      html: "<p>Hi</p>",
    });

    expect(result).toEqual({ ok: true, reason: "simulated" });
  });

  it("skips send when live and RESEND_API_KEY is unset", async () => {
    const originalKey = process.env.RESEND_API_KEY;
    const originalLive = process.env.AMS_LIVE_EXTERNAL;
    delete process.env.RESEND_API_KEY;
    process.env.AMS_LIVE_EXTERNAL = "1";

    try {
      const result = await sendEmail({
        to: "user@example.com",
        subject: "Test",
        html: "<p>Hi</p>",
      });

      expect(result).toEqual({ ok: false, reason: "missing_api_key" });
    } finally {
      if (originalKey) process.env.RESEND_API_KEY = originalKey;
      else delete process.env.RESEND_API_KEY;
      if (originalLive) process.env.AMS_LIVE_EXTERNAL = originalLive;
      else delete process.env.AMS_LIVE_EXTERNAL;
    }
  });
});

describe("competitionThankYouEmail", () => {
  it("builds subject, ILR link, and omits empty optional sections", () => {
    expect(
      competitionThankYouSubject({ competitionName: "UPEN Open 2026" }),
    ).toBe("UPEN Open 2026 – Agradecimiento y resultados del evento");
    expect(competitionIlrUrl("UPENOpen2026")).toBe(
      "https://www.worldcubeassociation.org/competitions/UPENOpen2026/live",
    );

    const html = competitionThankYouEmail({
      competitionName: "UPEN Open 2026",
      dateLabel: "20 de noviembre de 2026",
      placeLabel: "Pachuca, Hidalgo",
      wcaCompetitionUrl:
        "https://www.worldcubeassociation.org/competitions/UPENOpen2026",
      ilrUrl: competitionIlrUrl("UPENOpen2026"),
      sponsorNames: ["Patrocinador <X>"],
    });

    expect(html).toContain("UPEN Open 2026");
    expect(html).toContain("Patrocinador &lt;X&gt;");
    expect(html).toContain("/competitions/UPENOpen2026/live");
    expect(html).toContain("ILR");
    expect(html).not.toContain("live.worldcubeassociation.org");
    expect(html).not.toContain("Encuesta de calidad");
    expect(html).not.toContain("Reconocimientos digitales");
  });

  it("renders markdown and injects the budget table", () => {
    const table = competitionBudgetSummaryTableHtml({
      lines: [
        {
          kind: "income",
          label: "Inscripciones",
          expectedCents: 10000,
          actualCents: 12000,
        },
        {
          kind: "expense",
          label: "Sede",
          expectedCents: 5000,
          actualCents: 5000,
        },
      ],
      stage: "final",
      mxnPerUsd: 20,
    });
    const html = markdownEmailBodyToHtml(
      "## Hola\n\nVer [sitio](https://example.com/a)\n\n{{resumen_gastos}}",
      { budgetSummaryHtml: table },
    );
    expect(html).toContain('href="https://example.com/a"');
    expect(html).toContain("Inscripciones");
    expect(html).toContain("Remanente");
    expect(html).toContain("USD");
    expect(html).toContain("$6.00");
    expect(html).toContain("20.00 MXN/USD");
    expect(html).not.toContain("{{resumen_gastos}}");
  });

  it("strips fee-formula details from public concept labels", () => {
    const table = competitionBudgetSummaryTableHtml({
      lines: [
        {
          kind: "expense",
          label: "Cuota WCA (Band 2)",
          expectedCents: 1000,
          actualCents: 1000,
        },
        {
          kind: "expense",
          label: "Cuota AMS (máx. 5% / $10) (condonada)",
          expectedCents: 0,
          actualCents: 0,
        },
        {
          kind: "expense",
          label: "Comisión Stripe (3.6% + $3)",
          expectedCents: 500,
          actualCents: 500,
        },
      ],
      stage: "final",
      mxnPerUsd: 20,
    });

    expect(table).toContain("Cuota WCA");
    expect(table).toContain("Cuota AMS (condonada)");
    expect(table).toContain("Comisión Stripe");
    expect(table).not.toContain("Band 2");
    expect(table).not.toContain("máx. 5%");
    expect(table).not.toContain("3.6%");
  });

  it("totals expected amounts when actuals are missing and labels the stage", () => {
    const table = competitionBudgetSummaryTableHtml({
      lines: [
        {
          kind: "income",
          label: "Inscripciones",
          expectedCents: 800000,
          actualCents: null,
        },
        {
          kind: "expense",
          label: "Sede",
          expectedCents: 26700,
          actualCents: 30000,
        },
      ],
      stage: "plan",
      mxnPerUsd: 20,
    });

    expect(table).toContain("Costos previos a la competencia (presupuesto)");
    expect(table).toContain("$8,000.00");
    expect(table).toContain("$300.00");
    expect(table).toContain("$7,700.00");
  });
});

describe("competitionInformativeEmail", () => {
  it("seeds the Cubing México template by default and omits empty optionals", () => {
    expect(
      competitionInformativeSubject({ competitionName: "UPEN Open 2026" }),
    ).toBe("UPEN Open 2026 - Información previa a la competencia");
    expect(competitionCubingMexicoLiveUrl("UPENOpen2026")).toBe(
      "https://live.cubingmexico.net/UPENOpen2026",
    );
    expect(competitionCubingMexicoAssignmentsUrl("UPENOpen2026")).toBe(
      "https://live.cubingmexico.net/UPENOpen2026/assignments",
    );

    const markdown = competitionInformativeMarkdownBody({
      competitionName: "UPEN Open 2026",
      dateLabel: "20 de noviembre de 2026",
      placeLabel: "Pachuca, Hidalgo",
      wcaCompetitionUrl:
        "https://www.worldcubeassociation.org/competitions/UPENOpen2026",
      liveResultsUrl: competitionCubingMexicoLiveUrl("UPENOpen2026"),
      scheduleUrl: competitionScheduleUrl("UPENOpen2026"),
      groupsUrl: competitionCubingMexicoAssignmentsUrl("UPENOpen2026"),
      checkIn: "Sábado 8:00",
      scheduleOverview: "- sábado 16 de mayo – 8:00–9:00 — Check-in",
      address: "Auditorio UPEN — Av. Ejemplo 1",
    });

    expect(markdown).toContain("https://live.cubingmexico.net/UPENOpen2026");
    expect(markdown).toContain(
      "https://live.cubingmexico.net/UPENOpen2026/assignments",
    );
    expect(markdown).toContain("Sigue los resultados en tiempo real:");
    expect(markdown).not.toContain("en ILR");
    expect(markdown).not.toContain("competitiongroups.com");
    expect(markdown).not.toContain("/competitions/UPENOpen2026/live");
    expect(markdown).toContain(
      "/competitions/UPENOpen2026#competition-schedule",
    );
    expect(markdown).toContain("**Check-in:** Sábado 8:00");
    expect(markdown).toContain("Resumen del horario:");
    expect(markdown).not.toContain(
      "según la página de la competencia en la WCA",
    );
    expect(markdown).toContain("**Lugar:** Auditorio UPEN — Av. Ejemplo 1");
    expect(markdown).not.toContain("Actualización importante");
    expect(markdown).not.toContain("Eventos no oficiales");
  });

  it("seeds the WCA template with ILR and Competition Groups", () => {
    expect(competitionGroupsUrl("UPENOpen2026")).toContain(
      "competitiongroups.com/competitions/UPENOpen2026",
    );

    const markdown = competitionInformativeMarkdownBody({
      competitionName: "UPEN Open 2026",
      dateLabel: "20 de noviembre de 2026",
      placeLabel: "Pachuca, Hidalgo",
      wcaCompetitionUrl:
        "https://www.worldcubeassociation.org/competitions/UPENOpen2026",
      template: "wca",
      ilrUrl: competitionIlrUrl("UPENOpen2026"),
      scheduleUrl: competitionScheduleUrl("UPENOpen2026"),
      groupsUrl: competitionGroupsUrl("UPENOpen2026"),
    });

    expect(markdown).toContain("ILR");
    expect(markdown).toContain("/competitions/UPENOpen2026/live");
    expect(markdown).toContain(
      "competitiongroups.com/competitions/UPENOpen2026",
    );
    expect(markdown).not.toContain("live.cubingmexico.net");
  });

  it("merges optional fields into their sections before the sign-off", () => {
    const body = competitionInformativeMarkdownBody({
      competitionName: "FTO México Guadalajara 2027",
      dateLabel: "2 de enero de 2027 – 3 de enero de 2027",
      placeLabel: "Guadalajara, Jalisco",
      wcaCompetitionUrl:
        "https://www.worldcubeassociation.org/competitions/FTOMexicoGuadalajara2027",
      liveResultsUrl: competitionCubingMexicoLiveUrl(
        "FTOMexicoGuadalajara2027",
      ),
      groupsUrl: competitionCubingMexicoAssignmentsUrl(
        "FTOMexicoGuadalajara2027",
      ),
      address: "Colmena Agua Azul",
    });

    const merged = mergeInformativeEmailOptionalFields(body, {
      updateNote: "El registro abre a las 8:00.",
      checkIn: null,
      tutorialTime: null,
      scheduleOverview: null,
      scheduleUrl: null,
      address: "Colmena Agua Azul",
      mapsUrl: "https://maps.example/sede",
      parking: "Estacionamiento norte",
      unofficialEvents: "3x3 a ciegas recreativo",
      thanks: "Gracias al staff.",
    });

    const signOff = merged.indexOf("¡Nos vemos el ");
    expect(signOff).toBeGreaterThan(-1);
    expect(merged.indexOf("El registro abre a las 8:00.")).toBeLessThan(
      signOff,
    );
    expect(merged.indexOf("https://maps.example/sede")).toBeLessThan(signOff);
    expect(merged.indexOf("Estacionamiento norte")).toBeLessThan(signOff);
    expect(merged.indexOf("3x3 a ciegas recreativo")).toBeLessThan(signOff);
    expect(merged.indexOf("Gracias al staff.")).toBeLessThan(signOff);
    expect(merged.indexOf("## Ubicación")).toBeLessThan(
      merged.indexOf("https://maps.example/sede"),
    );
    expect(merged.indexOf("**Estacionamiento:** Estacionamiento norte")).toBeLessThan(
      merged.indexOf("## Importante para competidores nuevos"),
    );
    expect(merged.indexOf("## Eventos no oficiales")).toBeLessThan(
      merged.indexOf("## Importante para competidores nuevos"),
    );
    expect(merged.indexOf("## Agradecimientos")).toBeLessThan(signOff);
    expect(merged.slice(signOff)).not.toContain("Estacionamiento norte");
    expect(merged.slice(signOff)).not.toContain("competitiongroups.com");
    expect(merged).not.toContain("## Grupos y asignaciones\n");
    expect(merged).toContain("## Grupos y asignaciones de tareas");
  });

  it("renders team footer with roles and escaped names", () => {
    const html = competitionTeamEmailFooterHtml({
      logoUrl: "https://example.com/comp-logo.png",
      competitionName: "UPEN Open 2026",
      people: [
        { name: "Ana <Org>", image: null, role: "organizador" },
        {
          name: "Leo",
          image: "https://example.com/a.png",
          role: "delegado",
        },
      ],
    });

    expect(html).toContain("https://example.com/comp-logo.png");
    expect(html).not.toContain(AMS_EMAIL.logoUrl);
    expect(html).toContain('alt="UPEN Open 2026"');
    expect(html).toContain("ORGANIZADOR");
    expect(html).toContain("DELEGADO");
    expect(html).toContain("Ana &lt;Org&gt;");
    expect(html).toContain("https://example.com/a.png");
  });

  it("omits footer logo when competition logo is missing", () => {
    const html = competitionTeamEmailFooterHtml({
      people: [{ name: "Ana", image: null, role: "organizador" }],
    });
    expect(html).not.toContain(AMS_EMAIL.logoUrl);
    expect(html).not.toContain("<img src=");
    expect(html).toContain("ORGANIZADOR");
  });
});
