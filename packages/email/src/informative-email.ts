export const INFORMATIVE_EMAIL_TEMPLATES = ["cubingmexico", "wca"] as const;

export type InformativeEmailTemplate =
  (typeof INFORMATIVE_EMAIL_TEMPLATES)[number];

export const DEFAULT_INFORMATIVE_EMAIL_TEMPLATE: InformativeEmailTemplate =
  "cubingmexico";

export function parseInformativeEmailTemplate(
  value: string | null | undefined,
): InformativeEmailTemplate {
  return value === "wca" ? "wca" : DEFAULT_INFORMATIVE_EMAIL_TEMPLATE;
}

export function isInformativeEmailTemplate(
  value: string | null | undefined,
): value is InformativeEmailTemplate {
  return value === "cubingmexico" || value === "wca";
}

export function competitionIlrUrl(wcaCompetitionId: string) {
  return `https://www.worldcubeassociation.org/competitions/${encodeURIComponent(wcaCompetitionId)}/live`;
}

export function competitionGroupsUrl(wcaCompetitionId: string) {
  return `https://www.competitiongroups.com/competitions/${encodeURIComponent(wcaCompetitionId)}`;
}

export function competitionCubingMexicoLiveUrl(wcaCompetitionId: string) {
  return `https://live.cubingmexico.net/${encodeURIComponent(wcaCompetitionId)}`;
}

export function competitionCubingMexicoAssignmentsUrl(
  wcaCompetitionId: string,
) {
  return `${competitionCubingMexicoLiveUrl(wcaCompetitionId)}/assignments`;
}

export function informativeEmailLiveResultsUrl(
  template: InformativeEmailTemplate,
  wcaCompetitionId: string,
) {
  return template === "wca"
    ? competitionIlrUrl(wcaCompetitionId)
    : competitionCubingMexicoLiveUrl(wcaCompetitionId);
}

export function informativeEmailAssignmentsUrl(
  template: InformativeEmailTemplate,
  wcaCompetitionId: string,
) {
  return template === "wca"
    ? competitionGroupsUrl(wcaCompetitionId)
    : competitionCubingMexicoAssignmentsUrl(wcaCompetitionId);
}

/** Official WCA competition page anchored on the schedule tab. */
export function competitionScheduleUrl(wcaCompetitionId: string) {
  return `https://www.worldcubeassociation.org/competitions/${encodeURIComponent(wcaCompetitionId)}#competition-schedule`;
}

function mdLink(label: string, href: string) {
  return `[${label}](${href})`;
}

export type CompetitionInformativeEmailInput = {
  competitionName: string;
  dateLabel: string;
  placeLabel: string;
  wcaCompetitionUrl: string;
  /** Live results URL. Prefer this; `ilrUrl` remains as an alias. */
  liveResultsUrl?: string | null;
  ilrUrl?: string | null;
  scheduleUrl?: string | null;
  groupsUrl?: string | null;
  updateNote?: string | null;
  checkIn?: string | null;
  tutorialTime?: string | null;
  /** Markdown bullet list of top-level WCIF activities. */
  scheduleOverview?: string | null;
  address?: string | null;
  mapsUrl?: string | null;
  parking?: string | null;
  unofficialEvents?: string | null;
  thanks?: string | null;
  template?: InformativeEmailTemplate | null;
};

export function competitionInformativeSubject(input: {
  competitionName: string;
}) {
  return `${input.competitionName} - Información previa a la competencia`;
}

export function competitionInformativeMarkdownBody(
  input: CompetitionInformativeEmailInput,
) {
  const template = parseInformativeEmailTemplate(input.template);
  const scheduleUrl =
    input.scheduleUrl?.trim() ||
    `${input.wcaCompetitionUrl.trim().replace(/#.*$/, "")}#competition-schedule`;
  const groupsUrl = input.groupsUrl?.trim() || "";
  const liveResultsUrl =
    input.liveResultsUrl?.trim() || input.ilrUrl?.trim() || "";

  const lines = [
    "Hola competidores:",
    "",
    `Si estás recibiendo este correo es porque estás registrado para participar en **${input.competitionName}**, una competencia oficial reconocida por la World Cube Association (WCA), que se celebrará este ${input.dateLabel} en ${input.placeLabel}.`,
    "",
    "Para consultar la información más actualizada sobre la competencia, te invitamos a revisar la página oficial del evento en la WCA:",
    "",
    mdLink(input.wcaCompetitionUrl, input.wcaCompetitionUrl),
  ];

  if (input.updateNote?.trim()) {
    lines.push(
      "",
      "## Actualización importante",
      "",
      input.updateNote.trim(),
    );
  }

  lines.push("", "## Check-in y horario");
  if (input.checkIn?.trim()) {
    lines.push("", `**Check-in:** ${input.checkIn.trim()}`);
  }
  if (input.tutorialTime?.trim()) {
    lines.push(
      "",
      `**Tutorial para nuevos competidores:** ${input.tutorialTime.trim()}`,
    );
  }
  lines.push(
    "",
    "Les pedimos ser puntuales para recoger su gafete de competidor en la mesa de registro, el cual será necesario durante el evento.",
  );
  if (input.scheduleOverview?.trim()) {
    lines.push(
      "",
      "Resumen del horario:",
      "",
      input.scheduleOverview.trim(),
    );
  }
  lines.push(
    "",
    "Consulta el horario completo y actualizado en la página oficial:",
    "",
    mdLink(scheduleUrl, scheduleUrl),
  );

  if (
    input.address?.trim() ||
    input.mapsUrl?.trim() ||
    input.parking?.trim()
  ) {
    lines.push("", "## Ubicación");
    if (input.address?.trim()) {
      lines.push("", `**Lugar:** ${input.address.trim()}`);
    }
    if (input.mapsUrl?.trim()) {
      lines.push(
        "",
        `**Ubicación en Google Maps:** ${mdLink(input.mapsUrl.trim(), input.mapsUrl.trim())}`,
      );
    }
    if (input.parking?.trim()) {
      lines.push("", `**Estacionamiento:** ${input.parking.trim()}`);
    }
  }

  if (input.unofficialEvents?.trim()) {
    lines.push(
      "",
      "## Eventos no oficiales",
      "",
      input.unofficialEvents.trim(),
    );
  }

  lines.push(
    "",
    "## Importante para competidores nuevos",
    "",
    "Si esta es tu primera competencia oficial, debes llevar un documento oficial para verificar tu nombre y nacionalidad. Puede ser:",
    "",
    "- Pasaporte",
    "- INE",
    "- CURP o acta de nacimiento (para menores de edad)",
    "",
    "## Grupos y asignaciones de tareas",
    "",
    "Tus asignaciones estarán impresas en la parte posterior de tu gafete.",
  );
  if (groupsUrl) {
    lines.push(
      "",
      "También puedes consultarlas en el siguiente enlace:",
      "",
      mdLink(groupsUrl, groupsUrl),
    );
  }
  lines.push(
    "",
    "Les recordamos que es muy importante que todos los competidores cumplan con sus tareas asignadas (como jueces, mezcladores o corredores) para asegurar que la competencia se desarrolle de manera fluida y sin retrasos.",
    "",
    "## Resultados en vivo",
    "",
    template === "wca"
      ? "Sigue los resultados en tiempo real en ILR:"
      : "Sigue los resultados en tiempo real:",
    "",
    mdLink(liveResultsUrl, liveResultsUrl),
  );

  if (input.thanks?.trim()) {
    lines.push("", "## Agradecimientos", "", input.thanks.trim());
  }

  lines.push(
    "",
    `¡Nos vemos el ${input.dateLabel} para disfrutar de un gran día de diversión y competencia!`,
    "",
    "Atentamente,",
    "",
    `**Equipo Organizador de ${input.competitionName}**`,
  );

  return lines.join("\n");
}

export type InformativeEmailOptionalFields = {
  updateNote: string | null;
  checkIn: string | null;
  tutorialTime: string | null;
  scheduleOverview: string | null;
  scheduleUrl: string | null;
  address: string | null;
  mapsUrl: string | null;
  parking: string | null;
  unofficialEvents: string | null;
  thanks: string | null;
};

const SECTION_HEADINGS = {
  update: "## Actualización importante",
  checkIn: "## Check-in",
  location: "## Ubicación",
  unofficial: "## Eventos no oficiales",
  newcomers: "## Importante para competidores nuevos",
  groups: "## Grupos y asignaciones",
  live: "## Resultados en vivo",
  thanks: "## Agradecimientos",
} as const;

function splitClosing(body: string): { main: string; closing: string } {
  const nosVemos = body.search(/\n¡Nos vemos el /);
  if (nosVemos >= 0) {
    return { main: body.slice(0, nosVemos), closing: body.slice(nosVemos) };
  }
  const atentamente = body.search(/\nAtentamente,/);
  if (atentamente >= 0) {
    return {
      main: body.slice(0, atentamente),
      closing: body.slice(atentamente),
    };
  }
  return { main: body, closing: "" };
}

function headingIndex(main: string, headingPrefix: string): number {
  if (main.startsWith(headingPrefix)) return 0;
  const needle = `\n${headingPrefix}`;
  const idx = main.indexOf(needle);
  return idx >= 0 ? idx + 1 : -1;
}

function nextHeadingIndex(main: string, from: number): number {
  const idx = main.indexOf("\n## ", from);
  return idx >= 0 ? idx : main.length;
}

function sectionRange(
  main: string,
  headingPrefix: string,
): { start: number; contentStart: number; end: number } | null {
  const start = headingIndex(main, headingPrefix);
  if (start < 0) return null;
  const headingEnd = main.indexOf("\n", start);
  const contentStart = headingEnd >= 0 ? headingEnd + 1 : main.length;
  return { start, contentStart, end: nextHeadingIndex(main, contentStart) };
}

function appendToSection(
  main: string,
  headingPrefix: string,
  lines: string[],
): string {
  const range = sectionRange(main, headingPrefix);
  if (!range || lines.length === 0) return main;
  const before = main.slice(0, range.end).trimEnd();
  const after = main.slice(range.end);
  return `${before}\n\n${lines.join("\n\n")}${after ? `\n${after}` : ""}`;
}

function insertSection(
  main: string,
  heading: string,
  contentLines: string[],
  beforeHeadings: string[],
): string {
  const block = ["", heading, "", ...contentLines].join("\n");
  for (const next of beforeHeadings) {
    const idx = headingIndex(main, next);
    if (idx >= 0) {
      const before = main.slice(0, idx).trimEnd();
      const after = main.slice(idx);
      return `${before}\n${block}\n\n${after}`;
    }
  }
  return `${main.trimEnd()}\n${block}`;
}

function missingLine(body: string, value: string | null | undefined) {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  if (body.includes(trimmed)) return null;
  return trimmed;
}

/**
 * Fold optional fields into the matching template sections.
 * Never appends content after the sign-off.
 */
export function mergeInformativeEmailOptionalFields(
  body: string,
  fields: InformativeEmailOptionalFields,
): string {
  const { main: originalMain, closing } = splitClosing(body);
  let main = originalMain;
  const snapshot = () => `${main}${closing}`;

  const updateNote = missingLine(snapshot(), fields.updateNote);
  if (updateNote) {
    if (headingIndex(main, SECTION_HEADINGS.update) >= 0) {
      main = appendToSection(main, SECTION_HEADINGS.update, [updateNote]);
    } else {
      main = insertSection(
        main,
        SECTION_HEADINGS.update,
        [updateNote],
        [
          SECTION_HEADINGS.checkIn,
          SECTION_HEADINGS.location,
          SECTION_HEADINGS.unofficial,
          SECTION_HEADINGS.newcomers,
          SECTION_HEADINGS.groups,
          SECTION_HEADINGS.live,
          SECTION_HEADINGS.thanks,
        ],
      );
    }
  }

  const checkInBits = [
    missingLine(snapshot(), fields.checkIn)
      ? `**Check-in:** ${fields.checkIn!.trim()}`
      : null,
    missingLine(snapshot(), fields.tutorialTime)
      ? `**Tutorial para nuevos competidores:** ${fields.tutorialTime!.trim()}`
      : null,
    missingLine(snapshot(), fields.scheduleOverview)
      ? ["Resumen del horario:", "", fields.scheduleOverview!.trim()].join("\n")
      : null,
    missingLine(snapshot(), fields.scheduleUrl)
      ? mdLink(fields.scheduleUrl!.trim(), fields.scheduleUrl!.trim())
      : null,
  ].filter((bit): bit is string => Boolean(bit));
  if (checkInBits.length > 0) {
    if (headingIndex(main, SECTION_HEADINGS.checkIn) >= 0) {
      main = appendToSection(main, SECTION_HEADINGS.checkIn, checkInBits);
    } else {
      main = insertSection(main, SECTION_HEADINGS.checkIn, checkInBits, [
        SECTION_HEADINGS.location,
        SECTION_HEADINGS.unofficial,
        SECTION_HEADINGS.newcomers,
        SECTION_HEADINGS.groups,
        SECTION_HEADINGS.live,
        SECTION_HEADINGS.thanks,
      ]);
    }
  }

  const locationBits = [
    missingLine(snapshot(), fields.address)
      ? `**Lugar:** ${fields.address!.trim()}`
      : null,
    missingLine(snapshot(), fields.mapsUrl)
      ? `**Ubicación en Google Maps:** ${mdLink(fields.mapsUrl!.trim(), fields.mapsUrl!.trim())}`
      : null,
    missingLine(snapshot(), fields.parking)
      ? `**Estacionamiento:** ${fields.parking!.trim()}`
      : null,
  ].filter((bit): bit is string => Boolean(bit));
  if (locationBits.length > 0) {
    if (headingIndex(main, SECTION_HEADINGS.location) >= 0) {
      main = appendToSection(main, SECTION_HEADINGS.location, locationBits);
    } else {
      main = insertSection(main, SECTION_HEADINGS.location, locationBits, [
        SECTION_HEADINGS.unofficial,
        SECTION_HEADINGS.newcomers,
        SECTION_HEADINGS.groups,
        SECTION_HEADINGS.live,
        SECTION_HEADINGS.thanks,
      ]);
    }
  }

  const unofficial = missingLine(snapshot(), fields.unofficialEvents);
  if (unofficial) {
    if (headingIndex(main, SECTION_HEADINGS.unofficial) >= 0) {
      main = appendToSection(main, SECTION_HEADINGS.unofficial, [unofficial]);
    } else {
      main = insertSection(
        main,
        SECTION_HEADINGS.unofficial,
        [unofficial],
        [
          SECTION_HEADINGS.newcomers,
          SECTION_HEADINGS.groups,
          SECTION_HEADINGS.live,
          SECTION_HEADINGS.thanks,
        ],
      );
    }
  }

  const thanks = missingLine(snapshot(), fields.thanks);
  if (thanks) {
    if (headingIndex(main, SECTION_HEADINGS.thanks) >= 0) {
      main = appendToSection(main, SECTION_HEADINGS.thanks, [thanks]);
    } else {
      main = insertSection(main, SECTION_HEADINGS.thanks, [thanks], []);
    }
  }

  return `${main.trimEnd()}${closing}`;
}
