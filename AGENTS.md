# AMS Cubing - Contexto Para Agentes

## Objetivo actual

`apps/web` es el reemplazo público de `amscubing.org`; el blog y los cursos viven en sus propias apps (`apps/blog`, `apps/courses`) y reemplazan las partes correspondientes del WordPress actual.

La home sigue la estructura visual del rediseño: hero, próximos torneos, ranking nacional, bloque breve de sobre nosotros, comunidad/testimonios, CTA y footer. No meter la página completa de Nosotros debajo del ranking. Header y footer mantienen las secciones del diseño: Home, Nosotros, Torneos, Blog y Cursos.

`/nosotros` es una página aparte. Ahí viven misión, visión, objetivos, planes, delegados WCA con foto/enlace oficial y momentos de comunidad.

## Roadmap relevante

- `apps/web` es la casa pública: portada, página Nosotros, delegados, contacto, cuenta/auth y enlaces a calendario, blog y cursos. En la portada no se muestran misión ni visión porque pertenecen a `/nosotros`.
- `apps/calendar` sigue siendo dueño del ciclo de vida de competencias. El espacio de organizadores es `/mis-competencias` (competencias, remanentes, correos pendientes y correo personalizado); la subnav del calendario y el menú de cuenta lo enlazan con sesión iniciada. `/panel` sigue siendo solo de delegados.
- La web solo debe leer competencias públicas con `competition.statusPublic = "announced"` y fechas futuras.
- El blog no se reconstruye dentro de `apps/web`: vive en `apps/blog` (`blog.amscubing.org`).
- Los cursos no se reconstruyen dentro de `apps/web`: viven en `apps/courses` (`cursos.amscubing.org`), que reemplaza al LMS de WordPress.
- WordPress queda como fuente de paridad de portada mientras se terminan redirecciones y contenido.
- Todo formulario público o envío de email nuevo debe usar el rate limit compartido (ver abajo).

## Arquitectura rápida

- Monorepo pnpm + Turbo.
- Apps:
  - `apps/web` (3000): sitio público Next.js y host canónico de auth.
  - `apps/calendar` (3001): calendario y panel de competencias.
  - `apps/boards` (3002): tableros de organización.
  - `apps/courses` (3003): cursos, lecciones, evaluaciones e inscripción; importador Sensei (`import:sensei`). Imágenes del editor de lecciones y de las preguntas (`CourseQuestion.images`) en UploadThing (`apps/courses/lib/uploadthing.ts`, ruta `courseImage`, requiere `UPLOADTHING_TOKEN`).
  - `apps/blog` (3004): entradas, editor visual, comentarios moderados; importador WordPress (`import:wordpress`). Imágenes del editor en UploadThing (`apps/blog/lib/uploadthing.ts`, requiere `UPLOADTHING_TOKEN`).
- Paquetes:
  - `@workspace/db`: Drizzle, schema y datos compartidos.
  - `@workspace/auth`: Better Auth y helpers de sesión.
  - `@workspace/ui`: componentes UI compartidos. Chrome global AMS vive aquí y lo usan todas las apps: `AmsSiteNav` + `AmsAccountMenu` (web), `AmsAppNav` (calendar, boards, blog, courses), `AmsHeaderNotifications` (bandeja; cada app pasa sus server actions creadas con `createNotificationHandlers` de `@workspace/auth/notifications`), `AmsSiteFooter` (todas menos boards, que es un espacio de trabajo a pantalla completa sin footer), `AmsAppSubnav` (subnavegación de blog y cursos), `AmsStatusPage` (401/403/404/500) y `AmsSignInLink` (botón de iniciar sesión que vuelve a la página actual; recibe la URL de `getCrossAppSignInUrl`). Todo botón de iniciar sesión usa `AmsSignInLink` (texto con `label`); `AmsSignInPrompt` lo envuelve. En rutas protegidas, `unauthorized()` es para quien no ha iniciado sesión y `forbidden()` para quien no tiene permiso. Competencias es ruta de `apps/web` (`/competencias`) con enlace al calendario.
  - Formularios con server actions: la acción recibe `(estado, formData)` y envuelve su lógica en `runAction` de `@workspace/server/action` (lanza `ActionError` para mensajes al usuario, devuelve `{ ok, message }`); el cliente usa `ActionForm` de `@workspace/ui/components/action-form`, que muestra el mensaje con un toast de sonner. Para avisos tras un `redirect` (`?guardado=1`) usa `SearchParamToast` dentro de `Suspense`. No usar banners `?error=`.
  - Blog y cursos usan `cacheComponents` como web/calendar/boards: datos sin caché van bajo `Suspense`/`loading.tsx`, sin `export const dynamic`/`runtime`; acceso denegado con `forbidden()`/`unauthorized()` (`authInterrupts`).
  - `@workspace/email`: envío de correos (Resend).
  - `@workspace/social`: publicación en Facebook/Instagram al anunciar competencias.
  - `@workspace/server`: utilidades solo de servidor compartidas por todas las apps:
    - `@workspace/server/log`: logger estructurado (`log.info/warn/error(evento, campos)`, una línea JSON). Usarlo en server actions y paquetes en lugar de `console.*`; los scripts CLI (`seed`, `migrate`, importadores) pueden seguir con `console`.
    - `@workspace/server/env`: validación de variables de entorno. Cada app la ejecuta en `instrumentation.ts` al arrancar; si agregas una variable nueva, declárala ahí, en el `turbo.json` de la app y en `.env.example`.
    - `@workspace/server/sentry` / `@workspace/server/sentry-build`: opciones compartidas de Sentry (`NEXT_PUBLIC_SENTRY_DSN` opcional; sin DSN el SDK no envía). Cada app tiene proyecto propio en la org `asociacion-mexicana-de-speedcu`, `instrumentation-client.ts` + `sentry.server.config.ts` / `sentry.edge.config.ts`, `withSentryConfig` en `next.config.mjs` y `onRequestError` en `instrumentation.ts`. Source maps en Vercel con `SENTRY_AUTH_TOKEN` + `SENTRY_ORG` + `SENTRY_PROJECT`.
    - `@workspace/server/pdf/letterhead`: documentos imprimibles tamaño carta con el membrete AMS en cada página (`createLetterheadDocument`, área segura `box`, `ensureSpace` para saltos de página, fuentes estándar). Todo PDF nuevo para imprimir debe usarlo. El membrete vive en `packages/server/assets/membrete-ams-carta.pdf`; si se reemplaza, corre `pnpm --filter @workspace/server gen:letterhead` para regenerar `src/pdf/membrete-ams.ts` (base64, sin archivos en `public/`).
- `@workspace/server/security-headers`: cabeceras de seguridad para `next.config.mjs`. La CSP va en modo `Report-Only`; si integras un host externo nuevo (scripts, fetch desde el cliente, iframes), agrégalo antes de pasar a modo estricto. Sentry ingest (`*.ingest.sentry.io`, `*.sentry.io`) y workers de Session Replay (`worker-src`/`child-src` con `blob:`) ya están incluidos.
- Subidas a UploadThing: cada `onUploadComplete` debe llamar a `recordUpload` de `@workspace/db/uploads` para registrar la `key` en la tabla `uploaded_file` (base para limpiar huérfanos y la biblioteca de medios).
- Plantillas de tablero AMS: `competition` (`packages/db/src/data/ams-board-template.ts`) y `championship` (`ams-championship-template.ts`, basada en el Trello del Mexican Championship 2025). `board.template_key` marca la plantilla y los tableros clonados de ella. `competition.is_championship` (casilla «Campeonato» del formulario del calendario) define la plantilla al crear el tablero y muestra la etiqueta de campeonato en el panel, mis competencias, el calendario público y la web. El calendario público manda al navegador solo `toCalendarCompetition` (`apps/calendar/app/(public)/_lib/calendar-competition.ts`): a quien no es delegado no le llegan los campeonatos sin anunciar (sus 4 días los delatarían) ni el nombre, enlace WCA, estado o datos internos de las demás competencias sin anunciar. Mientras el tablero no tenga actividad (`getBoardTemplateState` de `@workspace/db/clone-board`: miembros, invitaciones, comentarios, asignados, checklist marcado o tarjetas creadas/editadas tras clonar), `switchBoardTemplate` lo reemplaza por un clon de la otra plantilla. `db:sync-template [competition|championship]` renombra/fusiona títulos en `renamedCardTitles` (p. ej. `Categorías y Horario` → `Categorías`, e inserta `Horario` si falta), elimina `retiredCardTitles`, actualiza descripciones de tarjetas cuyo título coincide con la plantilla, crea/actualiza la plantilla y vuelve a insertar las tarjetas faltantes en todos los tableros de esa plantilla (sin argumento, ambas). Las tarjetas especiales (`COMPETITION_DETAILS_CARD`, `CATEGORIES_CARD`, `SCHEDULE_CARD`, `WCA_WEBSITE_CARD`, `SOCIAL_PUBLISH_CARD`, `EQUIPMENT_CARD`) se reconocen por título. Detalles y Categorías comparten `capacity`/`station_count` (más `name_reason`/`main_event_id` en Detalles); el formato técnico (`zone_count`, `events_plan`) vive en `competition` vía `@workspace/db/competition-format` y alimenta mínimos de staff y los cálculos de rondas/grupos en Horario. Los tabuladores AMS (experiencia del organizador y delegados) están en `@workspace/db/ams-competition-scale` (`resolveCompetitionScale`) y se muestran en Detalles. Las etiquetas de área del campeonato no deben usar los colores de fase: la preparación del tablero (`board-readiness.ts`) y el atenuado de tarjetas leen la fase por color («Durante la competencia» cuenta como post-celebración).
- Lista de staff de competencia: tabla `competition_staff_member` (nombre, WCA ID y/o correo, actividades `STAFF_ACTIVITIES` de `@workspace/db/staff-labels`), helpers en `@workspace/db/competition-staff`. El alta principal es por WCA ID: el nombre se resuelve desde la WCA (`apps/boards/lib/wca-person.ts`) y el correo queda opcional. Sin WCA ID hace falta nombre y correo. Es por competencia, así que la comparten dos tarjetas reconocidas por título (`staffCardMode` en `apps/boards/app/boards/[boardId]/_lib/staff-cards.ts`): planeación (`Planeación de Staff` / `Construir un equipo de staff`: enlace al curso y lista editable) y capacitación (`Organización/Capacitación de staff` / `Preparación y capacitación de staff`: misma lista con el avance en el curso). El mínimo recomendado (estaciones + 4, +4 por zona) y mezcladores salen de `competition.station_count` / `zone_count` / `events_plan` / `capacity`. El curso de staff es el de `course.legacy_id = 206` (`STAFF_COURSE_LEGACY_ID`); el avance se busca por WCA ID, luego por correo, e incluye inscripciones completadas de WordPress aún no reclamadas (`course_legacy_record` por correo).
- Historial de correos de competencia: tablas `competition_email_send` y `competition_email_send_recipient`, helpers en `@workspace/db/competition-email-sends`. Cada envío de correo informativo, final o personalizado (Resend o marca manual) guarda el HTML, asunto, quién, canal y la lista de destinatarios. Un reenvío agrega otra fila; las columnas `*EmailSentAt` de `competition` siguen marcando el último envío. El listado se muestra en las tarjetas del tablero (delegados u organizadores) y en el correo personalizado del panel o de Mis competencias. Staff del tablero no ve el historial.
- Envío de correos por organizadores: un delegado aceptado de la competencia envía al momento. Un organizador envía al momento solo si `competition_organizer.email_send_without_approval` está activo; si no, «Enviar» o «Marcar enviado manualmente» crea una fila en `competition_email_send_request` (una pendiente por competencia y tipo) y el correo sale cuando un delegado aprueba. Helpers en `@workspace/db/competition-email-send-requests`. El delegado cambia el permiso junto a cada organizador en el detalle de la competencia del panel. Si quien pide destinatarios no tiene un token WCA usable, se usa el de un delegado aceptado de esa competencia.
- Incidencias de papeletas: tabla `competition_scorecard_incident` (categoría, ronda, intento `1`–`5`/`E1`/`E2`, competidor con `registrant_id`/nombre/WCA ID copiados del WCIF, notas y delegado), helpers en `@workspace/db/competition-incidents` y etiquetas en `@workspace/db/competition-incident-labels`. Se edita en la tarjeta `RESULTS_ENTRY_CARD_TITLE` («Captura de Resultados») y su equivalente de campeonato `CHAMPIONSHIP_RESULTS_ENTRY_CARD_TITLE` («Subir resultados en la WCA Live»), reconocidas con `isResultsEntryCard` (`card-incidents-section.tsx`, actions en `incident-actions.ts`). Competidores y categorías/rondas salen del WCIF **público** (`apps/boards/lib/wca-incident-options.ts`, sin token WCA); si no hay WCIF se escriben a mano. El delegado solo puede ser uno de los asignados y aceptados en la competencia. La tabla requiere `boards_tools_beta`; el enlace de respaldo al Excel (`competition.incidents_sheet_url`) se muestra y edita en todos los tableros y también aparece si la sección falla.
- Migraciones: CI aplica las migraciones de producción al abrir/actualizar el PR hacia `main` (antes del merge), para que Vercel nunca despliegue código antes que su esquema. Toda migración debe seguir funcionando con el código que está en producción (solo cambios aditivos; borrar o renombrar columnas va en un PR posterior).
- Rate limiting: `consumeRateLimit` de `@workspace/db/rate-limit` (contador de ventana fija sobre la tabla `rate_limit` de Better Auth). Las llaves deben ir con namespace `<app>:<acción>:<ámbito>:<id>`, p. ej. `blog:comment:user:<id>` o `calendar:date-request:ip:<ip>`. No crear tablas de rate limit por app.

## Costos de Vercel/Neon

Las apps corren con cuotas limitadas de Vercel (CDN Requests, Fluid Active CPU, Image Optimization) y Neon (horas de cómputo; Neon solo se suspende tras ~5 min sin consultas). Estas decisiones son intencionales; no revertirlas sin medir el costo.

- Sesión en cookie: `packages/auth/src/auth.ts` activa `session.cookieCache` (2 h, JWE), así que `getSession` no consulta Postgres en cada página. Cambios de rol, revocaciones o reset de contraseña tardan hasta 2 h en reflejarse en checks normales; los checks que dan acceso privilegiado (`requireDelegate`, `requireEditorOrDelegate`, `getAdminAccess`, guard del panel de calendar) pasan `query: { disableCookieCache: true }`. Para invalidar todas las sesiones en caché, sube `cookieCache.version`. No uses `refreshCache` (Better Auth lo ignora con base de datos).
- Cliente de auth sin `refetchOnWindowFocus`, y `/get-session` excluido del rate limit en BD de Better Auth.
- Nada de polling en pestañas ocultas: la bandeja de notificaciones refresca cada 10 min solo si la pestaña está visible, al volver a ella o al abrirla. Cualquier polling nuevo debe seguir esa regla.
- Prefetch: `partialPrefetching: false` en todas las apps y `prefetch={false}` en todo `<Link>` con `href` dinámico (template literal). La regla `no-restricted-syntax` de `@workspace/eslint-config/next-js` lo marca; usa `prefetch="auto"` solo en navegación corta donde el cambio instantáneo importe.
- Imágenes: `images.unoptimized: true` en todas las apps para no gastar Image Optimization.
- Cachés públicas largas (`"use cache"` con `cacheLife("hours")` o más) y `cacheTag`; calendar no puede invalidar la caché de web, así que una competencia recién anunciada aparece en la web en ~1 h.
- No crear `proxy.ts` sin `matcher`: corre en cada request.
- Bots HTML-limited: con `cacheComponents`, Next manda a `facebookexternalhit`, Googlebot, Bingbot, etc. a un render en función (`prerender_bypass`) en vez del shell en CDN. `apps/web` lo desactiva con `htmlLimitedBots` porque toda su metadata es estática; antes de copiarlo a otra app, confirma que su metadata no depende de datos dinámicos (p. ej. `generateMetadata` del blog).
- `"use cache"` vive en memoria de cada instancia: en Vercel casi cada invocación vuelve a ejecutar la función. Pide a APIs externas solo lo que se muestra (p. ej. `?size=5` en `api.cubingmexico.net/rank/...`, que sin `size` devuelve ~870 KB).
- `robots.ts` de web, blog y cursos bloquea crawlers de IA (`AI_CRAWLERS` de `@workspace/server/robots`).
- Sin Speed Insights; solo `@vercel/analytics`.
- En producción `DATABASE_URL` debe usar el host pooled de Neon (`-pooler`).

## Web actual

- Página principal: `apps/web/app/page.tsx`.
- Página Nosotros: `apps/web/app/nosotros/page.tsx`.
- Página Torneos: `apps/web/app/competencias/page.tsx`, lee competencias anunciadas desde `@workspace/db` y enriquece datos faltantes con la API WCA mediante `apps/web/lib/competitions.ts`. Incluye CTA a `getCalendarUrl()` para el calendario completo.
- Página Blog: `apps/web/app/blog/page.tsx` solo redirige a `getBlogUrl()`; el blog real está en `apps/blog`.
- Página Cursos: `apps/web/app/cursos/page.tsx` es una landing que enlaza a `apps/courses` (`COURSES_URL` = `getCoursesUrl()`).
- Página Cuenta: `apps/web/app/cuenta/page.tsx`, usa la sesión compartida de `@workspace/auth` y muestra perfil, vinculaciones y permisos. Mis competencias y los remanentes del organizador viven en el calendario (`/mis-competencias`). Roles globales: `user`, `delegate`, `editor`; los permisos finos de blog y cursos van en `blog_staff` y `course_staff`. Se asignan solo desde `apps/web/app/admin/permisos` (reglas en `@workspace/auth/permissions`, notificación al usuario incluida); blog y cursos solo enlazan ahí. Los scripts `staff:grant` quedan para el bootstrap local.
- Funciones beta por usuario: tabla `beta_feature_grant` (`@workspace/db/beta-features`). Los delegados las conceden en `apps/web/app/admin/beta` cuando existan claves en `BETA_FEATURES`. Hoy no hay betas por usuario.
- Correo informativo: la tarjeta `Preparación registro y Correo Informativo` (y el equivalente de campeonato) usa plantillas `cubingmexico` (predeterminada: live y asignaciones en `live.cubingmexico.net/{id}`) o `wca` (ILR y Competition Groups), guardadas en `competition.informative_email_template`. **Restablecer borrador** regenera asunto y cuerpo. Los campos opcionales (Maps, estacionamiento, eventos no oficiales, agradecimientos, actualización) se fusionan en su sección, antes de la despedida.
- Herramientas nuevas de tableros: flag `board.boards_tools_beta` (presupuesto, categorías/horario, detalles, staff y correos informativo/final en tableros + revisión de costos en calendar). Se elige al crear/asignar el tablero desde el panel del calendario y un delegado puede activarla o desactivarla después en los controles del tablero. Sin la flag, esas secciones no se muestran y las actions/rutas responden denegado; los adjuntos Excel/Drive de las plantillas siguen disponibles.
- `user.wcaId` puede ser `null`: cuentas WCA que nunca han competido pueden iniciar sesión. Organizadores (`competition_organizer.organizer_user_id`) y solicitantes (`competition.requested_by_user_id`, `date_request.requested_by_user_id`) se guardan por `user.id`, así que alguien sin WCA ID (p. ej. un padre que organiza) puede solicitar fechas, ser organizador, ver mis competencias y entrar a tableros. Delegados y disponibilidad siguen por `wcaId`; para listas de delegados usa `hasWcaId` de `@workspace/db/utils`.
- Inicio de sesión: la web es el host canónico de auth. Usa `apps/web/app/iniciar-sesion/page.tsx` y `apps/web/app/api/auth/[...all]/route.ts`. Para probar local, `BETTER_AUTH_URL` debe ser `http://localhost:3000` y el callback WCA debe ser `http://localhost:3000/api/auth/callback/wca`.
- Estilos de marca de la web: `apps/web/app/web.css`.
- Contenido editorial corto: `apps/web/lib/content.ts`.
- Delegados públicos: `apps/web/lib/delegates.ts`, renderizados dentro de `apps/web/components/about-us.tsx`.
- Competencias públicas: `apps/web/lib/competitions.ts`.
- Ranking nacional: `apps/web/lib/rankings.ts`, toma rankings nacionales de `https://api.cubingmexico.net/rank/{single|average}/{evento}` (`personId`, `personName`, `best`, `rank.country`, `stateId`) y resuelve nombres de estado con `https://api.cubingmexico.net/states`.
- Selector de categorías del ranking: usa `@cubing/icons` con clases `cubing-icon event-{eventId}` para mostrar iconos oficiales de eventos WCA en lugar de botones largos con texto.
- Assets del rediseño en `apps/web/public/source` y `apps/web/public/fonts`.

## Inventario de equipo

- Vive en el admin de la web: `apps/web/app/admin/equipo` (resumen, `unidades`, `[sku]`, `guardianes`, `solicitudes`, `prestamos`, `adquisiciones`, `actividad`). Cualquier delegado puede editar o mover equipo; solo se presta a usuarios con cuenta (`equipment_loan.borrower_user_id`).
- Tipos obsoletos (`equipment_type.obsolete_at`, p. ej. timers G3/G4): se marcan en Adquisiciones → Catálogo con `setEquipmentTypeObsolete`. Siguen en el inventario y se pueden prestar, pero no se ofrecen en la tarjeta de solicitud del tablero (disponible = 0) ni en la confirmación del delegado, y `saveEquipmentRequest`/`confirmEquipmentRequest` los rechazan.
- Documentos por tipo (`equipment_type_document`, p. ej. PDF del manual de jueces y su versión editable): se gestionan en Adquisiciones → Catálogo → Editar (también renombra el tipo) y se muestran en el resumen de Equipo. Los PDFs se suben por la ruta UploadThing `equipmentDocument` de la web (solo delegados, registrada en `uploaded_file`) y `addUploadedTypeDocumentAction` solo acepta llaves subidas por el mismo delegado. Cuando sale una edición nueva de un impreso (manual de jueces 2026 → 2027), se crea un tipo nuevo y el anterior se marca obsoleto.
- Esquema en `packages/db/src/schema/equipment.ts`. Timers y displays son `serialized` (una fila por unidad en `equipment_item` con SKU); accesorios son `bulk` (cantidad por guardián en `equipment_stock`, lo prestado se calcula de los renglones abiertos de préstamo y lo reservado de las confirmaciones activas de competencias).
- SKU: `{PREFIJO}-{AA}{NN}` (p. ej. `DS3-2301`), año de la fecha de adquisición y consecutivo por prefijo y año. Se reserva con `nextSkus` (contador `equipment_sku_counter` que nunca baja del SKU más alto guardado). Los códigos de la hoja se conservan al importar.
- Toda mutación pasa por los helpers de `@workspace/db/equipment` dentro de una transacción para que escriban su fila en `equipment_event` (quién, qué, cuándo). No hacer `insert`/`update` directos a tablas de equipo desde las apps. Etiquetas y tipos para componentes cliente: `@workspace/db/equipment-labels`.
- Solicitudes de equipo: los organizadores piden cantidades solo de timers y displays (`ORGANIZER_REQUEST_CATEGORIES`; accesorios y otros los agrega el delegado al confirmar) desde la tarjeta `EQUIPMENT_CARD_TITLE` («Confirmación de equipo de competencia») del tablero (`card-equipment-section.tsx`, se identifica por título como las tarjetas de URL WCA y redes). Hay una `equipment_request` por competencia (`draft` → `submitted` → `fulfilled`, o `cancelled`); al enviarla se notifica a los delegados (`equipment_requested`). **No es un préstamo**: el delegado confirma los SKUs/cantidades que llevará (pueden ser de varios guardianes) desde `/admin/equipo/solicitudes/[id]` de la web (enlazado en la sección Equipo de `/panel/competencias/[id]` del calendario y en la pestaña Solicitudes). `confirmEquipmentRequest` guarda renglones en `equipment_confirmation_line`, marca la solicitud `fulfilled` (etiqueta «Equipo confirmado»), notifica a los organizadores (`equipment_confirmed`, abre la tarjeta) y el tablero ya no puede editarla; volver a confirmar reemplaza los renglones. El equipo se queda con su guardián, sin receptor ni devolución, pero queda **reservado** mientras la solicitud esté `fulfilled` y `competition.endDate >= hoy`: préstamos, transferencias, ajustes/bajas y otras confirmaciones lo rechazan. Cancelar una solicitud confirmada borra los renglones y libera la reserva. Los préstamos (`equipment_loan`) quedan para otros usos (torneos no oficiales, eventos) y ya no se ligan a solicitudes.
- Ficha de equipo (PDF para firmar): `createEquipmentSheetPdf` de `@workspace/server/pdf/equipment-sheet` con datos de `getCompetitionEquipmentSheet`. Solo se ofrece una vez que el delegado confirmó el equipo (las rutas responden 409 antes). Lista los SKUs confirmados y quién los lleva, con casillas de entrega/devolución y firmas del delegado y organizador principales. Se descarga en `boards /boards/[boardId]/equipo/ficha` (acceso al tablero) y `calendar /panel/competencias/[id]/equipo/ficha` (solo delegados; los route handlers no pasan por el guard del layout del panel).
- Importar la hoja: `pnpm --filter @workspace/db db:import-equipment <carpeta> --actor <WCA ID> [--dry-run]` con `types.csv`, `units.csv`, `stock.csv` y `acquisitions.csv` (formatos en `--help`). Es idempotente.
- Capital AMS (resumen de presupuestos, remanentes y egresos): tablas `ams_competition_settlement` y `ams_expense` en `packages/db/src/schema/capital.ts`, helpers en `@workspace/db/capital` y `@workspace/db/capital-labels`. El resumen por delegado se calcula al vuelo (capital = resguardo AMS − egresos; remanentes = suma de remanentes). Vive en `apps/web/app/admin/capital` (solo delegados: resumen, competencias/remanentes con filtro de vencidos y egresos ligables a `equipment_acquisition`), y la revisión de costos de calendar (`/panel/competencias/[id]/costos`) muestra la liquidación ligada. El organizador responsable consulta sus remanentes en `/mis-competencias/remanentes` del calendario. Los presupuestos de competencias permiten aplicar remanentes vigentes de los organizadores como línea de ingreso (`category = "remanente"`, `source_settlement_id`), descontando montos comprometidos en otros presupuestos abiertos. Importación desde CSVs locales (los CSVs con datos reales no se guardan en el repo): `pnpm --filter @workspace/db db:import-capital <carpeta> --actor <WCA ID> [--map <json>] [--dry-run] [--replace]`.

## Fuentes externas verificadas

- WordPress actual: `https://amscubing.org/`.
  - Textos usados: quienes somos. Las entradas del blog ya se importaron a `apps/blog`. Misión y visión existen como referencia editorial, pero no deben renderizarse en la portada actual.
  - Lista visible de delegados WCA.
- Competencias públicas en la web:
  - Fuente preferida: tabla `competition` en `@workspace/db` con `statusPublic = "announced"` y `endDate >= hoy` (zona `America/Mexico_City`).
  - Enrichment WCA: `https://www.worldcubeassociation.org/api/v0/competitions/{id}` para nombre, ventana de inscripción y cupo cuando haga falta.
  - Si la BD está vacía o no responde, se usa el fallback estático en `apps/web/lib/competitions.ts`.
  - WordPress legado (`events_v2.php`) ya no es la fuente de torneos de `apps/web`.
- Sincronización con la WCA (`syncCompetitionFromWca` en `@workspace/social`, aplicada por `applyCompetitionWcaSync` en `@workspace/db/sync-competition-from-wca`): corre desde el botón «Actualizar desde WCA» del calendario, la tarjeta «Sitio web (WCA)» del tablero (solo competencias anunciadas) y en crear/editar/anunciar. Actualiza nombre, fechas, cupo, evento principal, ciudad/estado, sede (`venueName`/`venueAddress`), `boards.name` y `eventsPlan` (mantiene rondas, cortes y límites de los eventos que siguen; agrega los nuevos con valores por defecto y quita los que ya no están en WCA; si WCA no trae eventos, no toca el plan). Delegados y organizadores de WCA solo se agregan (usuario placeholder con `ensureWcaStubUser` si no existe); nunca se quitan locales.
- Avatares de delegados:
  - Se usan URLs públicas de `https://avatars.worldcubeassociation.org/...` cuando existen. Algunos perfiles nuevos ya no usan la ruta antigua `/uploads/user/avatar/...`; `next.config.mjs` permite cualquier path bajo ese host.

## Datos de competencias en BD

Tabla: `competition` en `packages/db/src/schema/competitions.ts`.

Campos útiles para web:

- `name`
- `city`
- `stateId` via join con `state`
- `startDate`
- `endDate`
- `capacity`
- `statusPublic`
- `wcaCompetitionUrl`

Fallback esperado para portada cuando se lea desde BD:

- `statusPublic = "announced"`
- `endDate >= hoy`
- ordenar por `startDate` ascendente
- mostrar una lista corta y enlazar a `calendario.amscubing.org` o a `wcaCompetitionUrl` cuando exista.

## Ejecutar local

1. Instalar dependencias desde la raíz:

   ```bash
   pnpm install
   ```

2. Levantar solo la web:

   ```bash
   pnpm --filter web dev
   ```

3. Abrir:

   ```text
   http://localhost:3000
   ```

Las demás apps se levantan con `pnpm --filter <app> dev` (calendar, boards, courses, blog). Todas dependen de la web encendida para iniciar sesión.

Si no hay `DATABASE_URL` o la BD no responde, `apps/web` tiene fallback estático para delegados y torneos con contenido público/de maqueta.

## Cuidado con credenciales

Nunca guardar credenciales de WordPress, tokens ni contraseñas en el repo, en `AGENTS.md`, en commits o en logs compartidos. Si hace falta usarlas, tratarlas como secreto temporal de la sesión.
