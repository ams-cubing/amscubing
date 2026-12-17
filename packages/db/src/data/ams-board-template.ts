/** AMS competition org board template (mirrors the Trello AMS template). */

import type {
  BoardTemplateCard,
  BoardTemplateDefinition,
} from "./board-templates";

export const PHASE_LABELS = [
  {
    name: "Antes del anuncio",
    color: "#22c55e",
    key: "pre_announce" as const,
  },
  {
    name: "Después del anuncio",
    color: "#ef4444",
    key: "post_announce" as const,
  },
  {
    name: "Después de celebrar",
    color: "#3b82f6",
    key: "post_celebrate" as const,
  },
  {
    name: "Recursos",
    color: "#ec4899",
    key: "resources" as const,
  },
  {
    name: "Pre-organización",
    color: "#eab308",
    key: "pre_organization" as const,
  },
  {
    name: "Durante la competencia",
    color: "#5e4db2",
    key: "during_competition" as const,
  },
] as const;

export type PhaseLabelKey = (typeof PHASE_LABELS)[number]["key"];

export const TEMPLATE_LISTS = [
  "Por Hacer",
  "Haciendo",
  "Hecho",
  "Aprobado",
  "Recursos",
] as const;

export type TemplateListTitle = (typeof TEMPLATE_LISTS)[number];

type TemplateCard = BoardTemplateCard<PhaseLabelKey, TemplateListTitle>;

export const TEMPLATE_BOARD_NAME =
  "Plantilla AMS — Organización de competencia";

/** Ad-hoc mail to accepted competitors (calendar panel; no board card). */
export const CUSTOM_EMAIL_CARD_TITLE = "Correo personalizado a competidores";

/** Removed from template; seed deletes leftover cards with this title. */
export const REMOVED_TEMPLATE_CARD_TITLES = [
  "Publicación FB Torneo de Rubik",
  CUSTOM_EMAIL_CARD_TITLE,
] as const;

/** Basics card: name, capacity, stations — linked to Categorías / staff. */
export const COMPETITION_DETAILS_CARD_TITLE = "Detalles de competencia";

/** Format planning card (events, rounds, cutoffs, limits, stations, zones). */
export const CATEGORIES_CARD_TITLE = "Categorías";

/** Schedule planning card (round calculations + uploaded timetable). */
export const SCHEDULE_CARD_TITLE = "Horario";

/** @deprecated Use CATEGORIES_CARD_TITLE; kept for one-release import aliases. */
export const CATEGORIES_SCHEDULE_CARD_TITLE = CATEGORIES_CARD_TITLE;

/** Merged card title → Categorías so sync can insert a fresh Horario. */
export const CATEGORIES_SCHEDULE_RENAMED_TITLES = {
  "Categorías y Horario": CATEGORIES_CARD_TITLE,
} as const;

/** Optional Google Sheets kept on Categorías / Horario as offline fallbacks. */
export const CATEGORIES_FALLBACK_SHEET = {
  name: "Categorías",
  url: "https://docs.google.com/spreadsheets/d/1cUFXbyrLA1NhRZTpia9g-U6KC-BKv44b/edit?usp=sharing&ouid=115645000405842078592&rtpof=true&sd=true",
} as const;

export const SCHEDULE_FALLBACK_SHEET = {
  name: "Cálculo de horarios",
  url: "https://docs.google.com/spreadsheets/d/192O8wqPQooYoXJBC9iF2-Q0EJ7k40Y_0m6iawqL7UY4/edit?usp=sharing",
} as const;

/** In-app budget cards (titles no longer say Excel). */
export const BUDGET_PLAN_CARD_TITLE = "Presupuesto de la competencia";
export const BUDGET_MID_CARD_TITLE = "Primer avance de costos";
export const BUDGET_FINAL_CARD_TITLE = "Informe final de costos";
export const BUDGET_SPONSORS_CARD_TITLE = "Patrocinios y convenios";

/** Tutorial kept on the presupuesto card as Excel/Drive fallback guidance. */
export const BUDGET_FALLBACK_TUTORIAL = {
  name: "Gastos de una Competencia (Tutorial)",
  url: "https://docs.google.com/document/d/19NBKkdSqdBNgfgV6oRhWcGv4Sh-uKFEW/edit?usp=sharing&ouid=102609333583581616395&rtpof=true&sd=true",
} as const;

export const BUDGET_RENAMED_CARD_TITLES = {
  "Excel de Costos": BUDGET_PLAN_CARD_TITLE,
  "Entregar del primer avance de Costos": BUDGET_MID_CARD_TITLE,
  "Entregar informe de costos final": BUDGET_FINAL_CARD_TITLE,
} as const;

/** Card that collects custom copy / tags / flyer for Torneo de Rubik posts. */
export const SOCIAL_PUBLISH_CARD_TITLE = "Publicación redes Torneo de Rubik";

/** Card for preparing the WCA competition website and storing its public URL. */
export const WCA_WEBSITE_CARD_TITLE = "Sitio web (WCA)";
export const EQUIPMENT_CARD_TITLE = "Confirmación de equipo de competencia";

/** Post-competition thank-you email + quality survey. */
export const FINAL_EMAIL_CARD_TITLE = "Correo Final y Encuesta de Calidad";

/** Pre-competition informative email + registration check-in prep. */
export const INFORMATIVE_EMAIL_CARD_TITLE =
  "Preparación registro y Correo Informativo";

/** Board how-to card in Recursos (formerly Trello tutorial). */
export const BOARD_TUTORIAL_CARD_TITLE = "Tutorial del tablero AMS";

/** Approving this card confirms the venue (status → confirmed / venue_found). */
export const VENUE_PERMISSION_CARD_TITLE = "Permiso de sede";

/** Cards that show the competition staff roster (planning: editable list + course link). */
export const STAFF_PLANNING_CARD_TITLE = "Planeación de Staff";
/** Same roster with each person's staff course status. */
export const STAFF_TRAINING_CARD_TITLE = "Organización/Capacitación de staff";

/** Delegate-only reminder to generate and secure competition scrambles. */
export const SCRAMBLE_GENERATION_CARD_TITLE = "Generación de mezclas";

/** Delegate-only reminder to submit the WCA delegate report. */
export const DELEGATE_REPORT_CARD_TITLE = "Informe del delegado (WCA)";

/** Delegate-only reminder to post official results on the WCA. */
export const WCA_RESULTS_CARD_TITLE = "Subir resultados en la WCA";

/** Results entry during the event; holds the scorecard incidents table. */
export const RESULTS_ENTRY_CARD_TITLE = "Captura de Resultados";

/** Cards only a delegate may move or checklist. */
export const DELEGATE_ONLY_CARD_TITLES = [
  SCRAMBLE_GENERATION_CARD_TITLE,
  DELEGATE_REPORT_CARD_TITLE,
  WCA_RESULTS_CARD_TITLE,
] as const;

export function isDelegateOnlyCard(title: string) {
  const normalized = title.trim();
  return DELEGATE_ONLY_CARD_TITLES.some((cardTitle) => cardTitle === normalized);
}

export const STAFF_COURSE_URL =
  "https://cursos.amscubing.org/cursos/capacitacion-de-staff-ams";

export const WCA_WEBSITE_CARD: TemplateCard = {
  title: WCA_WEBSITE_CARD_TITLE,
  list: "Por Hacer",
  labels: ["pre_announce"],
  description:
    "Objetivo: Tener lista la competencia en el sitio web de la WCA para su anuncio:\n\n**Paso 1.-** Solicita a tu delegado la creación del sitio de la competencia. Entra a tu perfil de la WCA y en la sección **Competitions → My Competitions**, encontrarás la web de la competencia.\n\n**Paso 2.-** Coloca toda la información de la competencia. Puedes usar de referencia la siguiente competencia: *Competencia de ejemplo*, y rellenar todos los datos. Revisa que todo esté correcto.\n\n- El **ID**, **Name** y **Nickname** deben ser idénticos (excepto si son más de 30 caracteres).\n- Revisa que la dirección, mapa y coordenadas estén exactamente correctos.\n- Los campos **Razón de nombre** y **Comentarios finales** deben ser llenados en **inglés**.\n- Todas las secciones de texto deben estar en **Español e Inglés**.\n\n**Paso 3.-** Edita la información de eventos y horarios.  \nEn **Edit → Manage Events → Manage Schedule**, debes agregar las categorías, rondas y horarios según lo aceptado en las tarjetas de **Categorías** y **Horario**.\n\n**Paso 4.-** Añade pestañas con información adicional.  \nEn **Manage Tab** puedes agregar pestañas con información adicional (Cómo llegar, recomendaciones de hospedaje, patrocinadores). Recuerda que todo debe ir en **inglés y español**.\n\n**Paso 5.-** Guarda la URL pública de la competencia en la sección **URL WCA** de esta tarjeta (queda sincronizada con el calendario AMS).\n\n**Paso 6.-** Guarda la URL pública en la sección **URL WCA**; si la competencia ya es pública, la tarjeta pasa a **Hecho** automáticamente.\n\n**Nota:** Si tu competencia tiene alguna condición especial como:\n\n- Registro por depósito\n- Donaciones activadas\n- Políticas de Check-In obligatorias (Regla 2k1)\n- Políticas de acompañantes\n\nDeberás colocarlas en la sección de **Extra Registration Requirements**; de lo contrario, puedes dejar esa sección vacía.",
};

export const SOCIAL_PUBLISH_CARD: TemplateCard = {
  title: SOCIAL_PUBLISH_CARD_TITLE,
  list: "Por Hacer",
  labels: ["pre_announce"],
  description:
    "**Objetivo:** Preparar el post de anuncio en Facebook e Instagram de Torneo de Rubik.\n\nLa mayoría de los datos (fechas, sede, ciudad, categorías, cupo y enlace WCA) se toman automáticamente de la página WCA de la competencia. En esta tarjeta puedes completar:\n\n1. **Texto personalizado** del post (historia / copy creativo) — **opcional**. Si lo dejas vacío, se usa la introducción en español de la página WCA.\n2. **Equipos o cuentas a etiquetar** (opcional), p. ej. `@rubik_teampuebla Puebla Rubik's Team`.\n3. **Flyer** (opcional): súbelo con el formulario de esta tarjeta. Si no hay flyer, se usa el logo de la WCA; si tampoco hay logo, solo se publica texto en Facebook.\n\nLos campos se guardan solos. La publicación en redes ocurre cuando un delegado anuncia la competencia en el calendario; entonces esta tarjeta pasa a **Aprobado** automáticamente.\n\n**Nota:** La URL de la competencia en la WCA se guarda en la tarjeta **Sitio web (WCA)**.",
};

export const EQUIPMENT_CARD: TemplateCard = {
  title: EQUIPMENT_CARD_TITLE,
  list: "Por Hacer",
  labels: ["post_announce"],
  description:
    "**Objetivo:**  \nAsegurar el buen uso y cuidado del equipo que los delegados llevan a las competencias.\n\n**Pasos:**\n\n1. Llena en esta tarjeta cuántos timers y displays requiere la competencia y envía la solicitud al delegado.\n2. El delegado revisará la solicitud con los organizadores, acordará los detalles y confirmará el equipo que llevará a la competencia.\n3. Una vez confirmado, descarga desde esta tarjeta la ficha de equipo (PDF) e imprímela para registrar la entrega y devolución del mismo durante la competencia.\n\n**Nota:**  \nEl cuidado del equipo es responsabilidad de los organizadores. Cualquier daño o pérdida será responsabilidad de quienes lo reciban.",
};

export const SCRAMBLE_GENERATION_CARD: TemplateCard = {
  title: SCRAMBLE_GENERATION_CARD_TITLE,
  list: "Por Hacer",
  labels: ["post_announce"],
  description:
    "**Objetivo:** Generar, imprimir y resguardar las mezclas de la competencia. **Solo el delegado completa esta tarjeta.**\n\nCumple la [**WCA Scramble Accountability Policy (WSAP)**](https://documents.worldcubeassociation.org/documents/policies/external/WSAP.pdf). Genera las mezclas con la herramienta oficial una vez que grupos y horario estén listos; imprime, embolsa y guarda un respaldo seguro.\n\n**Nota:** Los organizadores pueden ver el avance, pero no mueven ni marcan esta tarjeta.",
};

export const DELEGATE_REPORT_CARD: TemplateCard = {
  title: DELEGATE_REPORT_CARD_TITLE,
  list: "Por Hacer",
  labels: ["post_celebrate"],
  description:
    "**Objetivo:** Subir el informe del delegado en la página WCA de la competencia. **Solo el delegado completa esta tarjeta.**\n\nTras el evento, entra a la competencia en la WCA → **Delegate Report** y completa el informe (asistencia, incidencias, equipo, etc.).\n\n**Nota:** Los organizadores pueden ver el avance, pero no mueven ni marcan esta tarjeta.",
};

export const WCA_RESULTS_CARD: TemplateCard = {
  title: WCA_RESULTS_CARD_TITLE,
  list: "Por Hacer",
  labels: ["post_celebrate"],
  description:
    "**Objetivo:** Publicar los resultados oficiales de la competencia en la WCA. **Solo el delegado completa esta tarjeta.**\n\nSube y valida los resultados con la herramienta oficial de la WCA (WCA Live / results submission) hasta que queden publicados en la página de la competencia.\n\n**Nota:** Los organizadores pueden ver el avance, pero no mueven ni marcan esta tarjeta. La captura en vivo durante el evento sigue en **Captura de Resultados**.",
};

/** Checklists removed from template cards; the seed deletes them from every board. */
export const RETIRED_TEMPLATE_CHECKLISTS: readonly {
  cardTitle: string;
  checklistTitle: string;
}[] = [{ cardTitle: SCRAMBLE_GENERATION_CARD_TITLE, checklistTitle: "Mezclas" }];

export const ORGANIZER_RESOURCES_CARD: TemplateCard = {
  title: "Recursos para Organizadores",
  list: "Recursos",
  labels: ["resources"],
  description:
    "**¡Hola Organizador!**, Estamos emocionados de tu ambición y decisión por organizar una **competencia reconocida por la WCA**.\n\nEn está tarjeta encontrarás un recopilatorio de **documentos y herramientas** para el Organizador. Si esta es tu primera competencia organizada te recomendamos revisarlos dando clic en “**Ver todos los adjuntos“** y así tener en claro que se necesita para organizar una competencia.\n\nSi ya has organizado competencias, siempre puedes revisar los **nuevos documentos y herramientas** que están a tu disposición.\n\nEsta tarjeta no requiere ser aprobada y puede archivarse en caso de no necesitarse en los botones del lado derecho.",
  attachments: [
    {
      name: "WCA Organizer Handbook",
      url: "https://documents.worldcubeassociation.org/edudoc/organizer-handbook/organizer-handbook.pdf",
    },
    {
      name: "Curso de Staff AMS",
      url: STAFF_COURSE_URL,
    },
    {
      name: "Instrucciones para jueces",
      url: "https://drive.google.com/file/d/1tfG-t7P9VvF90ZdXMX5nJkQkxAcVm_2t/view?usp=sharing",
    },
    {
      name: "Plantilla Cubre Cubos",
      url: "https://drive.google.com/file/d/1AveCqVS2-9pL9gnR5TLaiu7FZ3WIElrE/view?usp=drive_link",
    },
    {
      name: "Plantilla de Oficio de Sede",
      url: "https://docs.google.com/document/d/1iHgjFPvigrf5QaULEmRKYaDvSPaxOFJg/edit?usp=sharing&ouid=115645000405842078592&rtpof=true&sd=true",
    },
    {
      name: "Política de Requisitos para Competencias",
      url: "https://docs.google.com/document/d/1DV5rMGg4_E-iIEe2E6lXRR8ZpRxryBMO/edit?usp=sharing&ouid=102609333583581616395&rtpof=true&sd=true",
    },
    {
      name: "Generador de Certificados y Gafetes",
      url: "https://certificados.cubingmexico.net/sign-in",
    },
    {
      name: "Logos de Categorías",
      url: "https://github.com/cubing/icons/tree/main/src/svg/event",
    },
    {
      name: "Plantilla de Correo Informativo",
      url: "https://docs.google.com/document/d/1yQMBQY1mR4Zw3aqO8GdaB7bOkcG1wOSC/edit?usp=sharing&ouid=115645000405842078592&rtpof=true&sd=true",
    },
    {
      name: "Plantilla de Correo de Agradecimiento Post-Competencia",
      url: "https://docs.google.com/document/d/1hGkNz_hwaXkArgqhUFEiR0AZ10Qt1Yxk/edit?usp=sharing&ouid=102609333583581616395&rtpof=true&sd=true",
    },
    {
      name: "Gastos de una Competencia (Tutorial)",
      url: "https://docs.google.com/document/d/19NBKkdSqdBNgfgV6oRhWcGv4Sh-uKFEW/edit?usp=sharing&ouid=102609333583581616395&rtpof=true&sd=true",
    },
    {
      name: "Crea a tu Equipo Organizador (Tutorial)",
      url: "https://docs.google.com/document/d/13xcyknlkjH6SlzmTEN5c3guQWsD5DxI-/edit?usp=sharing&ouid=102609333583581616395&rtpof=true&sd=true",
    },
    {
      name: "Crear un Horario (Tutorial)",
      url: "https://docs.google.com/document/d/114MaShlZhXvbDXi6eaneohQZovPmgu9_/edit?usp=sharing&ouid=102609333583581616395&rtpof=true&sd=true",
    },
    {
      name: "Encontrar una Sede (Tutorial)",
      url: "https://docs.google.com/document/d/1PbtazWUhdIDmtWVVDl2k0sFf7oZ9QsqS/edit?usp=sharing&ouid=102609333583581616395&rtpof=true&sd=true",
    },
    {
      name: "Trabajo del Organizador Durante la Competencia",
      url: "https://docs.google.com/document/d/15kxM-l42_sXh51Dr4iUd9dKGNeOkoAj8/edit?usp=sharing&ouid=102609333583581616395&rtpof=true&sd=true",
    },
    {
      name: "Introducción a Groupifier",
      url: "https://drive.google.com/file/d/1g-c-FKlteNpMq2WqefNmItSEgJ1iUwr3/view?usp=sharing",
    },
  ],
};

/** Card tracking organizer responsibility form submissions. */
export const ORGANIZER_DUTIES_CARD_TITLE = "Responsabilidades del Organizador";
/** Checklist on that card: one item per competition organizer. */
export const ORGANIZER_DUTIES_CHECKLIST_TITLE = "Formularios firmados";

export const TEMPLATE_CARDS: TemplateCard[] = [
  {
    title: ORGANIZER_DUTIES_CARD_TITLE,
    list: "Por Hacer",
    labels: ["pre_organization"],
    description:
      "**Objetivo:** Que los organizadores conozcan a profundidad sus obligaciones y responsabilidades en las competencias.\n\n**Paso 1:** En la sección **Roles de los organizadores** de esta tarjeta, cada organizador describe qué va a cubrir (sede, inscripción, staff, premios, difusión, etc.).\n\n**Paso 2:** Ingresa al formulario adjunto en esta tarjeta y lee detenidamente todos los apartados de las [**Responsabilidades del Organizador**](https://forms.gle/2uGNa6VS92zWZQ8L7). Deberás aceptar cada una de ellas y enviar la encuesta utilizando el mismo correo con el que ingresaste a este tablero.\n\nUna vez que **todos los organizadores envíen sus formularios firmados**, puedes mover esta tarjeta a **“Hecho”** / **Aprobado**.\n\n**Confidencialidad:** Correos y fechas de nacimiento de competidores, presupuestos, contratos de sede, acuerdos de patrocinio y discusiones internas con el delegado son solo del equipo organizador. No compartas fuera del equipo nada que no esté en anuncios públicos o en la página WCA.\n\n**Nota:** Si tienes alguna duda o no estás de acuerdo con alguna de las responsabilidades, comunícate directamente con tu delegado.\n\n**Nota:** Si eres **menor de edad**, deberás incluir en el formulario la[](https://docs.google.com/document/d/1yE3-VPiLGPYOZ9Nlee7ywYpMH4wat1dZu9cosWZUG8U/edit?usp=sharing) [**carta responsiva**](https://drive.google.com/file/d/17HTATkxobh5BxdxIV-V0w9Cux_L3TjxG/view?usp=drive_link)\\*\\* firmada por tu tutor legal\\*\\*.",
    checklist: {
      title: ORGANIZER_DUTIES_CHECKLIST_TITLE,
      items: [],
    },
  },
  {
    title: COMPETITION_DETAILS_CARD_TITLE,
    list: "Por Hacer",
    labels: ["pre_announce"],
    description:
      "**Objetivo:** Establecer los detalles básicos de la competencia antes del anuncio.\n\n**Pasos:**\n\n1. Completa la sección **Detalles** de esta tarjeta: nombre, razón del nombre, cupo, estaciones y evento principal.\n2. Revisa el bloque **Tabuladores AMS**: nivel de experiencia requerido, delegados sugeridos y máximos de estaciones/categorías (se calculan con el cupo y las estaciones).\n3. Confirma fechas y ciudad (vienen del calendario) y cuántas categorías hay en **Categorías**.\n\n**Nota:** Cupo y estaciones se comparten con **Categorías** y con **Planeación de Staff**. Si el tabulador pide más de un delegado, coordínalo con tu delegado principal.",
  },
  {
    title: VENUE_PERMISSION_CARD_TITLE,
    list: "Por Hacer",
    labels: ["pre_announce"],
    description:
      '**Objetivo:** Determinar la fecha del torneo y sede\n\n**Paso 1:** Confirma el check list "Requisitos mínimos para una sede".  \nSi la sede no cuenta con alguno de los requisitos mínimos, será necesario plantear un plan para resolver la falta del mismo.\n\n**Paso 2:** Comenta esta tarjeta con la siguiente información:\n\n- Nombre de la sede\n- Dirección\n- Link de Google Maps\n- Nombre del encargado o persona que autoriza el lugar\n- Mobiliario y extras (comenta cuántas mesas, sillas, equipo de audio, premios o cualquier otro apoyo con el que cuente la sede)\n- Costo, depósito, seguro (si aplica), condiciones de cancelación y horarios de montaje/desmontaje\n\n**Paso 3:** Adjunta el permiso de la sede. Debe firmarlo un adulto. **No pidas permiso ni firmes un contrato sin haber consultado antes a tu delegado.**\n\n**Nota:** El costo máximo de una sede, en caso de no ser gratuita, es de $1,200.00 pesos por día. En caso de ser más, consúltalo con tu delegado principal.\n\n**Nota:** Como referencia de espacio, presupuesta al menos **4 m² por competidor** (regla orientativa del handbook WCA).\n\n**Nota:** Puedes revisar los Recursos para el Organizador para encontrar una plantilla de permiso de sede en caso de necesitarla.',
    checklist: {
      title: "Checklist permiso de sede",
      items: [
        "Consulté al delegado antes de pedir permiso o firmar",
        "Lugar cerrado",
        "Iluminación suficiente y blanca",
        "Accesible mediante transporte público",
        "Suministro de electricidad",
        "Sanitarios con insumos",
        "Gratuita o donación en especie",
        "Sistema de audio",
        "WiFi o acceso a Internet",
        "Espacio aproximado ≥ 4 m² por competidor",
        "Costos, depósito, seguro y cancelación revisados con el delegado",
        "Horarios de montaje y desmontaje acordados",
      ],
    },
  },
  {
    title: CATEGORIES_CARD_TITLE,
    list: "Por Hacer",
    labels: ["pre_announce"],
    description:
      "**Objetivo:** Elegir las categorías y definir el formato técnico antes del anuncio.\n\n**Pasos:**\n\n1. Completa la sección **Formato técnico**: estaciones, zonas, categorías oficiales, competidores esperados, rondas, cortes y límites.\n2. Revisa las recomendaciones de staff y el aviso si te pasas del máximo de categorías del tabulador AMS (cupo/estaciones también se editan en **Detalles de competencia**).\n3. Consulta [“Categorías y Formatos”](https://docs.google.com/document/d/1HtJbibZnOWJdK3x6Lr25WutW38AtlIYs). Categorías no oficiales (Team-Blind, etc.): coméntalas con nombre, formato y tiempo.\n\n**Nota:** El número de rondas debe cumplir la regulación WCA 9m según los competidores esperados. El mínimo de staff aparece aquí y en **Planeación de Staff**. La hoja de **Categorías** adjunta queda como respaldo si prefieres planear fuera del tablero.",
    attachments: [CATEGORIES_FALLBACK_SHEET],
  },
  {
    title: SCHEDULE_CARD_TITLE,
    list: "Por Hacer",
    labels: ["pre_announce"],
    description:
      "**Objetivo:** Organizar el horario de la competencia.\n\n**Pasos:**\n\n1. Completa primero **Categorías** (estaciones, esperados y rondas). Esta tarjeta muestra el cálculo de grupos y el tope de rondas (9m) por categoría.\n2. Elabora el horario (máximo 9 horas por día; incluye registro, tutorial, instalación, Multi-Blind si aplica, comida y premiación). Estima competidores (3x3 y 2x2 = 100% de registros). Puedes usar la hoja **Cálculo de horarios** adjunta como respaldo.\n3. Súbelo a esta tarjeta y pásala a hecho cuando el delegado lo apruebe.\n\n**Nota:** Puedes solapar instalación y registro. El desmontaje no va en el horario, pero debe planearse.",
    attachments: [SCHEDULE_FALLBACK_SHEET],
  },
  {
    title: "Mapeo de sede",
    list: "Por Hacer",
    labels: ["pre_announce"],
    description:
      "**Objetivo:** Tener un mapeo de la sede y organizar la disposición de áreas cumpliendo la [**WCA Scramble Accountability Policy (WSAP)**](https://documents.worldcubeassociation.org/documents/policies/external/WSAP.pdf).\n\n**Paso 1:** Asiste al lugar, toma fotos o video, y mide el espacio exhaustivamente.\n\n**Paso 2:** Confirma el tamaño de mesas y tablones, y traza en un mapa con medidas cómo te imaginas que quedaría todo organizado. Recuerda que se requieren:\n\n- Zona de competencia (debe tener como mínimo 1.5 metros de distancia respecto a la zona de espectadores)\n- Zona de competencias extra (si aplica)\n- Zona de entrega de cubos\n- Zona de mezcla (barrera visual: competidores y público no deben ver los cubos mezclados)\n- Zona de espera (sillas de espaldas a las estaciones si no hay barrera visual; en finales, aislar a quienes aún no compiten con el mismo set de mezclas)\n- Zona de espectadores\n- Zona de registro de asistencia\n- Zona de captura\n- Zona de staff (opcional)\n- Zona de convivencia (opcional)\n- Zona para resguardo de equipo (opcional)\n\n**Secreto de mezclas:** En rondas estacionarias coordina con el delegado la supervisión de competidores. Todo el equipo organizador debe conocer la WSAP.\n\n**Nota:** Es muy importante que te asegures de que la iluminación y la temperatura sean adecuadas para la competencia.",
  },
  {
    title: STAFF_PLANNING_CARD_TITLE,
    list: "Por Hacer",
    labels: ["pre_announce"],
    description: `**Objetivo:** Definir y corroborar el compromiso del staff.\n\n**Pasos:**\n\n1. Revisa el mínimo recomendado en la sección **Staff** de esta tarjeta (se calcula con estaciones y zonas de **Detalles de competencia** / **Categorías**: estaciones + 4, +4 por zona extra). Mezcladores: 2 si hay menos de 80 competidores, 4 si hay 80 o más.\n2. Registra al staff en esa misma sección (nombre, WCA ID o correo y actividades: jueces, mezcladores, corredores, registro, capturistas). Si aún no tienes nombres, comenta cuántas personas necesitas.\n3. Para **5x5, SQ-1, Megaminx, Clock, Skewb y FTO**, adjunta o comenta videos que demuestren mezclado eficiente. En competencias silenciosas o con menos de 35 competidores puedes omitir base de staff, pero garantizando mezcladores para **5x5, SQ1, Megaminx, Clock y FTO**.\n4. Comenta el plan de capacitación, control de actividades y beneficios (comida, hidratación, lunch, registro gratuito, transporte, regalo, sorteo, etc.).\n\n**Nota:** Comparte el curso de [**Capacitación de Staff**](${STAFF_COURSE_URL}) certificado por la AMS. En **${STAFF_TRAINING_CARD_TITLE}** verás quién ya lo completó.`,
  },
  {
    title: BUDGET_PLAN_CARD_TITLE,
    list: "Por Hacer",
    labels: ["pre_announce"],
    description:
      "**Objetivo:** Analizar los costos de la competencia para definir el costo de inscripción. **NO SE PUEDE REALIZAR NINGÚN GASTO SIN LA APROBACIÓN DE UN DELEGADO.**\n\n**Paso 1:** Completa la sección **Presupuesto** de esta tarjeta (ingresos/egresos esperados, cuota propuesta y competidores estimados) y envíala al delegado.\n\n**Paso 2:** Pide a tu delegado la **carpeta de Drive de comprobantes** (y, si lo necesitan, el Excel de costos como respaldo). Los tickets, facturas o notas van en esa carpeta; las capturas de transferencias NO son comprobantes válidos.\n\n**Paso 3:** Puedes añadir renglones no enlistados previo acuerdo con tu delegado.\n\n**Paso 4:** Cuando el presupuesto esté listo, envíalo desde la sección; la tarjeta pasa a **Hecho** automáticamente. Si el delegado lo aprueba, irá a **Aprobado**; si lo devuelve, vuelve a **Haciendo**.\n\n**Ética financiera (Code of Ethics):** No puedes obtener lucro personal por organizar. Una vez anunciada, el equipo debe celebrar la competencia aunque haya pérdida; si la pérdida no puede cubrirse con remanentes previos, el delegado/AMS coordinan con el WCA Financial Committee (WFC).\n\n**Respaldo Excel:** Si no puedes usar la sección del tablero, usa el Excel/Drive que te asigne el delegado (enlace en la sección cuando exista) y el tutorial adjunto. Prefiere el presupuesto en la tarjeta cuando sea posible.\n\n**Equipo de competencia:** Gracias a las aportaciones voluntarias y a la AMS, el equipo de competencia no tiene costo (timers, displays, etc.). Revisa la tarjeta **Confirmación de equipo de competencia**.\n\n**Viáticos a considerar:** llegada un día antes / salida un día después; alimentos; hospedaje; transporte (ciudad del delegado, equipaje, local, Uber).\n\n**Cuota WCA y AMS:** donativo obligatorio del 5% del registro cada una (se calculan en el presupuesto).",
    attachments: [BUDGET_FALLBACK_TUTORIAL],
  },
  WCA_WEBSITE_CARD,
  SOCIAL_PUBLISH_CARD,
  {
    title: "Diseños",
    list: "Por Hacer",
    labels: ["pre_announce", "post_announce"],
    description:
      "**Objetivo:** Tener todos los diseños listos\n\n**Diseños necesarios:**\n\n- **Logo** (Pre Anuncio)\n- **Gafetes** (Deben incluir el ID del competidor)\n- **Diplomas** de ganador\n- **Reconocimiento** de participación\n- **Otros** (Posters, señalética, etc.)\n\n**Paso 1:** Crea el logo de la competencia y el material para su anuncio (no es necesario marcar esta tarjeta como “hecho” todavía).\n\n**Paso 2:** Al diseñar los gafetes, es estrictamente necesario incluir el **ID del competidor** (número de orden de registro).\n\n- Para facilitar la generación masiva, puedes utilizar las herramientas de creación de gafetes disponibles en la sección de **Recursos del Organizador**.\n\n**Paso 3:** Crea los diseños restantes y compártelos en esta tarjeta, ya sea subiendo los archivos directamente o compartiendo un enlace a una carpeta de Drive.\n\nPaso 4: Una vez tengas todos los diseños aprobados y completos, mueve esta tarjeta a **“Hecho”**\n\n**Nota:** Se permite el uso de los logos de la **WCA** y la **AMS** exclusivamente para fines de esta competencia. **Está estrictamente prohibido su uso con fines de lucro o para cualquier actividad ajena al evento.**",
  },
  {
    title: "Realizar inscripción",
    list: "Por Hacer",
    labels: ["post_announce"],
    description:
      "**Objetivo:** Asegurar que todos los competidores estén correctamente registrados antes de aceptar su participación.\n\n**Autorización:** No toques registros en la WCA sin permiso explícito de tu delegado. Procesa pendientes con prontitud (un atraso largo confunde sobre todo a debutantes). Si el cupo se llena, la lista de espera se acepta en el orden en que se completó el registro (pago incluido).\n\nPara aceptar a alguien en la competencia, además de verificar su pago, se debe realizar lo siguiente:\n\n1. **Verificar el WCA ID del competidor**\n\n**A) Si no tiene un WCA ID vinculado:**\n\n- **Paso 1:** Copia y pega su nombre en el buscador de la WCA. Si no existe ninguna coincidencia, puedes aceptar el registro.\n- **Paso 2:** Si existe alguna coincidencia, solicita al competidor por correo que realice su registro usando la cuenta que ya tiene WCA ID.\n- **Paso 3:** Si el competidor no recuerda su cuenta o desea usar una nueva, solicita que contacte al delegado principal por medio de su correo electrónico para realizar el cambio de WCA ID.\n\n**B) Si el competidor tiene WCA ID vinculado:**\n\n- Puedes aceptarlo sin inconveniente una vez que haya realizado el pago.\n\n**Nota:** Es obligatorio aceptar competidores únicamente dentro de las fechas establecidas en la página de la WCA. Si tienes alguna duda con algún registro, contacta a tu delegado.",
  },
  {
    title: BUDGET_SPONSORS_CARD_TITLE,
    list: "Por Hacer",
    labels: ["post_announce"],
    description:
      "**Objetivo:** Reducir los costos de la competencia para hacerla más accesible.\n\n**TODOS LOS PATROCINIOS Y ACUERDOS DEBEN SER DECLARADOS EN LA SECCIÓN PATROCINIOS DE ESTA TARJETA**\n\n- Todo patrocinio o acuerdo debe buscar un beneficio mutuo (efectivo o en especie).\n- Si un patrocinador no aporta un beneficio al evento, no regales el trabajo del equipo, de los voluntarios ni de los miembros de la WCA.\n- Explora también opciones locales (restaurantes, hoteles, cafeterías), no solo tiendas de cubos.\n\n**Pasos:**\n\n1. Registra cada patrocinador en la sección **Patrocinios** (nombre, logo, tipo efectivo/especie, monto si aplica y condiciones).\n2. Mantén actualizado el presupuesto (y el Excel de respaldo si lo usan).\n\n**Nota:** Para patrocinadores extranjeros considera una cuota de importación; si tienes dudas, consulta a tu delegado.",
  },
  {
    title: STAFF_TRAINING_CARD_TITLE,
    list: "Por Hacer",
    labels: ["post_announce"],
    description: `**Objetivo:**  \nDefinir los requisitos y responsabilidades de los voluntarios para que puedan acceder a los beneficios establecidos durante la competencia.\n\n**Requisitos mínimos de los voluntarios para recibir beneficios:**\n\n- Estar capacitados.\n- Asistir al montaje de la sede.\n- Asistir al desmontaje del equipo.\n- Tener tareas asignadas y cumplirlas.\n- Usar o portar su distintivo durante la competencia.\n\n**Pasos:**\n\n1. Revisa en la sección **Staff** de esta tarjeta quién ya completó el curso de [**Capacitación de Staff**](${STAFF_COURSE_URL}). Es la misma lista que registraste en **${STAFF_PLANNING_CARD_TITLE}**.\n2. Asigna sus actividades mediante **Groupifier**.\n3. Notifica de manera clara y oportuna los requisitos y la forma de control para que los voluntarios puedan recibir sus beneficios.\n  - Recuerda que, según el reglamento, todos los competidores deben estar disponibles para apoyar durante la competencia, pero ayudar una o dos veces sin una asignación formal no los convierte en voluntarios.\n\n**Notas importantes:**\n\n- Todos los voluntarios deberán estar capacitados y certificados por la **Asociación Mexicana de Speedcubing**. Comparte con ellos el enlace del curso y pídeles que inicien sesión con su cuenta WCA; su avance aparece automáticamente en la sección **Staff**.\n- Si se otorga reducción o devolución de la tarifa de inscripción, esta solo puede aplicarse una vez que la competencia haya concluido.\n- Puedes consultar **Recursos de organizador**, donde encontrarás un manual de [Instrucciones para Jueces](https://drive.google.com/file/d/1tfG-t7P9VvF90ZdXMX5nJkQkxAcVm_2t/view?usp=sharing)`,
  },
  {
    title: "Organiza grupos, imprime papeletas",
    list: "Por Hacer",
    labels: ["post_announce"],
    description:
      '**Objetivo:**  \nOrganizar los grupos de competidores y asignar el apoyo de staff y voluntarios durante el evento.\n\n**Pasos:**\n\n1. **Organización de grupos:**\n  - Define los grupos de competidores.\n  - Asigna qué personas ayudarán como staff y cuáles como apoyo externo.\n  - Se recomienda utilizar [Groupifier](http://groupifier.jonatanklosko.com/).\n  - **Configuración Obligatoria (Double Check):** Al configurar la exportación, es obligatorio habilitar la opción:\n    - *“Print out scramble checker sign box for top ranked competitors (WR100 in single or WR50/NR15 in average)”*. Esto permitirá realizar el proceso de verificación doble a los competidores que cumplan con estos rangos de ranking.\n  - Si tienes dudas sobre el uso de esta aplicación, revisa el material de [**Introducción a Groupifier**](https://drive.google.com/file/d/1g-c-FKlteNpMq2WqefNmItSEgJ1iUwr3/view?usp=sharing) o solicita apoyo de tu delegado principal.\n  - Antes de imprimir, consulta con tu delegado para verificar que los grupos estén correctamente creados.\n2. **Impresión y preparación de papeletas:**\n  - Imprime y separa las papeletas por grupos, preferiblemente siguiendo la cronología del evento.\n  - Al finalizar el evento, deberás entregar las papeletas completas, revisadas y ordenadas para su respectivo resguardo, incluyendo aquellas de competidores que no asistieron. Consulta la tarjeta de **"Captura de Resultados"** para más información.\n\n**Nota:**  \nAlgunos delegados cuentan con impresora; puedes solicitar su apoyo para imprimir las papeletas si lo necesitas.',
  },
  SCRAMBLE_GENERATION_CARD,
  {
    title: INFORMATIVE_EMAIL_CARD_TITLE,
    list: "Por Hacer",
    labels: ["post_announce"],
    description:
      "**Objetivo:** Preparar el registro (gafetes/kits) y enviar el correo informativo a competidores aceptados.\n\n**Correo informativo:** Usa la sección **Correo informativo** de esta tarjeta. Solo **delegados u organizadores** pueden editar y enviar. Cada destinatario recibe su propio correo (equivalente a CCO), con datos de la WCA.\n\n**Lista de registro:** Descarga el CSV de check-in desde la misma sección (asistencia, kit/gafete y verificación de datos de nuevos).\n\n**Paso extra.-** Si usan Drive/Excel propio, súbelo como adjunto de la tarjeta.\n\n**Nota:** Si enviaste por error un correo en CC en lugar de CCO, contacta a tu delegado cuanto antes.",
    attachments: [
      {
        name: "Plantilla de Correo Informativo",
        url: "https://docs.google.com/document/d/1yQMBQY1mR4Zw3aqO8GdaB7bOkcG1wOSC/edit?usp=sharing&ouid=115645000405842078592&rtpof=true&sd=true",
      },
    ],
  },
  {
    title: BUDGET_MID_CARD_TITLE,
    list: "Por Hacer",
    labels: ["post_announce"],
    description:
      "**Objetivo:** Comparar los costos esperados con los costos reales de la competencia.\n\n**Pasos:**\n\n1. En la sección **Presupuesto**, captura los **costos reales** y los ingresos de inscripción (no modifiques los montos esperados del plan).\n2. Sube los comprobantes a la **carpeta de Drive** enlazada en esa sección. Comprobante válido: **ticket, factura o nota**. Las capturas de transferencias NO son válidas.\n3. Marca cada gasto con «comprobante en Drive» o indica el motivo si falta.\n4. Envía el primer avance desde la sección.\n\n**Respaldo:** Si usan el Excel, actualicen ahí también y mantengan los mismos comprobantes en Drive.\n\n**Nota:** El avance completo (incluidas inscripciones) debe entregarse a más tardar **cinco días antes** de la competencia. Gastos durante el evento se agregan en el informe final.",
  },
  EQUIPMENT_CARD,
  {
    title: FINAL_EMAIL_CARD_TITLE,
    list: "Por Hacer",
    labels: ["post_celebrate"],
    description:
      "**Objetivo:**  \nEnviar un correo para dar claridad al uso de recursos durante la competencia, agradecer a los patrocinadores y a los competidores asistentes.\n\n**Envío en la app:**  \nUsa la sección **Correo de agradecimiento** de esta tarjeta. Los destinatarios son los competidores que aparecen en los resultados del WCIF (quienes compitieron). Solo **delegados u organizadores** de la competencia pueden enviar. Cada destinatario recibe su propio correo (equivalente a CCO).\n\n**Pasos:**\n\n1. Completa o revisa el borrador (asunto, cuerpo y enlaces opcionales: encuesta, reconocimientos, fotos, resumen de gastos).\n2. Actualiza el conteo de destinatarios (requiere cuenta WCA con permiso `manage_competitions` sobre la competencia).\n3. Envía el correo desde la sección tras revisar el contenido.\n4. Opcional: sube capturas o archivos de respaldo como adjuntos de la tarjeta.\n\n**Nota:**  \nSi tienes dudas revisa la [**Plantilla de Correo Final**.](https://docs.google.com/document/d/1hGkNz_hwaXkArgqhUFEiR0AZ10Qt1Yxk/edit?usp=sharing&ouid=102609333583581616395&rtpof=true&sd=true)",
  },
  {
    title: BUDGET_FINAL_CARD_TITLE,
    list: "Por Hacer",
    labels: ["post_celebrate"],
    description:
      "**Objetivo:** Cerrar los costos de la competencia de forma completa y transparente dentro de los **tres días posteriores al evento**.\n\n**Pasos:**\n\n1. Actualiza en la sección **Presupuesto** solo lo que cambió tras el evento (no reescribas el plan ni el primer avance).\n2. Anexa **todos los comprobantes** en la carpeta de Drive enlazada.\n3. Si hay remanente, anótalo en la sección (uso deseado) o consúltalo con tu delegado.\n4. Envía el informe final desde la sección.\n\n**Respaldo:** El Excel/Drive sigue disponible si lo necesitan; el resumen oficial vive en el presupuesto de la tarjeta.\n\n**Nota:** Todo gasto debe tener comprobante o el motivo registrado en el renglón.",
  },
  {
    title: RESULTS_ENTRY_CARD_TITLE,
    list: "Por Hacer",
    labels: ["post_celebrate", "during_competition"],
    description:
      "**Objetivo:**  \nDefinir el proceso de captura durante la competencia.\n\n**Pasos:**\n\n1. Asigna a las personas encargadas de la captura. Se requieren al menos **2 personas** para esta tarea.\n2. En caso de que el staff sea nuevo o nunca haya capturado, solicita a tu delegado que lo capacite antes de iniciar el evento.\n3. Una vez que un capturador finalice la captura completa de un grupo, **una persona diferente** deberá realizar una segunda revisión.\n4. La persona que realice la segunda revisión deberá juntar las papeletas (importante: no engrapar ni usar cinta adhesiva) y firmar al reverso de la última papeleta, o en la portada en caso de existir.\n5. Verifica que no falte ninguna papeleta y, al finalizar el evento, entrega todas de forma ordenada al delegado para su resguardo.\n6. Registra en la sección **Incidencias** de esta tarjeta las incidencias de las papeletas (categoría, ronda, intento, competidor, notas y delegado). Si la sección falla, usa el Excel de incidencias enlazado en la tarjeta.\n\n**Nota:**  \nSi falta alguna papeleta debes informar al delegado inmediatamente.",
  },
  DELEGATE_REPORT_CARD,
  WCA_RESULTS_CARD,
  {
    title: BOARD_TUTORIAL_CARD_TITLE,
    list: "Recursos",
    labels: ["resources"],
    description:
      "**¿Dudas con el tablero?** Este tablero usa metodología Kanban: mueve cada tarjeta entre columnas según su avance.\n\n**Columnas:**\n\n- **Por Hacer** — trabajo pendiente\n- **Haciendo** — en curso\n- **Hecho** — listo para revisión del delegado\n- **Aprobado** — revisado y cerrado por un delegado\n- **Recursos** — material de consulta (estas tarjetas no se mueven)\n\nAbre una tarjeta para ver la descripción, checklists, adjuntos, herramientas (presupuesto, correos, staff, etc.) y la actividad del equipo.\n\nSi ya conoces este flujo, puedes archivar esta tarjeta.",
  },
  ORGANIZER_RESOURCES_CARD,
];

export const COMPETITION_BOARD_TEMPLATE: BoardTemplateDefinition = {
  key: "competition",
  name: TEMPLATE_BOARD_NAME,
  labels: PHASE_LABELS,
  lists: TEMPLATE_LISTS,
  cards: TEMPLATE_CARDS,
  retiredCardTitles: REMOVED_TEMPLATE_CARD_TITLES,
  retiredChecklists: RETIRED_TEMPLATE_CHECKLISTS,
  renamedCardTitles: {
    ...CATEGORIES_SCHEDULE_RENAMED_TITLES,
    ...BUDGET_RENAMED_CARD_TITLES,
    "Tutorial Trello AMS": BOARD_TUTORIAL_CARD_TITLE,
  },
};
