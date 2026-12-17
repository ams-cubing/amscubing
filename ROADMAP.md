# Roadmap

Plan vivo del monorepo de AMS Cubing. Los ítems cambian de fase conforme se van entregando.

## Principios

- Una sola cuenta AMS vía Better Auth y cookies `ams.*` compartidas en `*.amscubing.org`. Hoy el único método de entrada es OAuth WCA; a futuro la cuenta puede existir sin WCA ID (email/password u otro método) solo para interacción en la web (blog, comentarios, etc.).
- Calendario y tableros siguen exigiendo **WCA ID vinculado**: ahí la identidad de competidor/delegado/organizador es necesaria. Sin `wcaId`, la sesión no desbloquea esas apps.
- Apps por dominio: web es la casa pública; el calendario es dueño de las competencias; los tableros son dueños del trabajo de organización; los cursos siguen siendo un producto aparte (WordPress ahora, una app después).
- Preferir paquetes compartidos (`@workspace/db`, `@workspace/auth`, `@workspace/ui`) en lugar de duplicar lógica.
- La web **lee** datos compartidos (delegados, competencias anunciadas). No es dueña de esos ciclos de vida.

---

## Ahora / Corto plazo

### Auth en la app web

- [x] Mover el host canónico de Better Auth del calendario → **web** (`amscubing.org` / puerto 3000).
- [x] Actualizar `@workspace/auth` (`getAuthBaseUrl`, orígenes de confianza, dominio de cookies) para que web, calendario y tableros compartan sesión.
- [x] Apuntar las URIs de redirección de OAuth de la WCA a la app web; dejar calendario/tableros solo como consumidores de cookies.
- [x] UX de iniciar / cerrar sesión en web; deep-links de vuelta a calendario y tableros después del login.
- [x] Documentar variables de entorno (`BETTER_AUTH_URL`, `NEXT_PUBLIC_*`, `AUTH_COOKIE_DOMAIN`) para las tres apps.

### Web como reemplazo de amscubing.org

Paridad con la **portada y el blog** actuales de WordPress, y luego retirar WordPress del apex. Los cursos se quedan en un subdominio (ver abajo).

**Público**

- [x] Próximas competencias en la web desde `@workspace/db`: `statusPublic = announced`, fechas futuras, lista corta + enlace a `calendario.*`. El mismo patrón que delegados (`getPublicDelegates`). Enrichment WCA para nombre/registro/cupo.
- [x] Blog en `apps/blog` (`blog.amscubing.org`): listado, detalle de post, categorías/etiquetas, sitemap; `apps/web/blog` redirige ahí.
- [ ] Blog: SEO completo (OG por entrada) y verificación de paridad con WordPress.
- [ ] Comentarios en posts: auth obligatorio con cuenta AMS (WCA o, cuando exista, cuenta sin WCA). Identidad de comentario por `user.id`; badge/WCA ID opcional si está vinculado.
- [ ] Mantener misión, visión, delegados y contacto sincronizados con el CMS o la BD donde haga falta. (parcial: `/nosotros` + delegados desde BD; misión/visión/contacto aún en `content.ts`)
- [x] Enlace en nav / teaser a `cursos.amscubing.org` (no reconstruir el LMS en la web).
- [ ] Redirecciones de URLs viejas de WordPress → rutas nuevas de Next.js (y `/detalle-cursos/` → `cursos.*`).

**Admin / gestión (panel en web)**

- [x] CRUD de posts del blog en `apps/blog/admin` (borrador/publicar/archivar, editor visual por secciones, portada e imágenes en UploadThing).
- [x] Moderar comentarios (`apps/blog/admin/comentarios`).
- [ ] Comprobación de roles (delegado / editor de contenido — ampliar roles si hace falta).
- [x] Subidas de imágenes del blog a UploadThing (ruta `blogImage`, solo staff, rate limit compartido).
- [ ] Biblioteca de medios (listar/reutilizar/borrar subidas). Base lista: cada subida de blog y tableros queda registrada en `uploaded_file` (`recordUpload` de `@workspace/db/uploads`); falta UI y limpieza de huérfanos.
- [x] Allowlist piloto de Tableros retirada: `/admin/tableros`, sus acciones, la tabla `boards_organizer_allowlist` y la env `BOARDS_ORGANIZER_ALLOWLIST` se eliminaron. `canAccessBoardsApp` permite delegados, organizadores de cualquier competencia y miembros de tableros.

**Datos**

- [x] Esquema en `@workspace/db`: `blog_post`, `blog_comment`, `blog_staff` y tablas de cursos (`course`, módulos, lecciones, inscripciones, `course_staff`).
- [x] Importación del **blog** de WordPress (`pnpm --filter blog import:wordpress`) y de cursos Sensei (`pnpm --filter courses import:sensei`).

### Aislar cursos en WordPress

Dejar el plugin LMS actual en marcha; dejar de servirlo desde el apex.

- [ ] Hospedar el plugin solo en `cursos.amscubing.org`.
- [ ] Apex `amscubing.org` → `apps/web`; conservar `calendario.*` / `tablero.*`.
- [ ] Confirmar que login/progreso del plugin siguen funcionando en el subdominio.

El calendario sigue siendo la fuente de verdad de las competencias. Marcar **Anunciada** es lo que hace que una competencia aparezca en la web. Sin un flag extra de “público para el sitio”.

---

## Siguiente

### Profundidad de producto en calendario y tableros

- [ ] Feriados / pulido del calendario (ya en curso).
- [x] Nav entre apps: menú de cuenta consistente que enlace web ↔ calendario ↔ tableros (y cursos).

### Publicar en redes al marcar como anunciada

Al confirmar **Marcar como anunciada** (dialog previo) o al pasar `statusPublic` a `announced` en el formulario, publicar en **Torneo de Rubik** Facebook e Instagram. El anuncio se bloquea hasta que Meta responda OK. Logo desde la información WCA (no se sube a AMS).

- [x] Dialog de confirmación con validación de URL WCA (obligatoria; editable si falta).
- [x] Logo desde API WCA si existe (`information` markdown image); sin logo se publica FB con enlace (IG se omite porque requiere imagen).
- [x] Integración Meta Graph: FB photo + IG media publish; rollback FB si falla IG.
- [x] Columnas `announcedPostedAt`, `facebookPostId`, `instagramMediaId`.
- [x] Tarjeta del tablero “Publicación FB Torneo de Rubik” eliminada del template y borrada en seed.
- [x] Admin web `/admin/redes`: listado, preview, reintento y completar Instagram.
- [x] Tarjeta de tablero «Publicación redes Torneo de Rubik» con texto, tags y flyer (UploadThing); caption rico desde WCA.
- [ ] Configurar en producción `META_PAGE_ID`, `META_PAGE_ACCESS_TOKEN`, `META_IG_USER_ID` (Torneo de Rubik) en calendar y web; `UPLOADTHING_TOKEN` en boards.
- [ ] Configurar `UPLOADTHING_TOKEN` en producción para blog (subidas del editor).

### Plataforma

Mejoras de ingeniería del monorepo (auditoría 2026-08-28). Priorizar CI y tests antes de crecer más el producto.

#### CI/CD y quality gates

`.github/workflows/ci.yml` corre lint, typecheck, tests y build en PRs y pushes; en push a `development`/`main` el job `migrate` solo corre si ese job pasa.

- [x] Workflow de CI en PRs: `build`, `lint`, `check-types`, `test` en todas las apps y paquetes.
- [x] Scripts `lint` en **cada** app y paquete (hoy solo `@workspace/ui` lo define; `pnpm lint` en la raíz casi no hace nada).
- [x] Scripts `check-types` (`tsc --noEmit`) en cada workspace — la tarea existe en `turbo.json` pero ningún paquete la expone.
- [x] `pnpm test` debe ejecutar **calendar y `@workspace/db`** (hoy solo calendar).
- [x] Registrar tareas `test` y `check-types` en `turbo.json` para cache y paralelismo.
- [ ] Migrar la BD en preview de Vercel si hace falta (además de staging/main).

#### Testing

Unos 35 archivos de test unitarios (calendar 8, auth 6, boards 5, web 4, db 4, courses 2, blog 2, social 2, email 1); `@workspace/ui` sin tests. Hay un smoke local de blog/cursos (`apps/blog/scripts/smoke-local.ts`), pero no E2E en CI.

- [x] Tests unitarios en `@workspace/auth` (tipos, URLs, cookie domain).
- [x] Tests en `apps/boards` — empezar por server actions (`board-actions.ts`, ~700 líneas sin cobertura).
- [x] Tests en `apps/web` cuando tenga lógica de BD/auth.
- [ ] E2E mínimo: login WCA, ciclo de vida de una competencia, operación básica en tablero.
- [x] Reutilizar el patrón de mocks del calendario (`auth`, `db`, `revalidatePath`) en tableros.

#### Lint, formato y hooks

- [ ] Config de Prettier compartida (hoy solo hay script `format` en la raíz, sin `.prettierrc`).
- [ ] Pre-commit hooks opcionales (Husky + lint-staged) para lint/format en archivos tocados.

#### Paquetes compartidos y deduplicación

- [x] Helpers de sesión compartidos (`requireSession`, `requireDelegate`) — unificar el patrón Result del calendario vs `unauthorized()` de tableros.
- [x] `requireDelegate` centralizado (hoy reimplementado en `board-management.ts`).
- [x] `PreviewBanner` → paquete compartido (copia idéntica en calendario y tableros).
- [x] `Providers` compartido (ThemeProvider; Nuqs solo donde aplique).
- [x] Email: calendario usa `resend` directo en 4 archivos; unificar en `@workspace/email` como tableros.
- [x] Validación con Zod en server actions de tableros (dependencia declarada pero sin uso).
- [x] Manejo de errores consistente — adoptar `handle-error.ts` del calendario o un helper equivalente compartido.

#### Tipos de auth

- [x] Extender tipos de Better Auth en `@workspace/auth` para alinear `session.user` con el `User` de Drizzle.
- [x] Eliminar casts `as unknown as User` en tableros (y similares en formularios del calendario).

#### Organización del código

- [x] Partir `packages/db/src/schema.ts` (~780 líneas) por dominio (`auth`, `competitions`, `boards`, `notifications`, …).
- [x] Partir `apps/boards/.../board-actions.ts` en módulos (cards, comentarios, labels, notificaciones, permisos).

#### Dependencias y toolchain

- [x] Alinear TypeScript (raíz 5.7 vs apps/paquetes 5.9).
- [x] Alinear versiones duplicadas (`lucide-react`, etc.) — considerar pnpm catalog u overrides en la raíz.
- [x] Revisar `--debug-prerender` en build de calendar (solo dev/debug o intencional en prod).

#### Observabilidad y ops

- [x] Error tracking en producción (Sentry) en las cinco apps (web, calendar, boards, courses, blog).
- [x] Logging estructurado en server actions críticas (`@workspace/server/log`, una línea JSON por evento; `console` solo en scripts CLI y componentes cliente).
- [x] Páginas `error.tsx` en todas las apps y `not-found.tsx` en blog.
- [x] Validación de variables de entorno al arrancar (`instrumentation.ts` + `@workspace/server/env`): obligatorias fallan, opcionales avisan.
- [x] Rate limiting en solicitar fecha: ventana corta por usuario e IP (`@workspace/db/rate-limit` sobre la tabla `rate_limit`), además del tope semanal.
- [x] Comentarios y subidas del blog usan el mismo helper (`blog:comment:user:<id>`, `blog:upload:user:<id>`); tabla `blog_rate_limit` eliminada.
- [ ] Rate limiting en el resto de formularios públicos y envíos de email (inscripción a cursos, etc.).

#### Documentación de entorno

- [x] `.env.example` raíz completo, agrupado por app.
- [x] `apps/web/.env.local.example` antes de mover auth a web.
- [x] Referencia única de variables por app: `.env.example` raíz + specs en `apps/*/instrumentation.ts`; `turbo.json` por app declara las variables propias del build.

#### Seguridad

- [x] Cabeceras de seguridad en las cinco apps (`@workspace/server/security-headers`): `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS en producción.
- [ ] Pasar la CSP de `Report-Only` a modo estricto tras revisar violaciones en producción.
- [ ] Documentar que `apps/calendar/proxy.ts` no valida auth de forma segura (checks por ruta/página — intencional).
- [ ] Respuestas tipadas forbidden/unauthorized en server actions en lugar de `throw new Error(...)` genérico donde aplique.

---

## Después

- [ ] Dar de baja WordPress de **blog/portada** cuando las redirecciones y la paridad de contenido estén verificadas. Conservar `cursos.*` hasta reemplazar el LMS.
- [x] App de cursos en el monorepo (`apps/courses`, puerto 3003): catálogo, módulos, lecciones, evaluaciones, inscripción y progreso con cookies `ams.*` compartidas. Esquema `course`, `course_module`, `course_lesson`, `course_enrollment`, `course_progress`, `course_staff`.
- [ ] Desplegar `apps/courses` en `cursos.amscubing.org` y retirar el LMS de WordPress.
- [ ] Certificados de curso / insignias de finalización.
- [ ] Pulir copy/plantilla del post de anuncio (hashtags, tono) si hace falta tras probar en producción.
- [ ] Newsletter o resúmenes de anuncios.
- [ ] API pública o RSS del blog.
- [ ] RBAC más fuerte (editor de contenido vs delegado vs admin).

### Cuentas AMS sin WCA (solo web)

Permitir login/registro sin OAuth WCA para gente que solo quiere participar en la web pública (blog, comentarios y similares). No sustituye a la WCA como identidad de competidor; la complementa.

- [x] Hacer `user.wcaId` nullable en schema + Better Auth (`additionalFields`); organizadores y solicitantes (competencias y solicitudes de fecha) ahora se guardan por `user.id`, así que cuentas sin WCA ID pueden organizar y solicitar fechas; delegados y disponibilidad siguen por `wcaId`. Cuentas WCA sin WCA ID (nunca han competido) ya pueden iniciar sesión; el WCA ID se rellena en un login posterior y, si calendario ya creó un stub con ese WCA ID, la fila previa se fusiona en el stub (`mergeUserIntoStub`).
- [ ] Habilitar método(s) Better Auth sin WCA (p. ej. email/password y/o magic link) junto al OAuth WCA existente.
- [ ] Helpers de sesión: `requireSession` para web; `requireWcaUser` (o equivalente) en calendario/tableros; `requireDelegate` sigue implicando cuenta con WCA.
- [ ] UX en `/cuenta` e `/iniciar-sesion`: flujo email vs “Entrar con WCA”; sin WCA, ocultar o bloquear el panel de delegados con CTA “Conectar WCA” (mis competencias, solicitar fecha y tableros ya funcionan por `user.id`).
- [ ] Vincular WCA después (`account linking`): rellenar `wcaId` / rol / avatar sin duplicar usuarios; resolver colisiones si el WCA ID ya existe.
- [ ] E2E: cuenta solo-web puede comentar en blog; misma sesión sin `wcaId` no entra a calendario/tableros; tras vincular WCA, sí.

---

## Fuera de alcance (por ahora)

- Sustituir OAuth WCA como identidad para calendario, tableros, delegados y organizadores (sigue siendo el vínculo canónico de competidor).
- Fusionar calendario + tableros en un solo deployable.
- Reconstruir el LMS dentro de `apps/web`.
- Auto-publicar en Facebook/Instagram al marcar como **celebrada** (la publicación automática va ligada a **anunciada**).

---

## Registro de decisiones

| Fecha      | Decisión                         | Notas                                                                                                                                             |
| ---------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-10-09 | CSP en modo Report-Only          | Cabeceras básicas se aplican ya; la CSP se publica como `Content-Security-Policy-Report-Only` hasta revisar violaciones reales                    |
| 2026-10-09 | Registro de subidas UploadThing  | Tabla `uploaded_file` con la `key` de cada subida (blog y tableros) como base para limpiar huérfanos y la biblioteca de medios                    |
| 2026-10-09 | Blog media en UploadThing        | Subidas del editor del blog pasan de disco local a UploadThing (como tableros); rate limit unificado en `@workspace/db/rate-limit`                |
| 2026-09-30 | Tableros abierto a organizadores | Tableros abierto a delegados + organizadores (y miembros invitados); allowlist eliminada (tabla, env y `/admin/tableros`)                         |
| 2026-09-17 | Redes al marcar **anunciada**    | Revierte 2026-08-20/18: publicar en FB/IG AMS al anunciar (no al celebrar); logo opcional; hook en `markAsAnnounced` / `statusPublic = announced` |
| 2026-09-10 | Allowlist Tableros en admin      | Fuente primaria BD (`boards_organizer_allowlist` + `/admin/tableros`); env `BOARDS_ORGANIZER_ALLOWLIST` solo override temporal                    |
| 2026-09-10 | Host de auth = web               | OAuth + `/api/auth` canónicos en `apps/web`; calendario/tableros consumen cookies y redirigen login con `returnTo`                                |
| 2026-09-10 | Cuentas sin WCA (futuro)         | Better Auth puede tener usuarios sin `wcaId` solo para web (blog/comentarios); calendario/tableros exigen WCA vinculado                           |
| TBD        | Enfoque de CMS                   | BD + UI de admin vs archivos MDX — preferir BD para blog/comentarios                                                                              |
| 2026-08-18 | Los cursos no van en la web      | LMS de WordPress en `cursos.amscubing.org` primero; después una app dedicada, no `apps/web`                                                       |
| 2026-08-18 | Comps en web = `announced`       | El calendario es dueño del ciclo de vida; la web solo lista filas futuras con `statusPublic = announced`                                          |
| 2026-08-20 | ~~Redes al marcar celebrada~~    | Superado el 2026-09-17: el post social va al anunciar, no al celebrar                                                                             |
| 2026-08-18 | ~~Anunciada ≠ post en redes~~    | Superado el 2026-09-17: anunciar en sitio y en redes es el mismo disparador (`announced`)                                                         |
| 2026-08-28 | Auditoría de plataforma          | CI, tests, deduplicación y tipos de auth documentados en sección **Plataforma**; priorizar quality gates antes de más features                    |
