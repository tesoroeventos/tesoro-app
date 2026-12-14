# Etapa 4: hoja de ruta. Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cada evento de la agenda puede tener una hoja de ruta que los socios arman (borrador, publicar, últimos cambios) y el equipo lee y baja en PDF, con catálogos de luces, equipos y vehículos en Ajustes.

**Architecture:** La hoja es un documento JSON por evento guardado en SQLite (borrador con versión, más la última publicada con sus catálogos incrustados). La lógica sin pantalla (hoja vacía, normalizar, fechas del cronograma, diferencias, pendientes) vive en un módulo compartido `public/hoja/comun.js` que usan el servidor y el celular. El editor, el dibujo (SVG) y el PDF se pasan desde la app vieja (`/home/claude/tesoroeventos/hoja-de-ruta/index.html`, repo tesoroeventos/hoja-de-ruta) a módulos con el helper `el()`.

**Tech Stack:** Node 22, Express 5, better-sqlite3, node:test + supertest, PWA vanilla JS, jsPDF 4.2.1 (ya en `public/vendor`), Playwright (python) para las recorridas.

**Spec:** `docs/superpowers/specs/2026-12-14-etapa-4-hoja-de-ruta-design.md`

## Global Constraints

- Solo los socios crean, editan, publican, despublican, borran y duplican hojas y editan catálogos. El equipo solo lee la versión publicada. Se controla en el servidor (`requiereAdmin` / `requiereEquipo`).
- La hoja nunca muestra montos. El equipo nunca recibe el borrador.
- Fecha, tipo (como nombre), cliente, lugar, servicio y personal salen del evento en vivo, no se guardan en la hoja ni entran en "Últimos cambios".
- Quiénes arman = personal asignado al evento, en vivo, más `armadoExtra` (nombres de afuera) guardados en la hoja.
- Cronograma: cada renglón tiene `dia` ∈ {-2, -1, 0, 1} con las etiquetas "2 días antes", "Día antes", "Día del evento", "Día después"; por defecto 0. La fecha se calcula desde la del evento y se muestra como "Jue 24/09".
- Sin calculador de address ni aviso de address superpuestos. Universo y address se cargan a mano por luz.
- Nada interactivo para el equipo (sin checklist para marcar, sin "Armado OK", sin novedades desde la hoja).
- Ningún WhatsApp nuevo. El resumen de lunes y miércoles suma el renglón `🗺️ Tiene hoja de ruta: mirala en la app` en los eventos con hoja publicada.
- Fechas como texto `yyyy-mm-dd`, nunca `toISOString` para fechas de evento. Textos de pantalla en castellano rioplatense, sin rayas largas.
- Estilo de la app: azul #0F1A2E, superficie #18253F, lima #C3D118, Barlow / Barlow Condensed / Permanent Marker (cinta).

## Review Focus

1. Un nombre con `<`, `&` o `"` en el plano, una estructura, una luz o un renglón tiene que verse tal cual en el plano, la planta y el PDF, sin romper el SVG ni ejecutar nada (el dibujo se arma como texto SVG).
2. Dos socios editan la misma hoja: el guardado con versión vieja no pisa (409), y lo que quedó pendiente en el celular sin señal se recupera al volver a abrir y pregunta con cuál quedarse si el servidor cambió.
3. El equipo pide la hoja de un evento sin publicar, despublicada o borrada: 404, nunca el borrador, y su copia guardada en el celular se borra al recibir 404.
4. Se borra del catálogo un tipo de luz o un vehículo que una hoja usa: la hoja publicada y el borrador lo siguen mostrando con su nombre y color.
5. Se mueve la fecha del evento o se duplica la hoja a otro evento: el cronograma muestra las fechas nuevas sin tocar la hoja y "Últimos cambios" no anota nada por eso.

---

## Archivos

- Create `public/hoja/comun.js`: lógica compartida sin DOM (servidor y celular).
- Create `src/rutas/hojas.js`: rutas de la hoja y de los catálogos.
- Modify `src/schema.sql`: tablas `hojas_ruta`, `hoja_cambios`, `tipos_luz`, `catalogo_equipos`, `vehiculos`.
- Modify `src/app.js`, `src/rutas/eventos.js`, `src/avisos.js`.
- Create `public/catalogos.js`: catálogos en Ajustes.
- Create `public/hoja/guardado.js`: guardado del borrador (espera, versión, pendiente en el celular, conflicto).
- Create `public/hoja/editor.js`: editor con pestañas.
- Create `public/hoja/dibujo.js`: SVG del plano y de la planta.
- Create `public/hoja/lectura.js`: vista de lectura del equipo, copia sin señal.
- Create `public/hoja/pdf.js`: PDF con jsPDF.
- Modify `public/app.js` (rutas, detalle del evento, marca en la agenda, Ajustes), `public/estilos.css`, `public/sw.js`.
- Tests: `test/hoja-comun.test.js`, `test/hojas.test.js`. Recorrida: `scripts/verificacion/hoja.py`.

---

### Task 1: Lógica compartida de la hoja

**Files:**
- Create: `public/hoja/comun.js`
- Test: `test/hoja-comun.test.js`

**Interfaces:**
- Produces (ESM, sin DOM, importable desde `src/` como `../../public/hoja/comun.js`):
  - `REGLAS_DEF: string[]`, `CHECK_DEF: string[]` (copiados de la app vieja), `CATEGORIAS: string[]` = `['Sonido','Microfonía','Soportes','Cableado y splitters','Pantalla','Estructuras','Control y energía','DJ','Varios']`, `TIPOS_PLANO` (el objeto `TIPOS` de la app vieja), `DIAS_CRONO = [{dia:-2,texto:'2 días antes'},{dia:-1,texto:'Día antes'},{dia:0,texto:'Día del evento'},{dia:1,texto:'Día después'}]`.
  - `hojaVacia() -> Hoja` con `{ direccion:'', contacto:'', reglas:[...REGLAS_DEF], cronograma:[{dia:-1,hora:'',texto:'Carga en depósito',conf:false},{dia:-1,hora:'',texto:'Armado',conf:false},{dia:0,hora:'',texto:'Inicio del evento',conf:false},{dia:0,hora:'',texto:'Fin del evento y desarme',conf:false}], responsable:'', armadoExtra:[], durante:[], vehiculos:[], plano:{ancho:15,largo:20,fondo:null,items:[]}, estructuras:[], equipos:[], checklist:[...CHECK_DEF] }`.
  - `normalizarHoja(x: any) -> Hoja`: deja solo las claves de `hojaVacia`, fuerza tipos (strings recortados a 500 caracteres, números finitos, `dia` fuera de {-2,-1,0,1} pasa a 0, listas que no son listas pasan a vacías), `plano.fondo` solo `null` o un `data:image/jpeg;base64,…`. Ids de elementos y luces se conservan si son string de hasta 20 caracteres, si no se generan.
  - `fechaDeDia(fechaEvento: 'yyyy-mm-dd', dia: number) -> 'yyyy-mm-dd'` (aritmética con `Date.UTC`, sin zona horaria).
  - `etiquetaCorta(fecha: 'yyyy-mm-dd') -> string` ("Jue 24/09").
  - `quienesArman(evento: {personal:{nombre}[]}, hoja: Hoja) -> string[]` (personal en vivo y después `armadoExtra`, sin repetir nombres).
  - `pendientes(hoja: Hoja, evento) -> string[]` (como en la app vieja sin lo de address superpuestos: dirección, contacto, responsable, cada horario `conf`, "N de M luces sin address").
  - `diffHojas(a: Hoja, b: Hoja, catalogos: {luces:{id,nombre}[], vehiculos:{id,nombre}[]}) -> string[]`: el `diffEv` de la app vieja sin los campos del evento (nombre, fecha, cliente, lugar, servicio); compara `direccion`, `contacto`, `responsable`, cronograma (por texto, con `dia` mostrado como su etiqueta de `DIAS_CRONO`), `armadoExtra`, durante, vehículos, lista, cantidades de luces por estructura, address, plano, reglas y checklist.

- [ ] **Step 1: Write the failing tests** (`test/hoja-comun.test.js`)

```js
test('hoja vacía trae reglas, checklist y cronograma por defecto', () => {
  const h = hojaVacia();
  assert.equal(h.reglas.length, 4); assert.equal(h.checklist.length, 7);
  assert.deepEqual(h.cronograma.map((c) => c.dia), [-1, -1, 0, 0]);
});
test('normalizar descarta claves de más y corrige tipos', () => {
  const h = normalizarHoja({ monto: 5, direccion: 7, cronograma: [{ dia: 9, texto: 'x' }], plano: { ancho: 'a', fondo: 'javascript:alert(1)' } });
  assert.equal('monto' in h, false); assert.equal(h.direccion, '7');
  assert.equal(h.cronograma[0].dia, 0); assert.equal(h.plano.fondo, null); assert.equal(h.plano.ancho, 15);
});
test('fechas del cronograma desde la del evento', () => {
  assert.equal(fechaDeDia('2027-03-01', -2), '2027-02-27');
  assert.equal(fechaDeDia('2026-12-31', 1), '2027-01-01');
  assert.equal(etiquetaCorta('2026-09-24'), 'Jue 24/09');
});
test('quiénes arman: personal en vivo más los de afuera, sin repetir', () => {
  const h = { ...hojaVacia(), armadoExtra: ['Javier', 'Nico'] };
  assert.deepEqual(quienesArman({ personal: [{ nombre: 'Nico' }, { nombre: 'Lean' }] }, h), ['Nico', 'Lean', 'Javier']);
});
test('diferencias: anota lo de la hoja y no lo del evento', () => {
  const a = hojaVacia();
  const b = { ...hojaVacia(), direccion: 'Ruta 9 km 80', armadoExtra: ['Javier'], cronograma: [{ dia: -2, hora: '09:00', texto: 'Carga en depósito', conf: false }] };
  const d = diffHojas(a, b, { luces: [], vehiculos: [] });
  assert.ok(d.includes('Dirección: sin definir → Ruta 9 km 80'));
  assert.ok(d.includes('Se suma al armado: Javier'));
  assert.ok(d.some((x) => x.startsWith('Carga en depósito: Día antes → 2 días antes 09:00')));
  assert.deepEqual(diffHojas(a, structuredClone(a), { luces: [], vehiculos: [] }), []);
});
test('pendientes cuenta luces sin address', () => {
  const h = { ...hojaVacia(), estructuras: [{ id: 'e1', nombre: 'Truss', tipo: 'truss', largo: 6, aparejos: 2, fx: [{ id: 'f1', lib: 'l1', u: 1, a: null }, { id: 'f2', lib: 'l1', u: 1, a: 17 }] }] };
  assert.ok(pendientes(h, {}).includes('1 de 2 luces sin address'));
});
```

- [ ] **Step 2: Run** `node --test test/hoja-comun.test.js`. Expected: FAIL (no existe el módulo).
- [ ] **Step 3: Implement** `public/hoja/comun.js` con las firmas de arriba, pasando `diffEv`, `pendientes`, `TIPOS`, `REGLAS_DEF`, `CHECK_DEF` de la app vieja (líneas 166-199, 341-352, 377-418).
- [ ] **Step 4: Run** `node --test test/hoja-comun.test.js` y `npm test`. Expected: PASS, suite verde.
- [ ] **Step 5: Commit** `git commit -m "hoja de ruta: lógica compartida"`

### Task 2: Servidor: hojas y catálogos

**Files:**
- Modify: `src/schema.sql`, `src/app.js`, `src/rutas/eventos.js`, `src/avisos.js`
- Create: `src/rutas/hojas.js`
- Test: `test/hojas.test.js`

**Interfaces:**
- Consumes: `hojaVacia`, `normalizarHoja`, `diffHojas` (Task 1).
- Tablas:
  - `hojas_ruta(evento_id PK REFERENCES eventos ON DELETE CASCADE, borrador TEXT, version INTEGER, publicada TEXT NULL, version_pub INTEGER default 0, publicada_en TEXT NULL, actualizado TEXT)`. `publicada` es el JSON `{ hoja, catalogos:{luces:[{id,nombre,sigla,color}], vehiculos:[{id,nombre,patente,notas}]} }` con solo los elementos de catálogo que la hoja usa.
  - `hoja_cambios(id PK, evento_id REFERENCES eventos ON DELETE CASCADE, fecha TEXT, texto TEXT)`.
  - `tipos_luz(id PK, nombre, sigla, color, activo INTEGER default 1)`, `catalogo_equipos(id PK, categoria, nombre, activo)`, `vehiculos(id PK, nombre, patente, notas, activo)`. Borrar es baja lógica (`activo = 0`): sigue sirviendo para dibujar las hojas que lo usan.
- Produces (todas bajo `/api`, cuerpo JSON hasta 3 MB en las rutas de hoja):
  - `POST /eventos/:id/hoja` (socio) → 201 `{version}`; 409 si ya tiene.
  - `GET /eventos/:id/hoja` → socio: `{ borrador, version, publicada: bool, versionPub, publicadaEn, hayCambios: bool, cambios, catalogos }` (catálogos activos más los inactivos que usa); equipo: `{ hoja, catalogos, versionPub, publicadaEn, cambios }` de la versión publicada, 404 `Este evento no tiene hoja de ruta` si no hay publicada. `cambios` = últimos 15 `{fecha, texto}`, más nuevos primero. En los dos casos se suma `evento` = `armarEvento(db, fila, admin)`.
  - `PUT /eventos/:id/hoja {contenido, version}` (socio) → 200 `{version: version+1}`; 409 `{error:'La hoja cambió mientras la editabas', version, contenido}` si `version` no coincide.
  - `POST /eventos/:id/hoja/publicar` (socio) → 200 `{versionPub, cambios: string[]}`; la primera vez anota `Hoja de ruta publicada`; si no hay diferencias con la publicada, 200 sin anotar.
  - `POST /eventos/:id/hoja/despublicar` (socio) → 204 (borra `publicada`, conserva el borrador y los cambios).
  - `DELETE /eventos/:id/hoja` (socio) → 204.
  - `POST /eventos/:id/hoja/duplicar {destino}` (socio) → 201; 409 si el destino ya tiene hoja; 404 si no existe.
  - `GET/POST /catalogos/:tipo` y `PUT/DELETE /catalogos/:tipo/:id` con `tipo` ∈ `luces|equipos|vehiculos` (socio). GET devuelve solo activos.
  - `armarEvento` suma `tieneHoja: bool` (publicada) para todos y `hoja: 'publicada'|'borrador'|null` para socios.
  - Resumen de WhatsApp: renglón `🗺️ Tiene hoja de ruta: mirala en la app` después del vehículo cuando el evento tiene hoja publicada.

- [ ] **Step 1: Write the failing tests** (`test/hojas.test.js`; usar `appDePrueba`, `tokenAdmin`, `tokenEquipo`):
  - `crear, editar con versión y conflicto`: POST 201; PUT con version 1 → 200 `{version:2}`; PUT con version 1 otra vez → 409 con `contenido.direccion` del guardado anterior.
  - `el equipo no ve el borrador`: con borrador sin publicar, GET con token de equipo → 404; publicar; editar el borrador (`direccion: 'nueva'`); GET equipo trae la dirección publicada, no `'nueva'`, y no trae la clave `borrador`.
  - `publicar anota cambios`: primera publicación → cambios `['Hoja de ruta publicada']`; cambiar dirección y publicar → `cambios` incluye `Dirección: …`; publicar sin cambios no agrega renglones.
  - `despublicar y borrar`: después de despublicar el equipo recibe 404; `DELETE` y el socio recibe 404.
  - `cambiar la fecha del evento no anota cambios`: PUT del evento con otra fecha; GET socio `hayCambios === false` y `evento.fecha` es la nueva.
  - `duplicar`: copia el borrador al destino sin publicar; 409 si el destino ya tiene.
  - `catálogo con baja lógica`: crear tipo de luz, usarlo en una estructura, publicar, borrar el tipo; GET equipo `catalogos.luces` lo trae con su nombre; GET `/catalogos/luces` ya no lo lista.
  - `normaliza lo que llega`: PUT con `monto: 9` y `plano.fondo: 'javascript:x'` guarda sin `monto` y con `fondo: null`.
  - `el equipo no puede escribir`: POST/PUT/publicar/catálogos con token de equipo → 403.
  - `borrar el evento borra la hoja`: DELETE evento → 204 y no quedan filas en `hojas_ruta` ni `hoja_cambios`.
  - `resumen de WhatsApp`: `construirResumenes` incluye el renglón solo para el evento con hoja publicada.
  - `flags del evento`: `GET /eventos/:id` con socio trae `hoja: 'borrador'`, luego `'publicada'`; con equipo trae `tieneHoja: true` y nunca `hoja`.
- [ ] **Step 2: Run** `node --test test/hojas.test.js`. Expected: FAIL (404 en las rutas).
- [ ] **Step 3: Implement** tablas, `rutasHojas()` en `src/rutas/hojas.js` (montada en `src/app.js` con `express.json({limit:'3mb'})` para sus rutas), flags en `armarEvento`, renglón en `armarMensaje`.
- [ ] **Step 4: Run** `npm test`. Expected: todo verde.
- [ ] **Step 5: Commit** `git commit -m "hoja de ruta: servidor y catálogos"`

### Task 3: Catálogos en Ajustes

**Files:**
- Create: `public/catalogos.js`
- Modify: `public/app.js` (ruta `#/ajustes/catalogos`, tarjeta en Ajustes), `public/estilos.css`, `public/sw.js`

**Interfaces:**
- Consumes: rutas `/catalogos/:tipo` (Task 2).
- Produces: `vistaCatalogos(): Promise<HTMLElement>` con tres secciones (Tipos de luces: color, nombre, sigla de 2 letras; Equipos: agrupados por `CATEGORIAS`, con nombre; Vehículos: nombre, patente, notas). Alta, edición en el lugar (se guarda al salir del campo) y baja con confirmación.

- [ ] **Step 1:** recorrida `scripts/verificacion/hoja.py`, parte catálogos: socio entra a Ajustes, "Catálogos de la hoja de ruta", agrega el tipo "Beam" sigla "B", un equipo "Pie de micrófono" en Soportes y el vehículo "Sprinter blanca" AB123CD; recarga y siguen; borra el equipo y desaparece.
- [ ] **Step 2: Run** `python3 scripts/verificacion/hoja.py` con la semilla. Expected: FALLA (no existe la pantalla).
- [ ] **Step 3: Implement** `vistaCatalogos` y la tarjeta en Ajustes.
- [ ] **Step 4: Run** la recorrida y `npm test`. Expected: OK.
- [ ] **Step 5: Commit** `git commit -m "hoja de ruta: catálogos en Ajustes"`

### Task 4: Editor: guardado, Datos, Horarios y Equipo

**Files:**
- Create: `public/hoja/guardado.js`, `public/hoja/editor.js`
- Modify: `public/app.js` (botón en el detalle del evento, rutas `#/evento/:id/hoja/editar`), `public/estilos.css`, `public/sw.js`

**Interfaces:**
- Consumes: Task 1, rutas de Task 2.
- Produces:
  - `crearGuardador({ eventoId, version, alGuardar(version), alConflicto({miaHoja, suya, version}) }) -> { cambio(hoja), ahora(): Promise, pendiente(): bool }`. Espera 800 ms sin cambios y manda `PUT`. Antes de mandar escribe `localStorage['hoja-pendiente-'+eventoId] = {version, hoja}`; la borra al recibir 200. Sin conexión reintenta cada 10 s y muestra "Sin señal: lo cargado queda en el celular". 409 llama a `alConflicto`.
  - Al abrir el editor, si hay pendiente en el celular: con la misma versión del servidor la manda sola; con otra versión pregunta "Quedarse con lo del celular" o "Quedarse con lo del servidor".
  - `beforeunload` y el cambio de ruta avisan si `pendiente()`.
  - `vistaEditorHoja(eventoId): Promise<HTMLElement>` con pestañas Datos, Horarios, Equipo, Plano, Luces, Lista (Plano, Luces y Lista se completan en Tasks 5 y 6) y barra de abajo con "Ver como el equipo", "Publicar" / "Publicar cambios" (deshabilitado si no `hayCambios` y ya está publicada), y en Datos: Duplicar en otro evento (elige entre eventos sin hoja), Despublicar y Borrar hoja.
  - Datos: muestra nombre (tipo), fecha, cliente, lugar y servicio del evento sin editar; edita dirección, contacto y reglas (una por renglón); arriba "Falta completar" con `pendientes`.
  - Horarios: renglones con selector de día (`DIAS_CRONO`, mostrando además la fecha calculada), hora, qué pasa, "a confirmar", subir, bajar, borrar, agregar (día 0).
  - Equipo: lista en vivo del personal del evento (solo lectura) más `armadoExtra` editable; responsable y nombre de cada "durante" con `<datalist>` de `quienesArman`; vehículos del catálogo con chofer.
  - Detalle del evento (socio): "Armar hoja de ruta" (POST y abre el editor) o "Hoja de ruta" según `ev.hoja`. El cartel de "Borrar evento" suma "También se borra su hoja de ruta." cuando `ev.hoja` no es null.

- [ ] **Step 1:** recorrida, parte editor: socio abre un evento, "Armar hoja de ruta", carga dirección `Ruta 9 km 80`, mueve "Carga en depósito" a "2 días antes" con hora 09:00 y ve la fecha calculada; agrega "Javier" al armado; elige responsable "Nico" de la lista; espera el guardado; recarga y siguen; publica y ve "Hoja de ruta publicada". Pendiente sin señal: con `context.set_offline(True)` cambia el contacto, cierra la página, vuelve con señal, abre el editor y el contacto está y se guardó. Conflicto: dos páginas de socio, la segunda guarda, la primera guarda y aparece la pregunta.
- [ ] **Step 2: Run** la recorrida. Expected: FALLA.
- [ ] **Step 3: Implement** `guardado.js`, `editor.js` (pestañas Datos, Horarios, Equipo) y el botón del detalle.
- [ ] **Step 4: Run** recorrida y `npm test`. Expected: OK.
- [ ] **Step 5: Commit** `git commit -m "hoja de ruta: editor (datos, horarios, equipo)"`

### Task 5: Plano y luces

**Files:**
- Create: `public/hoja/dibujo.js`
- Modify: `public/hoja/editor.js`, `public/estilos.css`
- Test: `test/hoja-dibujo.test.js`

**Interfaces:**
- Consumes: `TIPOS_PLANO` (Task 1), catálogos `{luces}`.
- Produces:
  - `svgPlano(hoja, {editor?, sel?, raster?}) -> string` y `svgPlantaTodo(hoja, catalogos, {raster?}) -> string`, pasados de `itemSvg`, `svgPlano`, `estructuraSvgBody`, `svgWrap`, `svgEstructura`, `svgPlantaTodo`, `txtOn` de la app vieja (líneas 420-552), sin las marcas de conflicto. Todo texto que viene de la hoja o del catálogo pasa por `esc()` (exportada), y los colores por `colorSeguro(c)` que solo acepta `#rrggbb` (si no, `#888780`).
  - Pestaña Plano: ancho y largo; foto o croquis de fondo (se achica en el celular a 1600 px de lado mayor, JPEG calidad 0.6, y se guarda como `data:` en `plano.fondo`, como en la app vieja. Desvío del spec, que decía subirla como archivo: así la foto viaja con cada versión publicada y no quedan archivos sueltos; la foto original puede pesar lo que sea porque se achica antes de guardar); paleta de `TIPOS_PLANO`; tocar para elegir y arrastrar con pointer events; panel con nombre, medidas, posición, fase (L1/L2/L3), girar 90°, duplicar y borrar.
  - Pestaña Luces: estructuras (truss con largo y aparejos, o grupo); agregar luces de un tipo del catálogo por cantidad; tocar una luz para cargar universo (1 a 8) y address (1 a 512) o dejarla sin address; subir, bajar, duplicar, borrar estructura; "Ver cómo sale la planta".

- [ ] **Step 1: Write the failing test** (`test/hoja-dibujo.test.js`):

```js
test('los textos se escapan en el plano y en la planta', () => {
  const h = { ...hojaVacia(), plano: { ancho: 10, largo: 10, fondo: null, items: [{ id: 'a', t: 'zona', x: 1, y: 1, w: 3, h: 1, label: '<script>x</script> & "y"', fase: '' }] },
    estructuras: [{ id: 'e', nombre: 'Truss <b>', tipo: 'grupo', largo: 0, aparejos: 0, fx: [{ id: 'f', lib: 'l', u: 1, a: 1 }] }] };
  const cat = { luces: [{ id: 'l', nombre: 'Beam', sigla: '<', color: 'red;" onload="x' }] };
  const s = svgPlano(h) + svgPlantaTodo(h, cat);
  assert.ok(!s.includes('<script>')); assert.ok(s.includes('&lt;script&gt;')); assert.ok(!s.includes('onload'));
});
```
- [ ] **Step 2: Run** `node --test test/hoja-dibujo.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `dibujo.js` y las pestañas Plano y Luces. Recorrida: agrega una tarima y una PA, arrastra la PA, carga un truss de 6 m con 4 luces "Beam" y address 1.017 en la primera; recarga y siguen; "Falta completar" dice `3 de 4 luces sin address`.
- [ ] **Step 4: Run** test, recorrida y `npm test`. Expected: OK.
- [ ] **Step 5: Commit** `git commit -m "hoja de ruta: plano y planta de luces"`

### Task 6: Lista, vista del equipo y sin señal

**Files:**
- Create: `public/hoja/lectura.js`
- Modify: `public/hoja/editor.js`, `public/app.js` (ruta `#/evento/:id/hoja`, botón en el detalle para todos si `tieneHoja`, marca en la lista de la agenda), `public/estilos.css`, `public/sw.js`

**Interfaces:**
- Consumes: Tasks 1, 2, 5.
- Produces:
  - Pestaña Lista: equipos agrupados por `CATEGORIAS` con cantidad (texto libre, como "14 m"); agregar desde el catálogo (hoja de abajo con buscador) o renglón libre; las luces de la planta sumadas por tipo y estructura (solo lectura); checklist del armado (uno por renglón).
  - `vistaHoja(eventoId): Promise<HTMLElement>`: últimos cambios, "Todavía a confirmar", dónde (dirección con enlace a `https://www.google.com/maps/search/?api=1&query=…`, contacto con `tel:` si tiene número), cronograma con fecha calculada, equipo (`quienesArman`, responsable, durante, vehículos con chofer), plano y planta con "Ampliar", qué llevar, reglas, checklist como texto y botón "Bajar PDF" (Task 7). La usan el equipo y el "Ver como el equipo" de los socios (que muestra la versión publicada).
  - Sin señal: cada respuesta 200 se guarda en `localStorage['hoja-lectura-'+eventoId]`; si falla la red se muestra la copia con el aviso "Sin señal: es la última versión que bajaste, puede no estar al día"; un 404 borra la copia.
  - En la agenda, los eventos con `tieneHoja` llevan el ícono `hoja` junto al tipo.

- [ ] **Step 1:** recorrida, parte equipo: Nico entra con el PIN, ve la marca en el evento, abre "Hoja de ruta" y ve dirección, "2 días antes" con su fecha, "Javier" en el armado, el plano y "Últimos cambios"; no aparece ningún `$`; sin señal (`set_offline`) recarga y la ve con el aviso; el socio despublica, Nico con señal recibe "Este evento no tiene hoja de ruta" y, ya sin señal, tampoco la ve.
- [ ] **Step 2: Run** la recorrida. Expected: FALLA.
- [ ] **Step 3: Implement** Lista, `lectura.js`, rutas, marca y botón.
- [ ] **Step 4: Run** recorrida, las recorridas anteriores (`equipo.py`, `socios.py`, `novedades.py`, `presupuestos.py`, `finanzas.py`) y `npm test`. Expected: OK.
- [ ] **Step 5: Commit** `git commit -m "hoja de ruta: lista y vista del equipo"`

### Task 7: PDF

**Files:**
- Create: `public/hoja/pdf.js`
- Modify: `public/hoja/lectura.js`, `public/hoja/editor.js` (botón PDF en el editor con la versión del borrador)

**Interfaces:**
- Consumes: Tasks 1, 5; `vendor/jspdf.umd.min.js` (cargado al tocar, como en presupuestos).
- Produces: `armarPdfHoja({ evento, hoja, catalogos }) -> Promise<File>` con nombre `Hoja-de-ruta-<tipo>-<dd-mm>.pdf` (solo letras, números y guiones), pasado de `buildPDF` de la app vieja (líneas 1295-1453): resumen, plano de ubicación, planta de luces, patch DMX y lista de equipos para marcar. Cambios: los datos del evento salen de `evento`; el cronograma usa `etiquetaCorta(fechaDeDia(...))`; el armado usa `quienesArman`; colores de cabecera azul #0F1A2E y lima #C3D118 con el logo `iconos/logo.png`; sin conflictos de address. Compartir o descargar con la misma lógica que el PDF del presupuesto (`compartirODescargar`, que se exporta desde `public/presupuestos.js`).

- [ ] **Step 1:** recorrida, parte PDF: desde la vista del equipo, "Bajar PDF" descarga `Hoja-de-ruta-…pdf`; `pdfinfo` da A4 y al menos 4 páginas; `pdftotext` contiene `Ruta 9 km 80`, `Javier`, `1.017` y ningún `$`.
- [ ] **Step 2: Run** la recorrida. Expected: FALLA.
- [ ] **Step 3: Implement** `pdf.js` y los botones.
- [ ] **Step 4: Run** recorrida y `npm test`. Expected: OK. Mirar las páginas con `pdftoppm` y mostrárselas a Matias.
- [ ] **Step 5: Commit** `git commit -m "hoja de ruta: PDF"`

### Task 8: Revisión final y publicación

- [ ] **Step 1:** `npm test` y todas las recorridas con la semilla. Expected: todo OK.
- [ ] **Step 2:** paquete de revisión y revisor nuevo (modelo opus) con el Review Focus de este plan.
- [ ] **Step 3:** arreglar lo Crítico e Importante con test que falle primero; lo menor queda anotado.
- [ ] **Step 4:** mandarle a Matias capturas del editor, la vista del equipo y el PDF, y preguntarle cómo publicar (la vez pasada: juntar con `etapa-1-agenda` y subir).
