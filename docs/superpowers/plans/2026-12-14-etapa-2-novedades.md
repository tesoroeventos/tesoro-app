# App Tesoro Eventos, etapa 2 (Novedades): plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Los socios cargan novedades (tareas) y las asignan; al asignado le llega un WhatsApp, la ve en la app, la marca hecha, y los socios la cierran.

**Architecture:** Mismo servidor de la etapa 1. Rutas nuevas en `src/rutas/novedades.js`, avisos en `src/avisos-novedades.js`, tablas nuevas en `src/schema.sql`. En la PWA se suma una barra de pestañas abajo (Agenda, Novedades) y las vistas de novedades en `public/novedades.js`.

**Tech Stack:** el de la etapa 1 (Node 22, Express 5, better-sqlite3, multer 2, node:test + supertest, Playwright para verificar la PWA).

**Spec:** `docs/superpowers/specs/2026-12-13-app-tesoro-design.md`, secciones "Novedades" y "Novedades: detalle acordado el 14/12/2026".

## Global Constraints

- Todo lo de la etapa 1 sigue valiendo: fechas `yyyy-mm-dd` sin `toISOString()`, "hoy" en Argentina, equipo sin montos ni teléfonos, textos en español rioplatense, celular primero.
- Tipos: `Armar`, `Reparar`, `Retirar`, `Otro`. Estados: `Pendiente`, `Hecha`, `Cerrada`.
- Foto: JPG, PNG o WebP, hasta 10 MB, en `archivosDir/novedades/`.
- Aviso de WhatsApp, texto exacto (líneas separadas por `\n`; la de fecha solo si hay fecha; la de urgente solo si es urgente):
  `Tesoro Eventos: tenés una novedad nueva.` / `<Tipo>: <qué>.` / `Para el <etiquetaDia>.` / `Es urgente.` / `Entrá a la app para verla.` (o `Entrá a la app para verla: <APP_URL>` si existe la variable `APP_URL`).
- Rama: `etapa-2-novedades`, salida de `etapa-1-agenda`.

## Review Focus

1. Una novedad para hoy no figura vencida; vencida es solo fecha anterior a hoy y estado Pendiente. (Test en Task 5.)
2. Editar una novedad sin cambiar asignados no vuelve a mandar WhatsApp; sumar uno avisa solo a ese. (Test en Task 3.)
3. Una persona dada de baja que ya estaba asignada queda en la novedad, pero no se la puede sumar a una nueva y no recibe avisos. (Tests en Task 1 y Task 3.)
4. Si se borra el evento enganchado, la novedad queda sin evento y no se rompe. (Test en Task 1.)
5. Una foto que no es JPG, PNG ni WebP (por ejemplo HEIC) se rechaza con un mensaje claro. (Test en Task 4.)

---

### Task 1: Tablas y API de novedades

**Files:** Modify `src/schema.sql`, `src/app.js`. Create `src/rutas/novedades.js`, `test/novedades.test.js`.

**Interfaces:**
- Schema:
  `novedades(id INTEGER PK, que TEXT NOT NULL, tipo TEXT NOT NULL CHECK(tipo IN ('Armar','Reparar','Retirar','Otro')), para TEXT, donde TEXT, evento_id INTEGER REFERENCES eventos(id) ON DELETE SET NULL, urgente INTEGER NOT NULL DEFAULT 0, estado TEXT NOT NULL DEFAULT 'Pendiente' CHECK(estado IN ('Pendiente','Hecha','Cerrada')), foto_archivo TEXT, hecha_por INTEGER REFERENCES personas(id), hecha_en TEXT, creada TEXT NOT NULL, actualizada TEXT NOT NULL)`
  `novedad_asignados(novedad_id INTEGER NOT NULL REFERENCES novedades(id) ON DELETE CASCADE, persona_id INTEGER NOT NULL REFERENCES personas(id), PRIMARY KEY(novedad_id, persona_id))`
- `GET /api/novedades` (equipo o admin): sin Cerradas; con `?cerradas=1` y admin, solo las Cerradas de los últimos 60 días. Orden: urgente primero, después Pendiente antes que Hecha, después `para` ascendente con las sin fecha al final, después id. Forma: `{id, que, tipo, para, donde, urgente: bool, estado, evento: {id, tipo, fecha} | null, tieneFoto, asignados: [{id, nombre}], hechaPor: {id, nombre} | null}`.
- `GET /api/novedades/:id` misma forma, o 404.
- `POST /api/novedades` (admin) `{que, tipo, para?, donde?, evento_id?, urgente?, asignados: [personaId]}` → `201 {id, avisos}` (`avisos` lo llena Task 3; hasta entonces `{enviados: [], sinAviso: []}`).
- `PUT /api/novedades/:id` (admin) mismo cuerpo, reemplaza → `200 {avisos}`.
- `DELETE /api/novedades/:id` (admin) → 204.
- Validación (400 con mensaje): `que` vacío, tipo fuera de la lista, `para` inválida, `evento_id` inexistente, persona inexistente, persona dada de baja que no estaba ya asignada (`'<nombre> está dada de baja'`).

- [ ] **Step 1: Tests que fallan** en `test/novedades.test.js`: `'equipo ve novedades con asignados y sin teléfonos'`, `'orden: urgente, pendiente antes que hecha, por fecha'`, `'cerradas solo con ?cerradas=1 y para socios'`, `'validaciones dan 400'` (los seis casos de arriba), `'persona dada de baja: se mantiene si ya estaba, no se suma nueva'`, `'borrar el evento deja la novedad sin evento'` (evento → DELETE → `novedad.evento === null`), `'equipo no puede crear, editar ni borrar'` (403).
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar. Reusar `esFechaValida` y el patrón de `validar` de `src/rutas/eventos.js`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `novedades: tablas y API`.

### Task 2: Hecha, cerrar y reabrir

**Files:** Modify `src/rutas/novedades.js`, `test/novedades.test.js`.

**Interfaces:**
- `POST /api/novedades/:id/hecha {persona_id?}`: con equipo, `persona_id` obligatorio y asignado (si no, 403 `'Esta novedad no es tuya'`); con admin, `persona_id` opcional. Pendiente → Hecha, guarda `hecha_por` y `hecha_en`. Si está Cerrada → 409 `'Ya está cerrada'`. Si ya está Hecha → 200 sin cambios.
- `POST /api/novedades/:id/cerrar` (admin) → Cerrada (desde Pendiente o Hecha).
- `POST /api/novedades/:id/reabrir` (admin) → Pendiente, borra `hecha_por` y `hecha_en`.
- Las tres responden `200` con la novedad actualizada.

- [ ] **Step 1: Tests:** `'el asignado la marca hecha'` (hechaPor = su nombre), `'alguien no asignado no puede'` (403), `'socio la marca hecha sin persona'`, `'cerrar y reabrir'`, `'no se marca hecha una cerrada'` (409), `'equipo no puede cerrar ni reabrir'` (403).
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS. **Step 5:** Commit `novedades: hecha, cerrar y reabrir`.

### Task 3: Aviso de WhatsApp al asignar

**Files:** Create `src/avisos-novedades.js`, `test/avisos-novedades.test.js`. Modify `src/rutas/novedades.js`, `src/whatsapp.js` (timeout), `src/app.js` y `src/server.js` (pasar `appUrl` desde `process.env.APP_URL`).

**Interfaces:**
- `mensajeNovedad({tipo, que, para, urgente}, appUrl?) => string` con el texto de Global Constraints.
- `avisarAsignados(db, whatsapp, novedadId, personaIds, { appUrl, log }) => Promise<{ enviados: string[], sinAviso: { nombre: string, motivo: string }[] }>`. Motivos exactos: `'sin WhatsApp'`, `'dada de baja'`, `'WhatsApp no configurado'` (cuando `whatsapp` es null), o el mensaje de error del envío. Sin pausa entre envíos.
- `crearClienteWhatsApp` agrega `signal: AbortSignal.timeout(15000)` al fetch.
- `createApp({ db, archivosDir, whatsapp, appUrl })`. POST avisa a todos los asignados; PUT solo a los que no estaban antes.

- [ ] **Step 1: Tests:** `'mensaje con fecha, urgente y link'` (texto exacto con `Para el Jueves 18/12.` para `2026-12-18`), `'mensaje sin fecha ni link'`, `'avisa a cada asignado y cuenta los que no tienen WhatsApp'`, `'si falla uno, el resto sale'`, `'sin cliente de WhatsApp todos quedan como WhatsApp no configurado'`, y en `test/novedades.test.js`: `'crear avisa a los asignados'`, `'editar sin cambiar asignados no reenvía; sumar uno avisa solo a ese'`, `'la persona dada de baja no recibe aviso'`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS. **Step 5:** Commit `novedades: aviso de WhatsApp al asignar`.

### Task 4: Foto de la novedad

**Files:** Modify `src/rutas/novedades.js`. Create `test/novedades-foto.test.js`.

**Interfaces:** `PUT /api/novedades/:id/foto` (admin, multipart campo `archivo`, JPG/PNG/WebP hasta 10 MB; 400 `'La foto tiene que ser JPG, PNG o WebP'`, 413 `'La foto pesa más de 10 MB'`), `GET /api/novedades/:id/foto` (equipo o admin, `inline`), `DELETE /api/novedades/:id/foto` (admin). Reemplazar o borrar la novedad borra el archivo viejo. Mismo patrón que el rider (`defParamCharset: 'utf8'`).

- [ ] **Step 1: Tests:** `'socio sube foto y el equipo la ve'`, `'una foto HEIC se rechaza con 400'`, `'más de 10 MB da 413'`, `'reemplazar y borrar la novedad borran el archivo'`, `'equipo no puede subir'`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS. **Step 5:** Commit `novedades: foto`.

### Task 5: PWA de novedades

**Files:** Create `public/novedades.js`, `public/fechas-app.js` (helpers de fecha compartidos), `test/fechas-app.test.js`, `scripts/verificacion/novedades.py`. Modify `public/app.js`, `public/estilos.css`, `public/sw.js` (versión y archivos nuevos).

**Interfaces:**
- `public/fechas-app.js`: `etiquetaDia(texto) => string`, `hoyTexto(ahora?: Date) => 'yyyy-mm-dd'`, `estaVencida(novedad, hoy) => boolean` (true solo si `estado === 'Pendiente'` y `para < hoy`). `app.js` deja de tener sus propias copias.
- Barra de pestañas fija abajo con "Agenda" y "Novedades" y una burbuja con número: equipo, sus Pendientes; socios, las Hechas (para cerrar). El botón flotante "Cargar evento" / "Cargar novedad" queda arriba de la barra.
- Rutas: `#/novedades`, `#/novedad/:id`, `#/novedad/nueva`, `#/novedad/:id/editar`.
- Lista: equipo ve "Mías" (asignadas a su persona) y "Del resto"; socios ven "Para cerrar", "Pendientes" y un botón "Ver cerradas". Cada fila: tipo, qué, para cuándo (en rojo con "Vencida" si corresponde), dónde, asignados, marca de urgente.
- Detalle: todos los datos, la foto (con fetch y blob), enlace al evento si hay. Botones: el asignado con la novedad Pendiente ve "Ya lo hice"; los socios ven "Marcar hecha", "Cerrar", "Reabrir" y "Editar" según el estado.
- Formulario (socios): qué, tipo, para cuándo, dónde, evento (próximos eventos), asignados (como el personal del evento), urgente, foto. Después de guardar, aviso con el resultado: "Se avisó por WhatsApp a Nico y Facu" y, si hay, "No le llegó a Lean (sin WhatsApp)".

- [ ] **Step 1: Test que falla** `test/fechas-app.test.js`: `'estaVencida: hoy no, ayer sí, hecha no'`, `'etiquetaDia'`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar `fechas-app.js` y las vistas. **Step 4:** `npm test` PASS.
- [ ] **Step 5: Verificación** con `scripts/verificacion/novedades.py` a 390×844: socio carga una novedad para Nico con foto (ve el aviso del resultado), el equipo como Nico ve la burbuja con 1, abre la novedad, ve la foto, toca "Ya lo hice", y el socio la ve en "Para cerrar" y la cierra. Capturas para Matias. Repetir `equipo.py`, `socios.py` y `enlace_socio.py`.
- [ ] **Step 6:** Commit `pwa: novedades`.

### Task 6: Publicar

- [ ] **Step 1:** Revisión final de toda la rama.
- [ ] **Step 2:** Subir `etapa-2-novedades` a GitHub. Matias decide cómo se publica en Railway (hoy Railway sigue la rama `etapa-1-agenda`). Agregar la variable `APP_URL` con la dirección de la app.
