# App Tesoro Eventos, etapa 1 (ingreso, Ajustes, agenda y avisos): plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Una PWA para celular, servida por Node en Railway, donde el equipo entra con un PIN único y ve la agenda con su rider, los socios cargan eventos y personas, y el servidor manda los resúmenes de WhatsApp de lunes y miércoles.

**Architecture:** Un solo servidor Express 5 (ESM) con base SQLite (better-sqlite3) entrega la API bajo `/api` y la PWA estática desde `public/`. `createApp({ db, archivosDir, whatsapp })` arma la app sin efectos laterales para poder testearla con supertest; `src/server.js` la levanta y programa las tareas con node-cron. Los riders se guardan en disco en `ARCHIVOS_DIR` (volumen de Railway).

**Tech Stack:** Node 20+, Express 5, better-sqlite3, node-cron 4, multer 2, node:test + supertest, crypto.scrypt para PIN y claves, PWA en HTML/CSS/JS sin framework (como las otras apps de Matias).

**Spec:** `docs/superpowers/specs/2026-12-13-app-tesoro-design.md`. Este plan cubre la etapa 1 del orden de construcción. Novedades, presupuestos y finanzas, recibos y hoja de ruta, y migración y corte van en planes propios.

## Global Constraints

- Repo nuevo `tesoroeventos/tesoro-app` en GitHub; Railway publica en cada push a `main`.
- Node 22 (better-sqlite3 13 no anda con Node 20). `package.json` con `"type": "module"`; scripts `"start": "node src/server.js"` y `"test": "node --test"`.
- Fechas de eventos siempre como texto `yyyy-mm-dd`. Nunca `toISOString()` para fechas de eventos. En el frontend se parsean partiendo por `-` y armando `new Date(año, mes - 1, día)`.
- "Hoy" y las tareas programadas se calculan en `America/Argentina/Buenos_Aires` (Railway corre en UTC).
- Montos en pesos enteros (`INTEGER`).
- Ninguna respuesta pedida con sesión de equipo incluye montos, tarifas ni teléfonos.
- El equipo no puede crear, modificar ni borrar nada en esta etapa.
- Secretos (UltraMsg) solo en variables de entorno: `ULTRAMSG_INSTANCE`, `ULTRAMSG_TOKEN`. Otras variables: `PORT`, `DB_PATH`, `ARCHIVOS_DIR`, `BACKUP_DIR`.
- Interfaz en español rioplatense, pensada primero para celular (ancho mínimo 360 px), usable en PC. Marca: logo de Tesoro, acento verde lima `#C3D118`.
- Estados de evento: `Confirmado`, `Pendiente`, `Tentativo`, `Cancelado` (decisión de Claude; se verifican contra la agenda real en el plan de migración).

## Review Focus

1. Un evento cargado para un día se ve en ese día en el celular y entra en el resumen correcto, aunque el servidor esté en UTC y sean las 22:00 en Argentina. (Tests en Task 2 y Task 7.)
2. Cuando los socios cambian el PIN del equipo, quien tenía el PIN viejo vuelve a la pantalla de PIN, sin errores raros. (Test en Task 3.)
3. Una persona dada de baja sigue apareciendo en sus eventos viejos, pero no aparece para elegir nombre, no se puede asignar a eventos nuevos y no recibe avisos. (Tests en Task 4, Task 5 y Task 7.)
4. Un rider que no es PDF ni imagen, o que pesa más de 15 MB, se rechaza con un mensaje claro; reemplazar un rider borra el archivo anterior. (Tests en Task 6.)
5. Si UltraMsg falla con una persona, el resto de los avisos sale igual y la falla queda en el log. (Test en Task 7.)

---

## Estructura de archivos

```
src/server.js            arranque: abre DB, createApp, listen, programarTareas
src/app.js               createApp({ db, archivosDir, whatsapp }) -> express app
src/db.js                abrirDb(path) -> Database, aplica schema.sql
src/schema.sql           tablas
src/fechas.js            hoyAR, domingoDeSemana, etiquetaDia
src/auth.js              hash/verificación, sesiones, middlewares
src/rutas/ingreso.js     /api/ingreso/*, /api/salir
src/rutas/personas.js    /api/personas
src/rutas/ajustes.js     /api/ajustes/pin
src/rutas/eventos.js     /api/eventos (+ rider)
src/whatsapp.js          crearClienteWhatsApp
src/avisos.js            construirResumenes, enviarResumenes
src/backup.js            hacerBackup
src/tareas.js            programarTareas
scripts/crear-admin.js   alta/cambio de clave de un socio por consola
public/                  PWA (index.html, app.js, estilos.css, manifest.webmanifest, sw.js, iconos/)
test/                    un archivo por módulo, más test/ayuda.js
```

`test/ayuda.js` exporta `appDePrueba()` → `{ app, db, archivosDir, whatsapp }` con DB `:memory:`, carpeta temporal y un whatsapp falso que guarda los envíos en `whatsapp.enviados`. También `tokenEquipo(app)` y `tokenAdmin(app)`, que dejan cargado el PIN `1234` y el admin `matias` / `clave-matias`.

---

### Task 1: Bocetos de pantallas y aprobación de Matias

No hay código. Usar el skill frontend-design.

- [ ] **Step 1:** Bocetar en HTML estático, a 390 px de ancho: pantalla de PIN, elegir nombre, agenda del equipo (con "Mis eventos" arriba), detalle de evento con botón de rider, carga y edición de evento (admin, con monto y personal con monto editable), Ajustes (personas y PIN).
- [ ] **Step 2:** Mandárselo a Matias y anotar en `docs/superpowers/specs/2026-12-13-app-tesoro-design.md`, sección "Aspecto", lo que aprobó (colores, tipografía, componentes).
- [ ] **Step 3:** No pasar a Task 8 sin esa aprobación. Tasks 2 a 7 no dependen de esto.

### Task 2: Base del proyecto, base de datos y fechas

**Files:**
- Create: `package.json`, `.gitignore`, `src/db.js`, `src/schema.sql`, `src/fechas.js`, `src/app.js` (solo `GET /api/salud`), `test/ayuda.js`
- Test: `test/fechas.test.js`, `test/db.test.js`

**Interfaces:**
- Produces: `abrirDb(path: string) => Database`; `hoyAR(ahora?: Date) => 'yyyy-mm-dd'`; `domingoDeSemana(fecha: 'yyyy-mm-dd') => 'yyyy-mm-dd'` (lunes a domingo); `etiquetaDia(fecha) => string` como `'Viernes 15/01'`; `createApp({ db, archivosDir, whatsapp }) => express.Application`.

Schema (`src/schema.sql`, con `CREATE TABLE IF NOT EXISTS`, `PRAGMA foreign_keys = ON` y `journal_mode = WAL` en `abrirDb`):

```sql
admins(id INTEGER PK, usuario TEXT UNIQUE NOT NULL, nombre TEXT NOT NULL, clave_hash TEXT NOT NULL)
ajustes(clave TEXT PK, valor TEXT NOT NULL)            -- 'pin_equipo_hash', 'pin_version'
sesiones(token TEXT PK, rol TEXT NOT NULL CHECK(rol IN ('equipo','admin')),
         admin_id INTEGER REFERENCES admins(id), pin_version INTEGER, creada TEXT NOT NULL)
personas(id INTEGER PK, nombre TEXT UNIQUE NOT NULL, telefono TEXT, tarifa INTEGER NOT NULL DEFAULT 0,
         activo INTEGER NOT NULL DEFAULT 1, es_socio INTEGER NOT NULL DEFAULT 0)
eventos(id INTEGER PK, fecha TEXT NOT NULL, estado TEXT NOT NULL CHECK(estado IN ('Confirmado','Pendiente','Tentativo','Cancelado')),
        tipo TEXT NOT NULL, cliente TEXT, lugar TEXT, servicio TEXT, vehiculo TEXT, observaciones TEXT,
        monto INTEGER, rider_archivo TEXT, rider_nombre TEXT, creado TEXT NOT NULL, actualizado TEXT NOT NULL)
asignaciones(evento_id INTEGER REFERENCES eventos(id) ON DELETE CASCADE, persona_id INTEGER REFERENCES personas(id),
             monto INTEGER NOT NULL, PRIMARY KEY(evento_id, persona_id))
```

- [ ] **Step 1: Tests que fallan**

```js
// test/fechas.test.js
test('hoyAR usa la hora argentina aunque el servidor esté en UTC', () => {
  assert.equal(hoyAR(new Date('2027-01-11T01:30:00Z')), '2027-01-10'); // 22:30 del domingo en AR
  assert.equal(hoyAR(new Date('2027-01-11T03:00:00Z')), '2027-01-11');
});
test('domingoDeSemana', () => {
  assert.equal(domingoDeSemana('2027-01-11'), '2027-01-17'); // lunes
  assert.equal(domingoDeSemana('2027-01-17'), '2027-01-17'); // domingo
});
test('etiquetaDia', () => assert.equal(etiquetaDia('2027-01-15'), 'Viernes 15/01'));

// test/db.test.js
test('abrirDb crea las tablas y rechaza un estado inválido', () => {
  const db = abrirDb(':memory:');
  assert.throws(() => db.prepare(`INSERT INTO eventos (fecha, estado, tipo, creado, actualizado)
    VALUES ('2027-01-15','Raro','Casamiento','x','x')`).run());
});
```

- [ ] **Step 2:** `npm test` → FAIL (módulos inexistentes).
- [ ] **Step 3:** Implementar. `hoyAR` con `Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' })`. `domingoDeSemana` y `etiquetaDia` operan sobre año, mes y día enteros, sin `Date` en UTC.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `base: proyecto, schema y fechas`.

### Task 3: Ingreso y sesiones

**Files:**
- Create: `src/auth.js`, `src/rutas/ingreso.js`, `src/rutas/ajustes.js`, `scripts/crear-admin.js`
- Modify: `src/app.js`
- Test: `test/ingreso.test.js`

**Interfaces:**
- Produces: `hashSecreto(s) => Promise<string>` y `verificarSecreto(s, hash) => Promise<boolean>` (scrypt con salt, formato `salt:hash` en hex); `definirPinEquipo(db, pin) => Promise<void>` (guarda el hash e incrementa `pin_version`); `requiereEquipo` (acepta sesión de equipo vigente o de admin) y `requiereAdmin`, middlewares que leen `Authorization: Bearer <token>` y dejan `req.sesion = { rol, adminId }`.
- Rutas: `POST /api/ingreso/equipo {pin}` → `200 {token, rol:'equipo'}` o `401 {error:'PIN incorrecto'}`; `POST /api/ingreso/admin {usuario, clave}` → `200 {token, rol:'admin', nombre}` o `401`; `POST /api/salir` → `204`; `PUT /api/ajustes/pin {pin}` (admin; 4 a 8 dígitos, si no `400`) → `204`.
- `scripts/crear-admin.js <usuario> <nombre>` lee la clave de `CLAVE` y crea o actualiza el admin.

- [ ] **Step 1: Tests que fallan**

```js
test('PIN correcto da token de equipo; PIN incorrecto da 401', ...)      // status 200 con rol 'equipo' / 401
test('admin con clave correcta entra; con clave mala 401', ...)
test('cambiar el PIN deja afuera a las sesiones de equipo viejas', async () => {
  const { app } = appDePrueba();
  const tEq = await tokenEquipo(app); const tAd = await tokenAdmin(app);
  await request(app).put('/api/ajustes/pin').set('Authorization', `Bearer ${tAd}`).send({ pin: '5678' }).expect(204);
  await request(app).get('/api/eventos').set('Authorization', `Bearer ${tEq}`).expect(401);
  await request(app).get('/api/eventos').set('Authorization', `Bearer ${tAd}`).expect(200);
});
test('equipo no puede cambiar el PIN', ...)                               // 403
test('PIN "12a4" o de 3 dígitos da 400', ...)
```

(`GET /api/eventos` puede devolver `[]` fijo hasta Task 5.)

- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implementar. Tokens: `crypto.randomBytes(32).toString('hex')`. Las sesiones de equipo guardan `pin_version`; si no coincide con la actual, 401.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `ingreso: PIN de equipo, claves de socios y sesiones`.

### Task 4: Personas

**Files:**
- Create: `src/rutas/personas.js`
- Test: `test/personas.test.js`

**Interfaces:**
- `GET /api/personas` con equipo → `[{id, nombre, es_socio}]` solo activas, ordenadas por nombre. Con admin → todas con `{id, nombre, telefono, tarifa, activo, es_socio}`.
- `POST /api/personas {nombre, telefono?, tarifa?, es_socio?}` (admin) → `201 {id}`; nombre repetido (sin distinguir mayúsculas) → `409 {error:'Ya existe una persona con ese nombre'}`.
- `PUT /api/personas/:id {nombre?, telefono?, tarifa?, activo?, es_socio?}` (admin) → `204`. No hay DELETE: se da de baja con `activo: 0`.
- Teléfono normalizado a solo dígitos y guardado así (ej. `5493487000000`).

- [ ] **Step 1: Tests que fallan**

```js
test('equipo ve solo nombres de personas activas, sin teléfono ni tarifa', async () => {
  // admin crea 'Nico' (tarifa 30000, tel '+54 9 3487 00-0000') y 'Valen'; da de baja a 'Valen'
  // GET con equipo:
  assert.deepEqual(res.body, [{ id: idNico, nombre: 'Nico', es_socio: 0 }]);
});
test('admin ve teléfono normalizado y tarifa', ...)   // telefono === '5493487000000', tarifa === 30000
test('nombre repetido da 409', ...)                    // 'nico' contra 'Nico'
test('equipo no puede crear personas', ...)            // 403
```

- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS.
- [ ] **Step 5:** Commit `personas: alta, edición y baja`.

### Task 5: Eventos y personal asignado

**Files:**
- Create: `src/rutas/eventos.js`
- Test: `test/eventos.test.js`

**Interfaces:**
- `GET /api/eventos?desde=yyyy-mm-dd&hasta=yyyy-mm-dd` (equipo o admin). `desde` por defecto es `hoyAR()`; sin `hasta` no hay tope. Orden por fecha. Cada evento: `{id, fecha, estado, tipo, cliente, lugar, servicio, vehiculo, observaciones, tieneRider, personal:[{id, nombre}]}`. Con admin se agregan `monto` y `personal[].monto`.
- `GET /api/eventos/:id`: la misma forma, o `404`.
- `POST /api/eventos` (admin) con `{fecha, estado, tipo, cliente?, lugar?, servicio?, vehiculo?, observaciones?, monto?, personal:[{persona_id, monto?}]}` → `201 {id}`. Si falta `monto` en un ítem de personal, toma `personas.tarifa`. Las personas socias se guardan con `monto` 0 (cobran por el 50/50). Una persona inactiva → `400 {error:'<nombre> está dada de baja'}`. Fecha que no es `yyyy-mm-dd` válida o estado fuera de la lista → `400`.
- `PUT /api/eventos/:id`: mismo cuerpo, reemplaza todo; las asignaciones se reemplazan en una transacción. Una persona inactiva que ya estaba asignada se puede mantener; agregarla de nuevo da `400`.
- `DELETE /api/eventos/:id` (admin) → `204`; borra también el archivo de rider.

- [ ] **Step 1: Tests que fallan**

```js
test('equipo ve eventos desde hoy, con personal, sin montos', async () => {
  // admin crea evento 2027-01-15 'Casamiento' monto 900000 con Nico (tarifa 30000)
  const ev = res.body[0];
  assert.equal(ev.monto, undefined);
  assert.deepEqual(ev.personal, [{ id: idNico, nombre: 'Nico' }]);
});
test('admin ve monto del evento y monto por persona; sin monto toma la tarifa', ...) // personal[0].monto === 30000
test('monto por persona editable en un evento puntual', ...)                          // monto 45000 se respeta
test('socio asignado queda con monto 0', ...)
test('no se puede asignar una persona dada de baja', ...)                             // 400 con su nombre
test('persona dada de baja sigue figurando en un evento viejo', ...)
test('estado inválido o fecha "15/01/2027" dan 400', ...)
test('equipo no puede crear, editar ni borrar eventos', ...)                          // 403 x3
```

- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS.
- [ ] **Step 5:** Commit `eventos: agenda con personal asignado`.

### Task 6: Rider del evento

**Files:**
- Modify: `src/rutas/eventos.js`
- Test: `test/rider.test.js`

**Interfaces:**
- `PUT /api/eventos/:id/rider` (admin), multipart con el campo `archivo`. Acepta `application/pdf`, `image/jpeg`, `image/png` y `image/webp`, hasta 15 MB. Guarda en `archivosDir/riders/<evento_id>-<timestamp>.<ext>` y actualiza `rider_archivo` y `rider_nombre` (el nombre original). Responde `204`. Si el tipo es otro: `400 {error:'El rider tiene que ser PDF o imagen'}`. Si es muy grande: `413 {error:'El archivo pesa más de 15 MB'}`.
- `GET /api/eventos/:id/rider` (equipo o admin) descarga el archivo con `Content-Disposition: attachment; filename="<rider_nombre>"`. Sin rider: `404`.
- `DELETE /api/eventos/:id/rider` (admin) → `204`.

- [ ] **Step 1: Tests que fallan**

```js
test('admin sube un PDF y el equipo lo descarga', ...)          // tieneRider true; GET devuelve los mismos bytes
test('reemplazar el rider borra el archivo anterior', ...)       // fs.existsSync(viejo) === false
test('un .exe se rechaza con 400', ...)
test('un archivo de 16 MB se rechaza con 413', ...)
```

- [ ] **Step 2:** FAIL. **Step 3:** Implementar con multer 2 (`limits.fileSize`, `fileFilter`). Consultar la documentación actual de multer antes de escribir. **Step 4:** PASS.
- [ ] **Step 5:** Commit `eventos: rider en PDF o imagen`.

### Task 7: Avisos de WhatsApp, tareas programadas y backup

**Files:**
- Create: `src/whatsapp.js`, `src/avisos.js`, `src/tareas.js`, `src/backup.js`, `src/server.js`
- Test: `test/avisos.test.js`, `test/backup.test.js`

**Interfaces:**
- `crearClienteWhatsApp({ instance, token, fetch = globalThis.fetch }) => { enviar(telefono, texto): Promise<void> }` hace POST a `https://api.ultramsg.com/<instance>/messages/chat` con `token`, `to` y `body` como `application/x-www-form-urlencoded`, y lanza un error si la respuesta no es ok.
- `construirResumenes(db, hoy) => [{ personaId, telefono, mensaje }]`: toma eventos con `hoy <= fecha <= domingoDeSemana(hoy)` y estado distinto de `Cancelado`, y arma un mensaje por persona activa con teléfono que tenga al menos uno. Los socios entran.
- `enviarResumenes(db, whatsapp, hoy, { pausaMs = 1000 }) => Promise<{ enviados: number, fallidos: number }>`.
- `hacerBackup(db, dir, hoy) => Promise<string>` escribe `dir/tesoro-<hoy>.db` con `db.backup()` y deja solo los 14 más nuevos.
- `programarTareas({ db, whatsapp, backupDir })`: `'0 8 * * 1,3'` corre el resumen y `'0 3 * * *'` el backup, los dos con `timezone: 'America/Argentina/Buenos_Aires'`.

El texto del mensaje es el que reciben hoy desde el Apps Script, para que el equipo no note el cambio:

```
*🎵 TESORO EVENTOS*
_Tus eventos de esta semana:_
━━━━━━━━━━━━━━

📅 *<etiquetaDia>*
🎤 <tipo>
📍 <lugar>          (solo si hay)
🔧 <servicio>       (solo si hay)
🚐 <vehiculo>       (solo si hay)
─────────           (entre eventos)
...
━━━━━━━━━━━━━━
📦 No te olvides de reservar tu equipamiento
```

- [ ] **Step 1: Tests que fallan**

```js
test('resumen del lunes: eventos de hoy al domingo, sin cancelados, uno por persona', () => {
  // eventos: 2027-01-11 Nico, 2027-01-16 Nico+Lean, 2027-01-18 Nico (semana siguiente), 2027-01-13 Lean Cancelado
  const r = construirResumenes(db, '2027-01-11');
  assert.equal(r.length, 2);
  const nico = r.find(x => x.personaId === idNico);
  assert.ok(nico.mensaje.includes('Lunes 11/01') && nico.mensaje.includes('Sábado 16/01'));
  assert.ok(!nico.mensaje.includes('18/01'));
});
test('persona sin teléfono o dada de baja no recibe', ...)
test('si falla el envío a uno, el resto sale y se cuenta el fallido', async () => {
  // whatsapp falso que lanza error para el teléfono de Lean
  assert.deepEqual(await enviarResumenes(db, wa, '2027-01-11', { pausaMs: 0 }), { enviados: 1, fallidos: 1 });
});
test('el cliente manda el form a UltraMsg', ...)            // fetch falso: url y body con to y body correctos
test('backup crea el archivo y deja solo 14', ...)          // en backup.test.js
```

- [ ] **Step 2:** FAIL. **Step 3:** Implementar. En `server.js` leer las variables de entorno (`DB_PATH` por defecto `./data/tesoro.db`, `ARCHIVOS_DIR` `./data/archivos`, `BACKUP_DIR` `./data/backups`), y si faltan las de UltraMsg loguear una advertencia sin mandar avisos. Revisar la documentación de node-cron 4 antes de programar. **Step 4:** PASS.
- [ ] **Step 5:** Commit `avisos de lunes y miércoles y backup diario`.

### Task 8: PWA del equipo

Necesita la aprobación de Task 1.

**Files:**
- Create: `public/index.html`, `public/app.js`, `public/estilos.css`, `public/manifest.webmanifest`, `public/sw.js`, `public/iconos/`
- Modify: `src/app.js` (sirve `public/` con `express.static`)

**Interfaces:**
- Consumes: las rutas de Tasks 3 a 6.
- En `localStorage` (con try/catch) se guardan `tesoro.token`, `tesoro.rol` y `tesoro.personaId`.
- Flujo: sin token, pantalla de PIN. Con token de equipo y sin `personaId`, elegir nombre (con opción "Cambiar mi nombre" en el menú). Después, agenda con "Mis eventos" arriba y el resto abajo, agrupados por día, con el color de cada estado. Al tocar un evento se abre el detalle, con un botón "Bajar rider" si hay rider. La descarga se hace con fetch y blob, mandando el header de autorización. Si cualquier respuesta da 401, se borra el token y vuelve al PIN.
- El service worker cachea el shell de la app. La última agenda bajada se guarda para verla sin señal, con la leyenda "Sin conexión, mostrando lo último guardado".

- [ ] **Step 1:** Construir según los bocetos aprobados.
- [ ] **Step 2: Verificación.** Con `npm start` y datos de prueba, en Playwright a 390×844: PIN, elegir nombre, ver "Mis eventos", abrir el detalle y bajar el rider. Cambiar el PIN desde la API y comprobar que la app vuelve a la pantalla de PIN. Sacar capturas y mostrárselas a Matias.
- [ ] **Step 3:** Commit `pwa: vista del equipo`.

### Task 9: PWA de los socios

**Files:**
- Modify: `public/index.html`, `public/app.js`, `public/estilos.css`

**Interfaces:**
- En la pantalla de PIN, un enlace "Soy socio" lleva al ingreso con usuario y clave.
- El socio ve la misma agenda, más montos, un botón para cargar evento y la edición dentro del detalle. Formulario de evento: fecha, estado, tipo, cliente, lugar, servicio, vehículo, observaciones y monto. El personal se elige de la lista de activos y el monto de cada uno sale de su tarifa pero se puede editar. También se sube o se quita el rider.
- Ajustes: lista de personas (alta, edición, dar de baja o reactivar, marcar socio) y cambio de PIN del equipo, con un aviso antes de confirmar: "Todo el equipo va a tener que poner el PIN nuevo".
- En PC (más de 900 px) la agenda y el detalle se ven lado a lado.

- [ ] **Step 1:** Construir según los bocetos aprobados.
- [ ] **Step 2: Verificación.** En Playwright a 390×844 y a 1280×800: entrar como socio, crear persona, crear evento con dos personas cambiando un monto, subir rider, cambiar el PIN. Revisar desde la sesión de equipo que no aparezcan montos. Sacar capturas.
- [ ] **Step 3:** Commit `pwa: carga de eventos y ajustes para socios`.

### Task 10: Puesta en Railway

- [ ] **Step 1:** Crear el repo `tesoroeventos/tesoro-app` y subir. Matias crea el servicio en Railway desde el repo, con un volumen montado en `/data`.
- [ ] **Step 2:** Variables: `DB_PATH=/data/tesoro.db`, `ARCHIVOS_DIR=/data/archivos`, `BACKUP_DIR=/data/backups`, `ULTRAMSG_INSTANCE` y `ULTRAMSG_TOKEN`. Matias las pone en Railway; no se escriben en el chat. Las cuentas de Matias y Lucas se crean con `CLAVE=... node scripts/crear-admin.js matias "Matias"` desde la consola de Railway.
- [ ] **Step 3: Verificación.** `GET /api/salud` → `200`. Entrar desde el celular de Matias, cargar un evento de prueba asignado a él mismo y disparar el resumen a mano (con un endpoint admin temporal o con `task.execute()` desde la consola) para ver que le llega el WhatsApp. Después borrar el evento de prueba.
- [ ] **Step 4:** Commit de lo que haya cambiado y anotar la URL en la memoria del proyecto.
