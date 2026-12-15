export const stages = [
  {
    number: "01",
    title: "Empieza con tu comunidad",
    kicker: "Antes de pedir una fecha",
    intro:
      "Participa como voluntario, aprende cómo funciona una competencia y reúne un equipo que pueda compartir responsabilidades.",
    items: [
      "Si tu ciudad o municipio es nuevo, prepara evidencia de al menos 15 speedcubers activos: reuniones, competencias locales o participaciones recientes.",
      "Propón un alcance realista: cupo, estaciones y categorías se revisan según la experiencia de tu equipo.",
      "Identifica al delegado de tu región y prepara una presentación breve de tu idea.",
    ],
    source: "Política de Elegibilidad §1.3–1.4 · Handbook pp. 6–7, 11–12",
  },
  {
    number: "02",
    title: "Planea con tiempo",
    kicker: "Primera conversación con el delegado",
    intro:
      "Lleva tu ciudad, meses tentativos, experiencia del equipo y una posible sede. Coordinar una fecha y contar con un delegado son parte del proceso.",
    items: [
      "Debutante y Avanzado: solicita una fecha con al menos 3 meses de anticipación.",
      "Experto, Maestro y Leyenda: el mínimo indicado es de 2 meses.",
      "El calendario muestra opciones; consultar o solicitar una fecha no equivale a que la competencia esté aprobada.",
    ],
    source: "Política de Elegibilidad §1.2 y §3 · Handbook p. 11",
  },
  {
    number: "03",
    title: "Encuentra una sede viable",
    kicker: "Revisen el espacio y los costos",
    intro:
      "Busca accesibilidad, buena iluminación blanca y espacio para competir, esperar y recibir acompañantes.",
    items: [
      "Consulta al delegado antes de pedir permisos o contratos. Después, documenta el acuerdo firmado con fechas, horarios y condiciones.",
      "La sede debe ser gratuita, en especie o no exceder el 15% del ingreso por registros. Un patrocinador puede cubrir la totalidad o diferencia antes del anuncio.",
      "Considera mesas, sillas, electricidad, baños y las áreas de mezcla, resultados y público.",
    ],
    source: "Política de Elegibilidad §2 · Handbook pp. 11–14, 17–19",
  },
  {
    number: "04",
    title: "Haz un presupuesto transparente",
    kicker: "Organizar es trabajo voluntario",
    intro:
      "Planea los gastos, conserva comprobantes y acuerda quién lleva el control. La organización no se plantea como una fuente de salario.",
    items: [
      "Incluye sede, equipo, impresiones, traslados y las cuotas WCA y AMS aplicables.",
      "Según la política entregada: presupuesto de 5% WCA y 5% AMS; si la inscripción es de $200 MXN o menos, $20 por competidor cubren ambas cuotas.",
      "Revisa las condiciones específicas de viáticos con el delegado; no uses recursos del evento para beneficio personal.",
    ],
    source: "Política de Elegibilidad §1.5–1.6 y §4 · Código AMS §4",
  },
  {
    number: "05",
    title: "Prepara la operación",
    kicker: "Con el proyecto y las tareas acordadas",
    intro:
      "Distribuye responsables y prepara el evento junto al delegado: la logística es tarea del equipo organizador.",
    items: [
      "Coordina el horario, grupos, jueces, runners y mezcladores. Confirma el equipo y capacita al staff.",
      "Alinea el registro, la comunicación con competidores y el tutorial para quienes compiten por primera vez.",
      "Respeta la confidencialidad de datos y conversaciones internas. El delegado supervisa las reglas y la gestión de incidentes.",
    ],
    source: "Handbook pp. 7–10, 23–38 · Código AMS §3 y §5",
  },
  {
    number: "06",
    title: "Cierra y mejora",
    kicker: "Durante y después de la competencia",
    intro:
      "Cuida la experiencia de participantes y voluntarios, resuelve pendientes y registra lo aprendido para el siguiente evento.",
    items: [
      "Organizadores y delegados entregan gastos y comprobantes dentro de los 3 días posteriores al cierre.",
      "Entrega el remanente al delegado principal para su custodia; su uso posterior tiene condiciones en la política.",
      "Recoge retroalimentación y revisa con el equipo qué funcionó y qué deben mejorar.",
    ],
    source: "Política de Elegibilidad §4.3–4.6 · Handbook pp. 39–40",
  },
] as const;
export const preparationItems = [
  "Tenemos un equipo y una comunidad identificada.",
  "Podemos proponer fechas con suficiente anticipación.",
  "Identificamos una sede posible y un presupuesto inicial.",
  "Sabemos qué consultar con el delegado antes de avanzar.",
] as const;
export const documents = [
  {
    title: "Organizer Handbook",
    version: "WCA · 30 noviembre 2026",
    description: "Equipo, sede, logística y aprendizaje después del evento.",
    file: "organizer-handbook.pdf",
  },
  {
    title: "Política de Elegibilidad",
    version: "AMS · v1.2 · 2 marzo 2026",
    description: "Plazos, comunidad local, sede y transparencia financiera.",
    file: "politica-elegibilidad.pdf",
  },
  {
    title: "Código AMS",
    version: "AMS · v1.1 · 11 julio 2024",
    description: "Conducta y responsabilidades de miembros y afiliados.",
    file: "codigo-ams.pdf",
  },
] as const;
