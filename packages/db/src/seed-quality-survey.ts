import "dotenv/config";

import { eq } from "drizzle-orm";

import { db } from "./index";
import { publishForm, type FormField } from "./forms";
import { amsForms } from "./schema";

export const QUALITY_SURVEY_SLUG = "encuesta-de-calidad";

const LIKERT_COLUMNS = [
  { id: "strongly_disagree", label: "Muy en desacuerdo" },
  { id: "disagree", label: "En desacuerdo" },
  { id: "agree", label: "De acuerdo" },
  { id: "strongly_agree", label: "Muy de acuerdo" },
];

export const QUALITY_SURVEY_FIELDS: FormField[] = [
  // Sección 1: Tipo de asistencia
  {
    id: "attendance_role",
    type: "single_choice",
    label: "Tu asistencia a la competencia fue como:",
    required: true,
    options: [
      { id: "competitor", label: "Competidor" },
      { id: "staff_competitor", label: "Staff / Competidor" },
      { id: "staff_non_competitor", label: "Staff / No Competidor" },
      { id: "spectator", label: "Espectador / Acompañante" },
    ],
  },

  // Sección 2: Experiencia como miembro del staff (solo Staff)
  {
    id: "sec_staff",
    type: "section",
    label: "Cuéntanos sobre tu experiencia como miembro del staff:",
    helpText:
      "Comparte brevemente cómo fue tu participación, qué funciones realizaste y cómo te sentiste durante el evento. Tu opinión nos ayudará a mejorar la capacitación y gestión del staff en futuras competencias.",
    required: false,
    visibleWhen: {
      fieldId: "attendance_role",
      optionIds: ["staff_competitor", "staff_non_competitor"],
    },
  },
  {
    id: "staff_aspects",
    type: "matrix",
    label:
      "Con base en tu experiencia como miembro del staff, evalúa los siguientes aspectos del evento:",
    helpText:
      "Marca la opción que mejor refleje tu nivel de acuerdo con cada enunciado.",
    required: true,
    rows: [
      {
        id: "staff_food",
        label: "La comida proporcionada para el staff fue adecuada",
      },
      {
        id: "staff_assignments",
        label: "Las asignaciones y horarios del staff fueron claros y justos",
      },
      {
        id: "staff_valued",
        label: "Me sentí valorado y apoyado por el equipo organizador",
      },
      {
        id: "staff_training",
        label: "Recibí una capacitación clara antes o durante la competencia",
      },
    ],
    columns: LIKERT_COLUMNS,
  },
  {
    id: "staff_enjoyment",
    type: "scale",
    label:
      "En general, ¿Qué tanto disfrutaste tu experiencia como miembro del staff?",
    helpText:
      "Valora tu experiencia en una escala del 1 al 5, donde 1 significa “Nada” y 5 significa “Mucho”.",
    required: true,
    min: 1,
    max: 5,
    minLabel: "Nada",
    maxLabel: "Mucho",
  },
  {
    id: "staff_again",
    type: "single_choice",
    label:
      "¿Te gustaría volver a participar como staff en una futura competencia?",
    required: true,
    options: [
      { id: "yes", label: "Sí" },
      { id: "no", label: "No" },
      { id: "maybe", label: "Tal vez" },
    ],
  },
  {
    id: "staff_least_liked",
    type: "long_text",
    label: "¿Qué fue lo que menos te agradó de tu experiencia como staff? (Opcional)",
    helpText:
      "Por favor, describe cualquier situación, área de mejora o aspecto que consideres importante señalar.",
    required: false,
  },
  {
    id: "staff_recommendations",
    type: "long_text",
    label:
      "¿Tienes alguna recomendación para mejorar la experiencia del staff en futuras competencias? (Opcional)",
    helpText:
      "Tu opinión es valiosa para seguir fortaleciendo nuestro equipo de trabajo.",
    required: false,
  },

  // Sección 3: Proceso de registro (solo Competidor y Staff / Competidor)
  {
    id: "sec_registration",
    type: "section",
    label:
      "Cuéntanos sobre tu experiencia con el proceso de registro a la competencia:",
    helpText:
      "Puedes mencionar aspectos como claridad en la información, facilidad del sistema, tiempos de respuesta, entre otros.",
    required: false,
    visibleWhen: {
      fieldId: "attendance_role",
      optionIds: ["competitor", "staff_competitor"],
    },
  },
  {
    id: "discovery_channel",
    type: "single_choice",
    label: "¿Cómo te enteraste de la competencia?",
    helpText:
      "Selecciona la opción que mejor describa cómo recibiste la información:",
    required: true,
    allowOther: true,
    options: [
      { id: "wca_site", label: "Sitio de la WCA" },
      { id: "ams_social", label: "Redes sociales de la AMS" },
      { id: "fb_torneo_rubik", label: "Página de Facebook de Torneo de Rubik" },
      { id: "friends", label: "Recomendación de amigos o conocidos" },
      { id: "team", label: "A través de tu Team" },
      { id: "previous_event", label: "Evento anterior" },
    ],
  },
  {
    id: "registration_aspects",
    type: "matrix",
    label: "Califica tu experiencia con el proceso de registro de la competencia:",
    helpText: "Selecciona una opción según tu nivel de satisfacción:",
    required: true,
    rows: [
      {
        id: "reg_info",
        label: "La información para inscribirse fue clara y oportuna",
      },
      {
        id: "reg_cost",
        label: "El costo de la inscripción fue adecuado",
      },
      {
        id: "reg_checkin",
        label: "El registro y la asignación de grupos el día del evento fueron ágiles",
      },
    ],
    columns: LIKERT_COLUMNS,
  },
  {
    id: "registration_comments",
    type: "long_text",
    label:
      "¿Tienes algún comentario adicional sobre el proceso de registro? (Opcional)",
    helpText:
      "Puedes compartir sugerencias, observaciones o cualquier aspecto que consideres importante.",
    required: false,
  },

  // Sección 4: Impresiones generales sobre la competencia
  {
    id: "sec_general_impressions",
    type: "section",
    label: "Cuéntanos tus impresiones generales sobre la competencia:",
    helpText:
      "Comparte tus opiniones, experiencias y cualquier aspecto que te haya llamado la atención durante el evento.",
    required: false,
  },
  {
    id: "competition_aspects",
    type: "matrix",
    label: "Evalúa los siguientes aspectos de la competencia:",
    helpText:
      "Marca la opción que mejor refleje tu nivel de acuerdo con cada enunciado.",
    required: true,
    rows: [
      {
        id: "comp_welcome",
        label: "Me sentí bienvenido durante la competencia",
      },
      {
        id: "comp_staff_org",
        label: "El staff y organizadores fueron amables y atentos",
      },
      {
        id: "comp_organized",
        label: "La competencia estuvo bien organizada",
      },
      {
        id: "comp_rules",
        label: "Las reglas y procedimientos fueron claros",
      },
      {
        id: "comp_schedule",
        label: "El horario de la competencia se cumplió adecuadamente",
      },
      {
        id: "comp_communication",
        label: "La comunicación antes y durante el evento fue efectiva",
      },
    ],
    columns: LIKERT_COLUMNS,
  },
  {
    id: "competition_most_liked",
    type: "long_text",
    label: "¿Qué fue lo que más te gustó de la competencia?",
    helpText:
      "Comparte los aspectos o momentos que consideraste positivos durante el evento.",
    required: true,
  },
  {
    id: "competition_comments",
    type: "long_text",
    label:
      "¿Tienes algún comentario o sugerencia adicional sobre la organización que desees compartir? (Opcional)",
    helpText: "Tu opinión nos ayuda a mejorar continuamente.",
    required: false,
  },

  // Sección 5: Evaluación de la Sede
  {
    id: "sec_venue",
    type: "section",
    label: "Evaluación de la Sede",
    helpText:
      "Responde las siguientes preguntas para evaluar las instalaciones y condiciones de la sede donde se realizó la competencia.",
    required: false,
  },
  {
    id: "venue_aspects",
    type: "matrix",
    label:
      "Evalúa los siguientes aspectos de la sede donde se realizó la competencia:",
    helpText:
      "Marca la opción que mejor refleje tu nivel de acuerdo o satisfacción en cada aspecto.",
    required: true,
    rows: [
      {
        id: "venue_location",
        label: "La ubicación de la sede fue accesible",
      },
      {
        id: "venue_facilities",
        label: "Las instalaciones se encontraron en buen estado y limpias",
      },
      {
        id: "venue_common_areas",
        label: "Las áreas comunes y de espera fueron cómodas",
      },
      {
        id: "venue_space",
        label: "La sede contó con espacio suficiente para los asistentes",
      },
      {
        id: "venue_atmosphere",
        label: "El ambiente general de la sede fue agradable",
      },
      {
        id: "venue_bathrooms",
        label: "La disponibilidad y estado de los sanitarios fue adecuada",
      },
      {
        id: "venue_temperature",
        label: "La temperatura del lugar fue cómoda",
      },
      {
        id: "venue_lighting",
        label: "La iluminación en el área de competencia fue adecuada",
      },
    ],
    columns: LIKERT_COLUMNS,
  },
  {
    id: "venue_recommend",
    type: "single_choice",
    label: "¿Recomendarías utilizar esta sede para futuras competencias?",
    helpText:
      "Tu respuesta nos ayudará a decidir si esta sede es adecuada para próximos eventos.",
    required: true,
    allowOther: true,
    options: [
      { id: "yes", label: "Sí" },
      { id: "no", label: "No" },
    ],
  },
  {
    id: "venue_comments",
    type: "long_text",
    label:
      "¿Tienes algún comentario o sugerencia adicional sobre la sede? (Opcional)",
    helpText:
      "Por favor, comparte cualquier observación que consideres relevante para mejorar la experiencia en futuras competencias.",
    required: false,
  },

  // Sección 6: Comentarios Generales
  {
    id: "sec_general",
    type: "section",
    label: "Comentarios Generales",
    helpText:
      "Utiliza este espacio para compartir cualquier comentario o sugerencia adicional que consideres relevante para la organización y desarrollo de futuras competencias.",
    required: false,
  },
  {
    id: "wca_competitions_last_2y",
    type: "single_choice",
    label:
      "¿A cuántas competencias oficiales avaladas por la WCA has asistido en los últimos 2 años?",
    helpText: "Indica el número aproximado.",
    required: true,
    options: [
      { id: "first", label: "Esta fue mi primera competencia" },
      { id: "1_to_5", label: "De 1 a 5" },
      { id: "5_to_10", label: "De 5 a 10" },
      { id: "more_than_10", label: "Más de 10" },
    ],
  },
  {
    id: "overall_rating",
    type: "scale",
    label: "En general, ¿Cómo calificas tu experiencia en el torneo?",
    helpText:
      "Selecciona la opción que mejor refleje tu nivel de satisfacción:",
    required: false,
    min: 1,
    max: 5,
    minLabel: "No me gustó",
    maxLabel: "Me gustó mucho",
  },
  {
    id: "travel_mode",
    type: "single_choice",
    label: "¿Cómo viajaste para asistir a la competencia?",
    helpText:
      "Selecciona la opción que mejor describa tu medio de transporte:",
    required: false,
    allowOther: true,
    options: [
      {
        id: "public_transit",
        label: "Transporte público (autobús, metro, etc.)",
      },
      { id: "private_car", label: "Vehículo particular" },
      { id: "interstate_bus", label: "Autobús (Desde otro Estado)" },
      { id: "flight", label: "Avión (Desde otro Estado / País)" },
      { id: "carpool", label: "Compartiendo transporte con alguien más" },
      { id: "walking", label: "A pie" },
    ],
  },
  {
    id: "general_suggestions",
    type: "long_text",
    label:
      "¿Tienes alguna otra sugerencia o comentario que pueda ayudarnos a mejorar futuras competencias? (Opcional)",
    helpText:
      "Tu opinión es muy valiosa para el crecimiento y perfeccionamiento de nuestros eventos.",
    required: false,
  },
];

async function main() {
  const title = "Encuesta de Calidad";
  const description =
    "Con la finalidad de mejorar la calidad de las competencias oficiales en México, realizamos esta encuesta para identificar los aciertos y áreas de oportunidad en los procesos de organización. Su opinión es fundamental para seguir creciendo como comunidad.";

  const existing = await db.query.amsForms.findFirst({
    where: eq(amsForms.slug, QUALITY_SURVEY_SLUG),
    columns: { id: true },
  });

  let formId: number;
  if (existing) {
    formId = existing.id;
    await db
      .update(amsForms)
      .set({
        title,
        description,
        requireSignIn: false,
        oneResponsePerUser: false,
        requireCompetition: true,
        draftFields: QUALITY_SURVEY_FIELDS,
        updatedAt: new Date(),
      })
      .where(eq(amsForms.id, formId));
  } else {
    const [created] = await db
      .insert(amsForms)
      .values({
        slug: QUALITY_SURVEY_SLUG,
        title,
        description,
        requireSignIn: false,
        oneResponsePerUser: false,
        requireCompetition: true,
        draftFields: QUALITY_SURVEY_FIELDS,
      })
      .returning({ id: amsForms.id });
    if (!created) throw new Error("No se pudo crear el formulario");
    formId = created.id;
  }

  const published = await publishForm(db, formId, null);
  console.log(
    `[seed-quality-survey] Publicado "${QUALITY_SURVEY_SLUG}" (id=${formId}, v${published.version})`,
  );
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
