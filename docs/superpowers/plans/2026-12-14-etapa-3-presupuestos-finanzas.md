# App Tesoro Eventos, etapa 3 (Presupuestos y Finanzas): plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Presupuestos con PDF desde el celular y finanzas por evento (cobros, pagos al personal, gastos, ganancia por socio, resumen del mes), reemplazando la PWA de presupuestos y la planilla Control Pagos.

**Architecture:** Mismo servidor. Las cuentas de finanzas son funciones puras sobre la base en `src/finanzas.js`; las rutas en `src/rutas/presupuestos.js`, `src/rutas/finanzas.js` y `src/rutas/gastos.js`. Migraciones con `PRAGMA user_version` en `src/db.js`. En la PWA, `public/presupuestos.js`, `public/finanzas.js` y `public/gastos.js`; el PDF se arma en el celular con html2canvas + jsPDF servidos desde `public/vendor/`.

**Tech Stack:** el de las etapas 1 y 2, más html2canvas y jsPDF (copiados de npm a `public/vendor/`, sin CDN).

**Spec:** `docs/superpowers/specs/2026-12-14-etapa-3-presupuestos-finanzas-design.md` (y el diseño general `2026-12-13-app-tesoro-design.md`).

## Global Constraints

- El equipo nunca recibe montos de eventos, presupuestos ni de otras personas. La única plata que ve es la de sus propios gastos.
- Un evento está "en finanzas" si `estado = 'Confirmado'` y `fecha <= hoyAR()`. Un evento Cancelado no cuenta en ningún total, aunque tenga cobros.
- Todo número del mes va por el mes de la fecha del evento.
- Monto de persona: `NULL` = sin cargar; `0` es válido. Los socios no llevan monto.
- Ganancia = monto del evento − montos del personal − gastos aprobados (de personas, de socios y extras). A cada socio: ganancia / cantidad de socios + sus propios gastos aprobados de ese evento. Si el evento no tiene monto, la ganancia es `null` ("falta monto") y no suma en el resumen.
- Presupuesto: número entero correlativo, mostrado con 5 cifras (`00160`). Estados guardados: Presupuestado, Confirmado, Cancelado. Señado y Cobrado se calculan de los cobros del evento enganchado.
- Montos en pesos enteros. Textos en español rioplatense. Rama `etapa-3-presupuestos-finanzas`.

## Review Focus

1. Un evento cancelado con cobros no aparece en el resumen, ni en "para cargar pagos", ni en lo que se le debe a alguien. (Test en Task 3.)
2. Un evento sin monto muestra "falta monto" y el resumen lo cuenta aparte en vez de sumarlo como 0. (Test en Task 3.)
3. "Pagar todo" a una persona no marca pagos de eventos que todavía no pasaron ni de cancelados, y tocarlo dos veces no paga dos veces. (Test en Task 3.)
4. Con el PIN del equipo no se puede leer ninguna ruta de presupuestos ni de finanzas, y en la lista de gastos de un evento solo vienen los de la persona pedida. (Tests en Task 2, 3 y 4.)
5. Dos presupuestos creados casi a la vez no repiten número. (Test en Task 2.)

---

### Task 1: Migración de montos del personal

**Files:** Modify `src/db.js`, `src/schema.sql`, `src/rutas/eventos.js`. Create `test/migracion.test.js`. Modify `test/eventos.test.js` (los tests de tarifa cambian).

**Interfaces:**
- `abrirDb` aplica migraciones según `PRAGMA user_version`. Migración 1: recrea `asignaciones` con `monto INTEGER` (puede ser NULL) y `pagado_en TEXT`, copia los datos, y pone `monto = NULL` donde la persona es socia o el monto era 0. Deja `user_version = 1`. Una base nueva queda directo en versión 1.
- `POST/PUT /api/eventos` dejan de tomar la tarifa: el monto por persona es el que venga o `NULL`; para socios siempre `NULL`. La forma del evento para socios sigue teniendo `personal[].monto` (puede ser null).
- `tarifa` sigue en la tabla `personas` pero no se usa.

- [ ] **Step 1: Tests:** `'una base de versión 0 migra: montos 0 y de socios pasan a NULL, el resto se conserva'` (armar a mano una base vieja en un archivo temporal), `'migrar dos veces no rompe'`, `'asignar sin monto deja NULL'`, `'socio queda con monto NULL'`. Ajustar los tests de etapa 1 que esperaban la tarifa.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS. **Step 5:** Commit `finanzas: montos del personal sin tarifa (migración 1)`.

### Task 2: Presupuestos y sus ajustes

**Files:** Create `src/rutas/presupuestos.js`, `test/presupuestos.test.js`. Modify `src/schema.sql`, `src/app.js`.

**Interfaces:**
- Tablas: `presupuestos(id, numero INTEGER UNIQUE NOT NULL, tipo TEXT NOT NULL, cliente TEXT, lugar TEXT, fecha_evento TEXT, fecha_emision TEXT NOT NULL, descuento INTEGER NOT NULL DEFAULT 0, estado TEXT NOT NULL DEFAULT 'Presupuestado' CHECK(estado IN ('Presupuestado','Confirmado','Cancelado')), lamina TEXT NOT NULL DEFAULT 'auto' CHECK(lamina IN ('auto','si','no')), evento_id INTEGER UNIQUE REFERENCES eventos(id) ON DELETE SET NULL, creado TEXT NOT NULL, actualizado TEXT NOT NULL)` y `presupuesto_servicios(id, presupuesto_id REFERENCES presupuestos(id) ON DELETE CASCADE, orden INTEGER NOT NULL, descripcion TEXT NOT NULL, monto INTEGER NOT NULL)`.
- Ajustes (en `ajustes`, clave `presupuestos`, JSON): `{ proximoNumero: 160, contacto: { matias, lucas, instagram }, condiciones: { vigencia, reserva, cancelacion, formasPago }, lamina: { titulo, items: string[] } }`. `GET/PUT /api/ajustes/presupuestos` (socios).
- `totalPresupuesto(servicios, descuento) => number`; `llevaLamina(p) => boolean` (`si` → true, `no` → false, `auto` → algún servicio contiene "pantalla" sin distinguir mayúsculas ni tildes).
- Rutas (todas socios): `GET /api/presupuestos?q=` (busca en cliente, tipo y número; orden por número desc) → `[{id, numero, tipo, cliente, fechaEvento, total, estado, eventoId}]`; `GET /api/presupuestos/:id` → todo, con `servicios`, `total`, `llevaLamina` y `ajustes` (contacto, condiciones, lámina) para armar el documento; `POST` → `201 {id, numero}` (toma `proximoNumero` y lo incrementa en la misma transacción); `PUT /:id`; `POST /:id/duplicar` → `201 {id, numero}`; `DELETE /:id` solo si no está Confirmado (409 si lo está).
- `estado` en las respuestas es el estado mostrado; hasta Task 5 es el guardado.

- [ ] **Step 1: Tests:** `'crea con número correlativo desde proximoNumero'`, `'dos creaciones seguidas no repiten número'` (Promise.all de 5), `'total = suma de servicios menos descuento'`, `'llevaLamina: auto con "Pantalla LED", auto sin pantalla, si, no'`, `'duplicar da número nuevo y copia servicios'`, `'no se borra uno confirmado'`, `'ajustes se guardan y vuelven'`, `'equipo recibe 403 en todas las rutas'`, `'validaciones: tipo vacío, servicio sin descripción, montos negativos dan 400'`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS. **Step 5:** Commit `presupuestos: API, numeración y ajustes`.

### Task 3: Cuentas de finanzas

**Files:** Create `src/finanzas.js`, `src/rutas/finanzas.js`, `test/finanzas.test.js`. Modify `src/schema.sql`, `src/app.js`.

**Interfaces:**
- Tablas: `cobros(id, evento_id REFERENCES eventos(id) ON DELETE CASCADE, fecha TEXT NOT NULL, monto INTEGER NOT NULL, nota TEXT, creado TEXT NOT NULL)`. `gastos(id, evento_id REFERENCES eventos(id) ON DELETE CASCADE, persona_id REFERENCES personas(id), concepto TEXT NOT NULL, monto INTEGER NOT NULL, foto_archivo TEXT, estado TEXT NOT NULL CHECK(estado IN ('Pendiente','Aprobado','Rechazado')), pagado_en TEXT, creado TEXT NOT NULL)` (persona NULL = gasto extra de los socios). Esta task solo lee `gastos`; Task 4 los carga.
- `src/finanzas.js`:
  - `cuentaEvento(db, eventoId) => { eventoId, fecha, tipo, lugar, estado, monto, cobrado, estadoCobro: 'Falta monto'|'No cobrado'|'Parcial'|'Cobrado', personal: [{personaId, nombre, esSocio, monto, pagadoEn}], gastos: [{id, personaId, nombre, concepto, monto, estado, pagadoEn}], totalPersonal, totalGastos, ganancia: number|null, porSocio: [{personaId, nombre, monto: number|null}], faltanMontos: boolean }`.
  - `eventosEnFinanzas(db, mes, hoy) => cuentaEvento[]` (mes `'2027-01'`).
  - `paraCargarPagos(db, hoy) => [{eventoId, fecha, tipo, lugar, personas: [{personaId, nombre}]}]`: eventos en finanzas con alguna persona no socia con monto NULL.
  - `deudas(db, hoy) => [{personaId, nombre, total, items: [{tipo: 'pago'|'gasto', id, eventoId, fecha, evento, concepto?, monto}]}]`: montos no NULL sin pagar y gastos aprobados sin pagar de personas no socias, solo de eventos en finanzas.
  - `pagarDeuda(db, personaId, hoy) => { total }`: marca `pagado_en = hoy` en esos mismos items, en una transacción.
  - `resumenMes(db, mes, hoy) => { facturado, cobrado, pendienteCobro, pendientePersonal, ganancia, porSocio: [{personaId, nombre, monto}], eventos, eventosSinMonto, eventosConMontosSinCargar }`.
- Rutas (socios): `GET /api/finanzas/resumen?mes=`, `GET /api/finanzas/eventos?mes=`, `GET /api/finanzas/eventos/:id`, `GET /api/finanzas/para-cargar`, `PUT /api/finanzas/eventos/:id/montos {montos: [{persona_id, monto}]}` (solo personas asignadas no socias; monto entero ≥ 0 o null), `PUT /api/finanzas/eventos/:id/monto {monto}` (409 si el evento tiene presupuesto, desde Task 5), `POST /api/finanzas/eventos/:id/cobros {fecha, monto, nota?}`, `DELETE /api/finanzas/cobros/:id`, `GET /api/finanzas/deudas`, `POST /api/finanzas/deudas/:personaId/pagar`.

- [ ] **Step 1: Tests** (fijar `hoy` pasándolo a las funciones; las rutas usan `hoyAR()`): `'ganancia y parte de cada socio'` (monto 900000, personal 30000+45000, gasto extra 25000, gasto aprobado de Matias 10000 → ganancia 790000, Matias 405000, Lucas 395000), `'estado de cobro: falta monto, no cobrado, parcial, cobrado'`, `'evento sin monto: ganancia null y el resumen lo cuenta en eventosSinMonto'`, `'evento cancelado con cobros no suma en nada'` (resumen, para-cargar y deudas), `'evento futuro no está en finanzas'`, `'para cargar: null aparece, 0 no, socios no'`, `'deudas suma pagos y gastos aprobados, no pendientes ni rechazados'`, `'pagar dos veces no paga dos veces'`, `'resumen por mes del evento'` (cobro de noviembre para evento de enero cuenta en enero), `'equipo recibe 403 en finanzas'`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS. **Step 5:** Commit `finanzas: cuentas por evento, pagos, deudas y resumen`.

### Task 4: Gastos del equipo y de los socios

**Files:** Create `src/rutas/gastos.js`, `test/gastos.test.js`. Modify `src/app.js`.

**Interfaces:**
- `POST /api/eventos/:id/gastos {persona_id, concepto, monto}`: equipo, `persona_id` obligatorio y asignado al evento (403 `'Ese evento no es tuyo'`), estado Pendiente. Socios: `persona_id` null (gasto extra) o cualquier persona, estado Aprobado. Evento cancelado → 409.
- `GET /api/eventos/:id/gastos?persona_id=`: equipo, solo los de esa persona (sin `persona_id`, 400); socios, todos. Forma: `{id, personaId, nombre, concepto, monto, estado, tieneFoto}`.
- `POST /api/gastos/:id/aprobar`, `POST /api/gastos/:id/rechazar` (socios). `DELETE /api/gastos/:id`: socios cualquiera no pagado; equipo solo uno Pendiente de la persona que manda en `?persona_id=`.
- `PUT /api/gastos/:id/foto` (equipo dueño o socios; JPG/PNG/WebP hasta 10 MB, mismo patrón que la foto de novedades), `GET /api/gastos/:id/foto`.
- `GET /api/finanzas/gastos-pendientes` (socios) → lista con evento y persona.

- [ ] **Step 1: Tests:** `'el asignado carga un gasto y queda pendiente'`, `'alguien no asignado no puede'`, `'socio carga gasto propio y queda aprobado; extra sin persona también'`, `'aprobado suma en deudas; rechazado no'` (con Task 3), `'gasto aprobado del socio suma a su parte'`, `'el equipo solo ve los gastos de la persona pedida y sin persona da 400'`, `'equipo borra su pendiente, no uno aprobado'`, `'evento cancelado no acepta gastos'`, `'foto HEIC 400'`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS. **Step 5:** Commit `finanzas: gastos del equipo y de los socios`.

### Task 5: Presupuesto enganchado al evento

**Files:** Modify `src/rutas/presupuestos.js`, `src/rutas/eventos.js`, `src/rutas/finanzas.js`. Create `test/presupuesto-evento.test.js`.

**Interfaces:**
- `POST /api/presupuestos/:id/confirmar {evento_id?}`: con `evento_id`, engancha a ese evento (409 si ya tiene otro presupuesto); sin él, crea un evento Confirmado con fecha, tipo, cliente, lugar, `servicio` = descripciones separadas por coma, sin personal. En los dos casos el evento queda Confirmado con `monto = total`, y el presupuesto Confirmado. Sin `fecha_evento` → 400.
- `POST /api/presupuestos/:id/cancelar`: presupuesto Cancelado y su evento Cancelado.
- `PUT /api/presupuestos/:id` de uno enganchado actualiza el `monto` del evento.
- `PUT /api/eventos/:id` con estado Cancelado cancela su presupuesto. Si el evento tiene presupuesto, el `monto` que venga se ignora (manda el presupuesto). `PUT /api/finanzas/eventos/:id/monto` → 409 `'El monto lo pone el presupuesto'`.
- Estado mostrado del presupuesto: Cancelado si está cancelado; si está Confirmado y su evento tiene cobros, Cobrado cuando lo cobrado ≥ total y Señado si es menos.
- El evento para socios suma `presupuesto: {id, numero} | null`.

- [ ] **Step 1: Tests:** `'confirmar sin evento crea uno con los datos y el monto'`, `'confirmar a un evento existente le pone el monto'`, `'no se enganchan dos presupuestos al mismo evento'`, `'editar el presupuesto cambia el monto del evento'`, `'cancelar el presupuesto cancela el evento y al revés'`, `'Señado y Cobrado según cobros'`, `'el monto a mano se rechaza si hay presupuesto'`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS. **Step 5:** Commit `presupuestos: enganche con el evento`.

### Task 6: PWA de presupuestos

**Files:** Create `public/presupuestos.js`, `public/documento-presupuesto.js`, `public/vendor/html2canvas.min.js`, `public/vendor/jspdf.umd.min.js`, `scripts/verificacion/presupuestos.py`. Modify `public/app.js`, `public/novedades.js` (barra con 4 pestañas para socios), `public/estilos.css`, `public/sw.js`.

**Interfaces:**
- Pestañas de socios: Agenda, Novedades, Presupuestos, Finanzas (el equipo sigue con dos). `barraPestanas(activa, datos)` recibe `{ novedades, finanzas }` para las burbujas.
- Rutas: `#/presupuestos`, `#/presupuesto/nuevo`, `#/presupuesto/:id` (documento), `#/presupuesto/:id/editar`, `#/presupuestos/ajustes`.
- `documento-presupuesto.js`: `armarDocumento(p) => HTMLElement` de 794 px de ancho (A4): logo, número `Presupuesto 00160`, fechas, cliente, lugar, servicios con montos, descuento, total, condiciones, contacto de Matias y Lucas con teléfono, Instagram, y la lámina de pantalla en una página aparte si `llevaLamina`.
- PDF: `html2canvas` de cada página → `jsPDF` A4 → `File` `Presupuesto-00160-<cliente>.pdf`; compartir con `navigator.share({ files })` si `navigator.canShare` lo acepta, si no, descargar.
- Formulario: tipo, cliente, lugar, fecha del evento, fecha de emisión (hoy por defecto), servicios (agregar, quitar, descripción y total), descuento, total en vivo, lámina (automática, sí, no). Documento: botones Compartir PDF, Editar, Confirmar (elige un evento próximo sin presupuesto o "Crear evento nuevo"), Cancelar, Duplicar.

- [ ] **Step 1:** Copiar las librerías desde npm (`html2canvas`, `jspdf`) a `public/vendor/` con su licencia; revisar su documentación actual antes de usarlas.
- [ ] **Step 2:** Construir las vistas.
- [ ] **Step 3: Verificación** con `scripts/verificacion/presupuestos.py` a 390×844: cargar ajustes, crear un presupuesto con "Pantalla LED 3x2" (el documento trae la lámina), descargar el PDF (el archivo existe y empieza con `%PDF`), confirmar creando evento (aparece en la agenda con el monto), duplicar. Capturas del documento para Matias. Repetir las recorridas anteriores.
- [ ] **Step 4:** Commit `pwa: presupuestos con PDF`.

### Task 7: PWA de finanzas y gastos

**Files:** Create `public/finanzas.js`, `public/gastos.js`, `scripts/verificacion/finanzas.py`. Modify `public/app.js` (formulario de evento sin montos por persona; monto del evento de solo lectura si tiene presupuesto; sección de gastos en el detalle), `public/app.js` Ajustes (sin tarifa), `public/estilos.css`, `public/sw.js`.

**Interfaces:**
- Rutas: `#/finanzas` (mes actual, con selector de mes), `#/finanzas/evento/:id`, `#/finanzas/pagos` (para cargar), `#/finanzas/deudas`, `#/finanzas/deuda/:personaId`, `#/finanzas/gastos`.
- `#/finanzas`: resumen del mes arriba (facturado, cobrado, pendiente de cobro, pendiente al personal, ganancia y lo de cada socio; "N eventos sin monto" si hay), accesos con número a "Para cargar pagos", "Gastos para aprobar" y "A pagar al personal", y la lista de eventos del mes con estado de cobro y ganancia.
- Detalle financiero: monto (editable si no tiene presupuesto), cobros (agregar con fecha y monto, borrar), personal con su monto, gastos con aprobar o rechazar, agregar gasto extra o gasto propio del socio, ganancia y parte de cada socio.
- Burbuja de Finanzas: eventos para cargar más gastos para aprobar.
- Equipo, en el detalle del evento donde está asignado: "Mis gastos" con estado y "Cargar un gasto" (concepto: Comida, Combustible u Otro con texto, monto, foto opcional).

- [ ] **Step 1:** Construir las vistas.
- [ ] **Step 2: Verificación** con `scripts/verificacion/finanzas.py`: evento pasado con dos personas; el socio ve "Para cargar pagos", carga los montos; Nico (equipo) carga un gasto de combustible con foto; el socio lo aprueba; registra una seña y un saldo; la ganancia y la parte de cada socio dan lo esperado; "Pagar todo" a Nico y desaparece de la lista; el equipo no ve ningún monto fuera de sus gastos. Capturas. Repetir todas las recorridas anteriores.
- [ ] **Step 3:** Commit `pwa: finanzas y gastos`.

### Task 8: Revisión y publicación

- [ ] **Step 1:** Revisión final de toda la rama.
- [ ] **Step 2:** Subir la rama; Matias decide cómo se publica.
