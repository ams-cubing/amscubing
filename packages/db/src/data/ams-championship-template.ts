/** AMS championship org board template (based on Mexican Championship 2027). */

import {
  BOARD_TUTORIAL_CARD,
  CUSTOM_EMAIL_CARD_TITLE,
  DELEGATE_REPORT_CARD,
  EQUIPMENT_CARD,
  SCRAMBLE_GENERATION_CARD,
  ORGANIZER_DUTIES_CARD_TITLE,
  ORGANIZER_DUTIES_CHECKLIST_TITLE,
  ORGANIZER_RESOURCES_CARD,
  PHASE_LABELS,
  RETIRED_TEMPLATE_CHECKLISTS,
  SOCIAL_PUBLISH_CARD,
  STAFF_COURSE_URL,
  TEMPLATE_LISTS,
  VENUE_PERMISSION_CARD_TITLE,
  WCA_RESULTS_CARD,
  WCA_WEBSITE_CARD,
  type TemplateListTitle,
} from "./ams-board-template";
import type {
  BoardTemplateCard,
  BoardTemplateDefinition,
} from "./board-templates";

/** Championship mid-stage budget card (ledger + receipts Drive). */
export const CHAMPIONSHIP_BUDGET_MID_CARD_TITLE = "Manejo de fondos del evento";
/** Championship sponsors card title. */
export const CHAMPIONSHIP_BUDGET_SPONSORS_CARD_TITLE = "Contactar patrocinadores";
/** Championship plan budget card (MC2027 title). */
export const CHAMPIONSHIP_BUDGET_PLAN_CARD_TITLE =
  "Excel de costos y viabilidad";
/** Championship final budget card (MC2027 title). */
export const CHAMPIONSHIP_BUDGET_FINAL_CARD_TITLE =
  "Generar un resumen financiero del evento";

/** Championship post-competition thank-you / quality survey card. */
export const CHAMPIONSHIP_FINAL_EMAIL_CARD_TITLE =
  "Correo informativo y agradecimiento a competidores y staff";

/** Championship pre-competition informative email card. */
export const CHAMPIONSHIP_INFORMATIVE_EMAIL_CARD_TITLE =
  "Mantener interés y claridad con los competidores";

/** Championship counterpart of `RESULTS_ENTRY_CARD_TITLE` (incidents table). */
export const CHAMPIONSHIP_RESULTS_ENTRY_CARD_TITLE =
  "Subir resultados en la WCA Live";

/** Merged categories + schedule card title used on championship boards. */
export const CHAMPIONSHIP_CATEGORIES_SCHEDULE_CARD_TITLE =
  "Categorías y Horario";

/** Area labels must not reuse phase colors: readiness and card dimming read phases by color. */
const AREA_LABELS = [
  { name: "Logística", color: "#9f8fef", key: "logistics" as const },
  { name: "Comunicación", color: "#94c748", key: "communication" as const },
  { name: "Staff", color: "#fea362", key: "staff" as const },
  { name: "Finanzas", color: "#216e4e", key: "finance" as const },
  {
    name: "Registro y atención",
    color: "#0055cc",
    key: "registration" as const,
  },
  { name: "Captura", color: "#579dff", key: "scoring" as const },
  {
    name: "Bienestar de staff",
    color: "#4bce97",
    key: "staff_wellbeing" as const,
  },
  { name: "Streaming", color: "#974f0c", key: "streaming" as const },
] as const;

export const CHAMPIONSHIP_LABELS = [...PHASE_LABELS, ...AREA_LABELS] as const;

type ChampionshipLabelKey = (typeof CHAMPIONSHIP_LABELS)[number]["key"];

type ChampionshipCard = BoardTemplateCard<
  ChampionshipLabelKey,
  TemplateListTitle
>;

export const CHAMPIONSHIP_TEMPLATE_BOARD_NAME =
  "Plantilla AMS — Organización de campeonato";

/** Championship counterparts of `STAFF_PLANNING_CARD_TITLE` / `STAFF_TRAINING_CARD_TITLE`. */
export const CHAMPIONSHIP_STAFF_PLANNING_CARD_TITLE =
  "Construir un equipo de staff";
export const CHAMPIONSHIP_STAFF_TRAINING_CARD_TITLE =
  "Preparación y capacitación de staff";

/** Pre-announce staff training plan card (MC2027 title). */
export const CHAMPIONSHIP_STAFF_PLAN_CARD_TITLE = "Capacitación de staff";

/** Old / variant titles left on boards after sync; seed deletes them. */
export const CHAMPIONSHIP_RETIRED_CARD_TITLES = [
  "Establecer las bases técnicas del campeonato",
  "Definir y asegurar la sede ideal para el campeonato",
  "Elaborar un plano funcional de la sede",
  "Estimar y planear necesidades financieras clave",
  "Buscar alianzas que aporten recursos o visibilidad",
  "Asegurar un manejo claro de los fondos del evento",
  "Excel de costos y viabilidad de la competencia",
  "Buscar patrocionos",
  "Categorías y horario",
  "Drive Documentación",
  CUSTOM_EMAIL_CARD_TITLE,
] as const;

export const CHAMPIONSHIP_BUDGET_RENAMED_CARD_TITLES = {
  "Presupuesto de la competencia": CHAMPIONSHIP_BUDGET_PLAN_CARD_TITLE,
  "Informe final de costos": CHAMPIONSHIP_BUDGET_FINAL_CARD_TITLE,
} as const;

export const CHAMPIONSHIP_TEMPLATE_CARDS: ChampionshipCard[] = [
  {
    title: ORGANIZER_DUTIES_CARD_TITLE,
    list: "Por Hacer",
    labels: ["pre_organization"],
    description:
      "**Objetivo:** Que los organizadores conozcan a profundidad sus obligaciones y responsabilidades en las competencias.\n\n**Paso 1:** En la sección **Roles de los organizadores** de esta tarjeta, cada organizador describe qué va a cubrir (sede, inscripción, staff, premios, difusión, etc.).\n\n**Paso 2:** Ingresa al formulario adjunto en esta tarjeta y lee detenidamente todos los apartados de las [**Responsabilidades del Organizador**](https://forms.gle/2uGNa6VS92zWZQ8L7). Deberás aceptar cada una de ellas y enviar la encuesta utilizando el mismo correo con el que ingresaste a este tablero.\n\nUna vez que **todos los organizadores envíen sus formularios firmados**, puedes mover esta tarjeta a **“Hecho”** / **Aprobado**.\n\n**Confidencialidad:** Correos y fechas de nacimiento de competidores, presupuestos, contratos de sede, acuerdos de patrocinio y discusiones internas con el delegado son solo del equipo organizador. No compartas fuera del equipo nada que no esté en anuncios públicos o en la página WCA.\n\n**Nota:** Si tienes alguna duda o no estás de acuerdo con alguna de las responsabilidades, comunícate directamente con tu delegado.\n\n**Nota:** Si eres **menor de edad**, deberás incluir en el formulario la [**carta responsiva**](https://drive.google.com/file/d/17HTATkxobh5BxdxIV-V0w9Cux_L3TjxG/view?usp=drive_link) **firmada por tu tutor legal**.",
    checklist: {
      title: ORGANIZER_DUTIES_CHECKLIST_TITLE,
      items: [],
    },
  },
  {
    title: "Convocatoria organizadores",
    list: "Por Hacer",
    labels: ["pre_announce"],
    description:
      "Preparar convocatoria para personas que estén interesadas en organizar la competencia.\n\nIncluir:\n\n- Experiencia\n- Conocimientos\n- Equipo al que le gustaría pertenecer\n- Alguna idea o trabajo que te gustaría aportar",
  },
  {
    title: CHAMPIONSHIP_CATEGORIES_SCHEDULE_CARD_TITLE,
    list: "Por Hacer",
    labels: ["pre_announce", "scoring"],
    description:
      "**Objetivo:** Definir el formato técnico del campeonato antes del anuncio.\n\n**Pasos:**\n\n1. Determina las categorías, rondas, cortes, límites y tiempos de clasificación.\n2. Define el número de zonas de competencia y de estaciones por zona (p. ej. zonas en el área principal y una en el área silenciosa).\n3. Elabora el horario de todos los días del campeonato. Procura que la hora de inicio sea la misma todos los días para que el staff tenga la misma logística de llegada.\n4. Considera en el horario la inauguración, el registro, la comida, las finales y la premiación.\n5. Comparte aquí la versión final de categorías y horario para su aprobación.\n\n**Nota:** Revisa con los delegados el tabulador de delegados por número de competidores y estaciones.",
    attachments: [
      {
        name: "Cálculo de horarios",
        url: "https://docs.google.com/spreadsheets/d/192O8wqPQooYoXJBC9iF2-Q0EJ7k40Y_0m6iawqL7UY4/edit?usp=sharing",
      },
      {
        name: "Categorías",
        url: "https://docs.google.com/spreadsheets/d/1cUFXbyrLA1NhRZTpia9g-U6KC-BKv44b/edit?usp=sharing&ouid=115645000405842078592&rtpof=true&sd=true",
      },
    ],
  },
  {
    title: VENUE_PERMISSION_CARD_TITLE,
    list: "Por Hacer",
    labels: ["pre_announce", "logistics"],
    description:
      "**Objetivo:** Encontrar una sede que cumpla los requisitos de la WCA y la capacidad del campeonato.\n\n**Pasos:**\n\n1. Busca un lugar adecuado para el número de competidores, zonas y espectadores esperados (referencia: al menos **4 m² por competidor**).\n2. **Consulta a tu delegado antes** de pedir permiso o firmar. El oficio debe firmarlo un adulto.\n3. Ten contacto oficial con la sede y deja constancia escrita del acuerdo (costo, depósito, seguro si aplica, cancelación, montaje/desmontaje).\n4. Completa la sección **Datos de la sede** de esta tarjeta con el nombre de la sede, dirección, link de Google Maps, encargado, mobiliario y condiciones del acuerdo.\n5. Adjunta el oficio firmado de la sede.",
    checklist: {
      title: "Requisitos de la sede",
      items: [
        "Consulté al delegado antes de pedir permiso o firmar",
        "Lugar cerrado",
        "Iluminación suficiente y blanca",
        "Accesible mediante transporte público",
        "Suministro de electricidad",
        "Sanitarios con insumos",
        "Sistema de audio",
        "WiFi o acceso a Internet",
        "Espacio aproximado ≥ 4 m² por competidor",
        "Costos, depósito, seguro y cancelación revisados con el delegado",
        "Horarios de montaje y desmontaje acordados",
        "Tener oficio firmado de la sede",
      ],
    },
    attachments: [
      {
        name: "Plantilla de Oficio de Sede",
        url: "https://docs.google.com/document/d/1iHgjFPvigrf5QaULEmRKYaDvSPaxOFJg/edit?usp=sharing&ouid=115645000405842078592&rtpof=true&sd=true",
      },
    ],
  },
  {
    title: "Mapeo de sede",
    list: "Por Hacer",
    labels: ["pre_announce", "logistics"],
    description:
      "**Objetivo:** Tener un mapeo de la sede con la disposición de todas las áreas cumpliendo la [**WCA Scramble Accountability Policy (WSAP)**](https://documents.worldcubeassociation.org/documents/policies/external/Scramble%20Accountability.pdf).\n\nConsidera:\n\n- Zonas de competencia (principal y silenciosa; mínimo 1.5 m respecto a espectadores)\n- Zona de entrega de cubos\n- Zona de mezcla (barrera visual: no ver cubos mezclados)\n- Zona de espera (espalda a las estaciones si no hay barrera; en finales, aislar a quienes aún no compiten)\n- Zona de espectadores\n- Zona de registro\n- Zona de captura\n- Zona de staff\n- Zona de streaming\n- Zona de patrocinadores y convivencia\n\n**Secreto de mezclas:** En rondas estacionarias coordina con el delegado la supervisión. Todo el equipo debe conocer la WSAP.\n\nSube el mapeo final en JPG o PNG (además del archivo editable) para que todos puedan consultarlo.",
  },
  {
    title: CHAMPIONSHIP_BUDGET_PLAN_CARD_TITLE,
    list: "Por Hacer",
    labels: ["pre_announce", "finance"],
    description:
      "**Objetivo:** Definir los posibles gastos y prever las fuentes de ingreso (patrocinios, inscripción, etc.).\n\nArma escenarios con distintos números de inscritos y responde:\n\n- ¿Cuál es el número mínimo de competidores para poder llevar a cabo el campeonato?\n- Con ese mínimo, ¿qué costos se cubren?\n- ¿Qué pasa si no se alcanza el mínimo?\n\nCompleta la sección **Presupuesto** de esta tarjeta (o sube aquí la hoja de costos de respaldo) y las conclusiones para su aprobación. **No se puede realizar ningún gasto sin la aprobación de un delegado.**\n\n**Ética financiera (Code of Ethics):** No puedes obtener lucro personal por organizar. Una vez anunciado, el equipo debe celebrar aunque haya pérdida; si no se cubre con remanentes previos, el delegado/AMS coordinan con el WCA Financial Committee (WFC).",
  },
  {
    title: "Definir las categorías con costo extra",
    list: "Por Hacer",
    labels: ["pre_announce", "finance"],
    description:
      "**Objetivo:** Decidir qué categorías tendrán un costo de inscripción adicional.\n\nSi es necesario, levanta una encuesta con la comunidad y comparte aquí los resultados y la decisión final.",
  },
  {
    title: CHAMPIONSHIP_BUDGET_SPONSORS_CARD_TITLE,
    list: "Por Hacer",
    labels: ["pre_announce", "finance", "communication"],
    description:
      "**Objetivo:** Conseguir patrocinadores o aliados que reduzcan costos o den visibilidad al campeonato.\n\nContacta marcas o negocios locales interesados en patrocinar o apoyar. Registra cada patrocinador en la sección **Patrocinios** de esta tarjeta (nombre, logo, tipo de patrocinio en efectivo o en especie, monto si aplica y condiciones).",
    checklist: {
      title: "Checklist",
      items: ["Armar propuesta de patrocinio", "Contactar marcas"],
    },
  },
  {
    title: "Definir bases de patrocinadores",
    list: "Por Hacer",
    labels: ["pre_announce", "finance"],
    description:
      "**Objetivo:** Acordar con la sede qué tipo de patrocinadores se aceptan.\n\nDocumenta aquí las restricciones (p. ej. que se alineen a una imagen inclusiva y familiar) y los espacios disponibles para patrocinadores en la sede.",
  },
  {
    title: CHAMPIONSHIP_STAFF_PLAN_CARD_TITLE,
    list: "Por Hacer",
    labels: ["pre_announce", "staff"],
    description:
      "**Objetivo:** Tener listo el plan para capacitar al staff del campeonato.\n\nLa capacitación base es el curso de Staff de la AMS. Agrega las fechas de cada actividad en el checklist.",
    checklist: {
      title: "Actividades y fechas",
      items: [
        "Elaborar borrador de la capacitación de staff",
        "Hacer adecuaciones en el borrador",
        "Preparar recursos didácticos para la capacitación",
        "Preparar sitio web",
        "Hacer adecuaciones finales",
      ],
    },
    attachments: [
      {
        name: "Curso de Staff AMS",
        url: STAFF_COURSE_URL,
      },
    ],
  },
  {
    title: "Diseñar logo del evento",
    list: "Por Hacer",
    labels: ["pre_announce", "communication"],
    description:
      "Crear un logo atractivo que represente el evento a nivel nacional.",
  },
  {
    title: "Presentación del logo",
    list: "Por Hacer",
    labels: ["pre_announce", "communication"],
    description: "Presentar el logo al público de manera atractiva.",
  },
  {
    title: "Diseño de banners página de WCA",
    list: "Por Hacer",
    labels: ["pre_announce", "communication"],
    description:
      "Diseñar los banners e imágenes para las pestañas del sitio del campeonato en la WCA.",
  },
  {
    title: "Póster o video anunciando el campeonato",
    list: "Por Hacer",
    labels: ["pre_announce", "communication"],
    description:
      "Hacer publicaciones en redes sociales, preparando contenido visual e informativo para el anuncio.",
  },
  {
    ...WCA_WEBSITE_CARD,
    labels: ["pre_announce", "communication", "scoring"],
    description:
      "**Objetivo:** Tener lista la competencia en el sitio web de la WCA para su anuncio.\n\n**Paso 1.-** Solicita a tu delegado la creación del sitio de la competencia. Entra a tu perfil de la WCA y en la sección **Competitions → My Competitions** encontrarás la web de la competencia.\n\n**Paso 2.-** Coloca toda la información de la competencia. Puedes usar de referencia una competencia reciente en México y rellenar todos los datos. Revisa que todo esté correcto.\n\n- El **ID**, **Name** y **Nickname** deben ser idénticos (excepto si son más de 30 caracteres).\n- Revisa que la dirección, mapa y coordenadas estén exactamente correctos.\n- Los campos **Razón de nombre** y **Comentarios finales** deben ser llenados en **inglés**.\n- Todas las secciones de texto deben estar en **Español e Inglés**.\n\n**Paso 3.-** Edita la información de eventos y horarios.  \nEn **Edit → Manage Events → Manage Schedule**, debes agregar las categorías, rondas y horarios según lo aceptado en la tarjeta de **Categorías y Horario**.\n\n**Paso 4.-** Añade pestañas con información adicional.  \nEn **Manage Tab** puedes agregar pestañas con información adicional (Cómo llegar, recomendaciones de hospedaje, patrocinadores). Recuerda que todo debe ir en **inglés y español**.\n\n**Paso 5.-** Guarda la URL pública de la competencia en la sección **URL WCA** de esta tarjeta (queda sincronizada con el calendario AMS; si la competencia ya es pública, la tarjeta pasa a **Hecho** automáticamente).\n\n**Nota:** Si tu competencia tiene alguna condición especial como:\n\n- Registro por depósito\n- Donaciones activadas\n- Políticas de Check-In obligatorias (Regla 2k1)\n- Políticas de acompañantes\n\nDeberás colocarlas en la sección de **Extra Registration Requirements**; de lo contrario, puedes dejar esa sección vacía.",
  },
  {
    title: "Aviso de filmación",
    list: "Por Hacer",
    labels: ["pre_announce", "communication"],
    description:
      "El sitio web del campeonato debe presentar la siguiente notificación:\n\n_**AVISO DE FILMACIÓN Y FOTOGRAFÍA**_\n\nEn este evento se tomarán fotografías y videos que podrán ser usados por la AMS con fines de promoción, documentación y difusión de nuestras actividades.\n\nAl asistir, usted autoriza el uso de su imagen en los términos de nuestro Aviso de Privacidad.\n\n📄 Consúltelo aquí 👉 [https://www.amscubing.org/aviso-de-privacidad](https://www.amscubing.org/aviso-de-privacidad)",
  },
  {
    ...SOCIAL_PUBLISH_CARD,
    labels: ["pre_announce", "communication"],
  },
  {
    title: CHAMPIONSHIP_STAFF_PLANNING_CARD_TITLE,
    list: "Por Hacer",
    labels: ["post_announce", "staff", "staff_wellbeing"],
    description: `**Objetivo:** Identificar y contactar organizadores y staff clave con experiencia o compromiso.\n\nPublica en las redes del evento un formulario para los competidores interesados en ser staff y registra al equipo en la sección **Staff** de esta tarjeta. Comparte el curso de [**Capacitación de Staff**](${STAFF_COURSE_URL}) certificado por la AMS.`,
  },
  {
    title: CHAMPIONSHIP_STAFF_TRAINING_CARD_TITLE,
    list: "Por Hacer",
    labels: ["post_announce", "staff", "staff_wellbeing"],
    description: `**Objetivo:** Capacitar al staff nuevo y preparar los beneficios de staff.\n\nTodos los voluntarios deben estar capacitados y certificados por la AMS. Revisa en la sección **Staff** de esta tarjeta quién ya completó el curso de [**Capacitación de Staff**](${STAFF_COURSE_URL}) y documenta los beneficios acordados (comida, hidratación, registro gratuito, regalo, etc.).`,
    attachments: [
      {
        name: "Instrucciones para jueces",
        url: "https://drive.google.com/file/d/1tfG-t7P9VvF90ZdXMX5nJkQkxAcVm_2t/view?usp=sharing",
      },
    ],
  },
  {
    title: "Abrir el registro y asegurar el control de pagos",
    list: "Por Hacer",
    labels: ["post_announce", "finance", "registration"],
    description:
      "**Objetivo:** Gestionar las inscripciones y confirmar los pagos.\n\n**Autorización:** No toques registros en la WCA sin permiso explícito de tu delegado. Procesa pendientes con prontitud. Si el cupo se llena, la lista de espera se acepta en el orden en que se completó el registro (pago incluido).\n\nAntes de aceptar a un competidor, verifica su pago y su WCA ID. Acepta registros únicamente dentro de las fechas publicadas en la WCA.",
  },
  {
    title: "Establecer comunicación clara con posibles competidores",
    list: "Por Hacer",
    labels: ["post_announce", "registration"],
    description:
      "Responder dudas, correos y mensajes de los competidores y sus acompañantes.",
  },
  {
    title: CHAMPIONSHIP_INFORMATIVE_EMAIL_CARD_TITLE,
    list: "Por Hacer",
    labels: ["post_announce", "registration", "communication"],
    description:
      "Continuar la promoción y enviar los correos informativos importantes (horario de registro, requisitos de acceso, identificación para nuevos competidores, cambios importantes) desde la sección **Correo informativo** de esta tarjeta (donde también puedes descargar el CSV de registro). Cada destinatario recibe su propio correo (equivalente a **CCO**).",
    attachments: [
      {
        name: "Plantilla de Correo Informativo",
        url: "https://docs.google.com/document/d/1yQMBQY1mR4Zw3aqO8GdaB7bOkcG1wOSC/edit?usp=sharing&ouid=115645000405842078592&rtpof=true&sd=true",
      },
    ],
  },
  {
    title: "Diseño y papelería",
    list: "Por Hacer",
    labels: ["post_announce", "communication"],
    description:
      "**Diseños necesarios:**\n\n- Gafetes (deben incluir el ID del competidor)\n- Diplomas de ganador\n- Reconocimientos de participación\n- Otros (señalética, posters, etc.)",
    attachments: [
      {
        name: "Generador de Certificados y Gafetes",
        url: "https://certificados.cubingmexico.net/sign-in",
      },
    ],
  },
  {
    title: "Asegurar el mobiliario adicional necesario",
    list: "Por Hacer",
    labels: ["post_announce", "logistics", "finance"],
    checklist: {
      title: "Checklist",
      items: [
        "Estimar el número de sillas y mesas extra necesarias para llevar a cabo la competencia",
        "Cotizar precio y disponibilidad de mobiliario",
      ],
    },
  },
  {
    title: "Planear y adquirir materiales clave para la competencia",
    list: "Por Hacer",
    labels: ["post_announce", "finance", "logistics"],
    description:
      "Comprar papelería, etiquetas, gafetes, señalización, etc. Todos los gastos deben comprobarse con ticket, factura o nota.",
  },
  {
    ...EQUIPMENT_CARD,
    labels: ["post_announce", "logistics"],
  },
  {
    title: "Preparar equipo necesario y planear el streaming",
    list: "Por Hacer",
    labels: ["post_announce", "logistics", "streaming"],
    description:
      "Verificar qué equipo será necesario (cámaras, computadoras, internet, audio) y planear la logística para la transmisión del campeonato.",
  },
  {
    title: "Formar grupos de competidores para cada ronda",
    list: "Por Hacer",
    labels: ["post_announce", "scoring", "staff"],
    description:
      "Establecer los grupos y zonas de la competencia y asignar las tareas de staff. Se recomienda usar Groupifier; consulta con los delegados antes de imprimir las papeletas.",
    attachments: [
      {
        name: "Introducción a Groupifier",
        url: "https://drive.google.com/file/d/1g-c-FKlteNpMq2WqefNmItSEgJ1iUwr3/view?usp=sharing",
      },
    ],
  },
  {
    ...SCRAMBLE_GENERATION_CARD,
    labels: ["post_announce", "scoring"],
  },
  {
    title: CHAMPIONSHIP_BUDGET_MID_CARD_TITLE,
    list: "Por Hacer",
    labels: ["post_announce", "finance"],
    description:
      "Llevar el registro de ingresos y egresos reales en la sección **Presupuesto** de esta tarjeta, con sus comprobantes (ticket, factura o nota) en la carpeta de Drive de costos del campeonato.",
  },
  {
    title: "Acondicionar la sede para la competencia",
    list: "Por Hacer",
    labels: ["during_competition", "logistics", "staff"],
    description:
      "Montar estaciones, señalización, mesas de espera y área de jueces.",
  },
  {
    title: "Hacer el registro en la competencia",
    list: "Por Hacer",
    labels: ["during_competition", "registration"],
    description:
      "Hacer registro en la competencia, entregar gafetes y kits de competidor.",
  },
  {
    title: "Supervisar el desarrollo continuo del evento",
    list: "Por Hacer",
    labels: ["during_competition", "logistics", "staff"],
    description:
      "Asegurar que el evento se mantenga en tiempo, ajustando si es necesario.",
  },
  {
    title: "Mantener la moral y la funcionalidad del staff",
    list: "Por Hacer",
    labels: ["during_competition", "staff", "staff_wellbeing"],
    description:
      "Supervisar que cada miembro esté en su rol y tomar acciones si falta alguien.",
  },
  {
    title: CHAMPIONSHIP_RESULTS_ENTRY_CARD_TITLE,
    list: "Por Hacer",
    labels: ["during_competition", "scoring", "staff"],
    description:
      "Asegurarse de que los resultados se suban en vivo en la WCA Live, con doble revisión de cada grupo capturado.\n\nRegistra en la sección **Incidencias** de esta tarjeta las incidencias de las papeletas. Si la sección falla, usa el Excel de incidencias enlazado en la tarjeta.",
  },
  {
    title: "Documentar y comunicar el evento en redes",
    list: "Por Hacer",
    labels: ["during_competition", "streaming", "communication"],
    description:
      "Compartir contenido del evento en vivo (fotos, historias, menciones).",
  },
  {
    title: "Desmontar y dejar limpia la sede",
    list: "Por Hacer",
    labels: ["during_competition", "staff", "logistics"],
    description: "Desarmar estaciones y dejar la sede como estaba.",
  },
  {
    title: CHAMPIONSHIP_FINAL_EMAIL_CARD_TITLE,
    list: "Por Hacer",
    labels: ["post_celebrate", "registration", "communication", "finance"],
    description:
      "Enviar el correo de agradecimiento desde la sección **Correo de agradecimiento** de esta tarjeta (incluye resumen de gastos y enlaces opcionales a encuesta, reconocimientos y fotos).",
    attachments: [
      {
        name: "Plantilla de Correo de Agradecimiento Post-Competencia",
        url: "https://docs.google.com/document/d/1hGkNz_hwaXkArgqhUFEiR0AZ10Qt1Yxk/edit?usp=sharing&ouid=102609333583581616395&rtpof=true&sd=true",
      },
    ],
  },
  {
    title: CHAMPIONSHIP_BUDGET_FINAL_CARD_TITLE,
    list: "Por Hacer",
    labels: ["post_celebrate", "finance"],
    description:
      "Cerrar el informe final con ingresos, egresos y saldos en la sección **Presupuesto** de esta tarjeta y anexar todos los comprobantes en la carpeta de Drive.",
  },
  {
    ...DELEGATE_REPORT_CARD,
    labels: ["post_celebrate", "scoring"],
  },
  {
    ...WCA_RESULTS_CARD,
    labels: ["post_celebrate", "scoring"],
  },
  BOARD_TUTORIAL_CARD,
  ORGANIZER_RESOURCES_CARD,
];

export const CHAMPIONSHIP_BOARD_TEMPLATE: BoardTemplateDefinition = {
  key: "championship",
  name: CHAMPIONSHIP_TEMPLATE_BOARD_NAME,
  labels: CHAMPIONSHIP_LABELS,
  lists: TEMPLATE_LISTS,
  cards: CHAMPIONSHIP_TEMPLATE_CARDS,
  retiredCardTitles: CHAMPIONSHIP_RETIRED_CARD_TITLES,
  retiredChecklists: RETIRED_TEMPLATE_CHECKLISTS,
  renamedCardTitles: {
    ...CHAMPIONSHIP_BUDGET_RENAMED_CARD_TITLES,
    "Elaborar un plan de capacitación de staff":
      CHAMPIONSHIP_STAFF_PLAN_CARD_TITLE,
    Categorías: CHAMPIONSHIP_CATEGORIES_SCHEDULE_CARD_TITLE,
    Horario: CHAMPIONSHIP_CATEGORIES_SCHEDULE_CARD_TITLE,
  },
};
