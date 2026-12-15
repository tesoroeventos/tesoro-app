# Etapa 5: pase de las planillas. Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Interruptor del resumen de WhatsApp, carga de datos preparados (agenda del 19 al 31/12/2026 ahora, finanzas 2026 en enero), gastos generales del mes, "Falta cobrar" y la historia 2026 de solo lectura.

**Architecture:** Dos scripts de Python (`scripts/importar/`) leen los Excel y escriben un "paquete" JSON. La app lo recibe en Ajustes: `POST /api/importar/previa` devuelve el resumen sin escribir y `POST /api/importar` lo carga en una sola transacción, reemplazando lo cargado antes con el mismo origen. Los eventos llevan una columna `origen`, y los gastos generales tienen su propia tabla.

**Tech Stack:** Node 22, Express 5, better-sqlite3, node:test + supertest, PWA vanilla JS, Python 3 + openpyxl para los scripts, Playwright (python) para las recorridas.

**Spec:** `docs/superpowers/specs/2026-12-14-etapa-5-pase-de-planillas-design.md`

## Global Constraints

- Solo socios: interruptor, carga, gastos generales y "Falta cobrar". El equipo nunca ve plata.
- Orígenes: `agenda-2026` y `finanzas-2026`. Volver a cargar un origen reemplaza lo de ese origen, sin duplicar. Si algo falla, no se carga nada.
- La carga de `finanzas-2026` reemplaza también los eventos de `agenda-2026`. Además, pone `finanzas_desde = '2026-01-01'`.
- Personas: se buscan por nombre sin mayúsculas ni tildes. En la agenda, un nombre que falta no se crea y queda en observaciones con el texto `Personal sin cargar en la app: …`. En finanzas se crea con `activo = 0`.
- Cobrado: "Sí" es el presupuesto completo, "Parcial" es lo de Cobrado $ y "No" es sin cobro. En los pagos al personal, "Sí" y "Si" quieren decir pagado. Las notas de los cobros cargados dicen `De la planilla`.
- Categorías de gasto general: `Impuestos, Seguros, Cochera, Equipamiento, Mantenimiento, Vehículos, Otros`. Quién pagó: `null` (caja), `Matias` o `Lucas`.
- Los eventos `finanzas-2026` no aparecen en la agenda, en "ver pasados" ni en el WhatsApp. Su edición da 409 `Es historia de 2026: no se puede cambiar`. Lo que sí se puede es cobrar y pagar lo que se debe.
- Fechas en texto `yyyy-mm-dd`. Textos en castellano rioplatense, sin rayas largas.

## Review Focus

1. Subir dos veces el mismo archivo deja una sola copia de cada evento, gasto general y persona creada.
2. Un paquete con un evento roto en el medio (fecha inválida) no carga nada, y la base queda como estaba.
3. El equipo no recibe ningún evento `finanzas-2026`, ni en la lista ni por id. Los eventos `agenda-2026` le llegan sin montos.
4. Un pago pendiente de 2026 aparece en "A pagar al personal" y se puede pagar, aunque el evento sea historia.
5. Un gasto general con fecha anterior a "Finanzas desde" no cuenta en el mes ni en el reparto.

---

### Task 1: Interruptor del resumen de WhatsApp

**Files:** Modify `src/avisos.js`, `src/rutas/ajustes.js`, `public/app.js`. Test `test/interruptor.test.js`.

**Interfaces:**
- Produces:
  - `GET /api/ajustes/resumen` responde `{ encendido: bool }`. Por defecto es `true`. Ajuste `resumen_whatsapp` = `'si'|'no'`.
  - `PUT /api/ajustes/resumen {encendido}` responde 204.
  - `enviarResumenes(db, whatsapp, hoy, {log})` no manda nada si está apagado: escribe en el log `Resumen de WhatsApp apagado desde Ajustes: no se mandó nada` y devuelve `{ enviados: 0, errores: 0, apagado: true }`.
- UI: en Ajustes, tarjeta "Resumen de WhatsApp (lunes y miércoles)" con un botón que dice "Encendido" o "Apagado" y lo cambia.

- [ ] **Step 1:** tests `apagado no manda nada` (con `whatsappFalso`, el resumen apagado devuelve `apagado: true` y no hay mensajes enviados) y `el equipo no lo puede cambiar` (PUT con token de equipo da 403).
- [ ] **Step 2:** `node --test test/interruptor.test.js`. Expected: FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** `npm test`. Expected: verde.
- [ ] **Step 5:** commit `"ajustes: interruptor del resumen de WhatsApp"`.

### Task 2: Carga de paquetes en el servidor

**Files:**
- Modify `src/schema.sql` (tabla `gastos_generales`) y `src/db.js` (migración 3: `ALTER TABLE eventos ADD COLUMN origen TEXT`).
- Create `src/importar.js` y `src/rutas/importar.js`.
- Modify `src/app.js`.
- Test `test/importar.test.js`.

**Interfaces:**
- Tabla `gastos_generales(id, fecha, concepto, categoria, monto INTEGER, pagado_por INTEGER NULL REFERENCES personas, nota, origen TEXT NULL, creado)`.
- Paquete:

```
{ version: 1, origen: 'agenda-2026'|'finanzas-2026', finanzasDesde?: 'yyyy-mm-dd',
  eventos: [{ fecha, estado, tipo, cliente?, lugar?, servicio?, vehiculo?, observaciones?, monto?,
    personal: [{ nombre, monto?, pagadoEn? }], cobros: [{ fecha, monto, nota }], gastos: [{ concepto, monto }] }],
  gastosGenerales: [{ fecha, concepto, categoria, monto, pagadoPor: null|'Matias'|'Lucas', nota? }] }
```

- `validarPaquete(p) -> { ok: true } | { error: string }`. Revisa fechas, estados, montos enteros mayores o iguales a 0 y categorías. El error nombra el renglón: `Evento 3 (Peña Tabulera): la fecha no es válida`.
- `previa(db, paquete, { borrarSueltos }) -> Previa`. No escribe nada:

```
{ origen, eventos, personal, cobros, gastos, gastosGenerales,
  porMes: [{ mes, facturado, cobrado, personal, gastos, gastosGenerales, ganancia }],
  nombresFaltantes: string[], duplicados: [{ fecha, tipo }],
  reemplaza: { eventos: number, conCosasDeLaApp: [{ id, fecha, tipo, que: string[] }] },
  sueltos2026: [{ id, fecha, tipo }] }
```

  - `que` puede tener `'hoja de ruta' | 'gastos' | 'cobros' | 'rider' | 'pagos al personal'`.
  - `duplicados` solo para agenda: evento de la app sin origen con la misma fecha y el mismo tipo, sin importar mayúsculas ni tildes.
  - `sueltos2026` solo para finanzas: eventos de 2026 sin origen.
- `cargar(db, paquete, { borrarSueltos, archivosDir }) -> { eventos, personasCreadas }`, todo en una transacción:
  1. Borra los eventos del mismo origen (en finanzas, también los de `agenda-2026`; si `borrarSueltos`, también los `sueltos2026`), y con ellos sus archivos de rider.
  2. Borra los gastos generales del mismo origen.
  3. Inserta. En la agenda saltea los duplicados.
  4. Si viene `finanzasDesde`, la guarda.
- Rutas (socio): `POST /api/importar/previa` y `POST /api/importar {paquete, borrarSueltos}`. Las dos con body de hasta 3 MB y 400 con el error de `validarPaquete`.

- [ ] **Step 1:** tests en `test/importar.test.js`:
  - `agenda: carga eventos con personal y anota los que faltan`. "Nico" existe y "Kevin" no. El evento queda con Nico asignado y la observación termina en `Personal sin cargar en la app: Kevin`. `previa.nombresFaltantes` es `['Kevin']`.
  - `volver a cargar no duplica`. Cargar dos veces el mismo paquete deja la misma cantidad de eventos. `previa.reemplaza.eventos` es igual a la cantidad de eventos de la primera carga.
  - `avisa lo que se pierde`. Se arma una hoja de ruta en un evento cargado y `previa.reemplaza.conCosasDeLaApp[0].que` incluye `'hoja de ruta'`.
  - `duplicado de agenda`. Un evento de la app del 26/12 "Los Garfios" (sin origen) aparece en `duplicados` y no se carga otra vez.
  - `finanzas: cobros, pagos y personas`:
    - Un "Nicolas Viejo" que no existe se crea con `activo = 0`.
    - Un pago con `pagadoEn` queda pagado y uno sin `pagadoEn` aparece en `/finanzas/deudas`.
    - Los cobros suman lo del paquete.
    - `finanzas_desde` queda en `2026-01-01`.
    - Los eventos de `agenda-2026` desaparecen.
  - `sueltos`. Con `borrarSueltos: true` se borran los eventos 2026 sin origen; con `false` quedan.
  - `un renglón roto no carga nada`. Con el evento 2 con fecha `2026-13-01`: 400 con el texto `Evento 2`, y el conteo de eventos no cambia.
  - `porMes coincide`. Ganancia del mes es facturado menos personal, menos gastos, menos gastos generales.
  - `solo socios`. Con token de equipo: 403.
- [ ] **Step 2:** `node --test test/importar.test.js`. Expected: FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** `npm test`. Expected: verde.
- [ ] **Step 5:** commit `"importar: carga de paquetes de las planillas"`.

### Task 3: Pantalla de carga y agenda de diciembre

**Files:**
- Create `public/importar.js`, `scripts/importar/agenda.py`, `scripts/importar/comun.py` y `scripts/verificacion/importar.py`.
- Modify `public/app.js` (ruta `#/ajustes/cargar` y su tarjeta en Ajustes), `public/sw.js` y `public/estilos.css`.

**Interfaces:**
- `comun.py`:
  - `normalizar(nombre) -> str`.
  - `ALIAS = {'teso': 'Matias', 'mati': 'Matias', 'nicolas': 'Nico', 'facundo': 'Facu', 'leandro': 'Lean', 'guile': 'Guille', 'guiile': 'Guille'}`.
  - `nombre_app(n) -> str`.
- `agenda.py <xlsx> <salida.json> --desde 2026-12-19 --hasta 2026-12-31` toma la hoja `📅 Agenda 2026`.
  - Estado: `✓ Confirmado` → `Confirmado`, `✕ Cancelado` → `Cancelado`, `⟳ Pendiente` → `Pendiente`, vacío → `Tentativo`.
  - Saltea los tipos que empiezan con `TESO NO ESTA`.
  - El personal se separa por coma y por " y ".
- `vistaCargar(): Promise<HTMLElement>`:
  1. Se elige el archivo JSON y se llama a `previa`.
  2. Se muestran:
     - los conteos y la tabla por mes;
     - las advertencias: nombres faltantes, duplicados y "Se reemplazan N eventos cargados antes", con la lista de lo que se pierde;
     - un tilde "Borrar también estos eventos de 2026 que no vinieron de una carga" si hay `sueltos2026`.
  3. "Cargar" pide confirmación y llama a `cargar`.
  4. Al terminar avisa `Listo: N eventos cargados`.

- [ ] **Step 1:** generar `datos/agenda-2026.json` con `python3 scripts/importar/agenda.py`. Expected: 11 eventos, uno Cancelado, sin "TESO NO ESTA".
- [ ] **Step 2:** recorrida `scripts/verificacion/importar.py`:
  - El socio entra a Ajustes → "Cargar datos de las planillas", sube el JSON y ve "11 eventos".
  - Confirma y la agenda muestra "Los Garfios" el sáb 26/12 con Lucas y Nico.
  - Subirlo de nuevo dice "Se reemplazan 11 eventos".
  - El equipo ve los eventos sin ningún `$`.

  Expected: FALLA antes de la pantalla.
- [ ] **Step 3:** implementar la pantalla.
- [ ] **Step 4:** recorrida y `npm test`. Expected: OK.
- [ ] **Step 5:** commit `"importar: pantalla de carga y agenda de diciembre"`.

### Task 4: Gastos generales del mes

**Files:**
- Modify `src/finanzas.js`, `src/rutas/finanzas.js`, `public/finanzas.js` y `public/estilos.css`.
- Test `test/gastos-generales.test.js`.

**Interfaces:**
- `CATEGORIAS_GENERALES` en `src/finanzas.js`.
- Rutas (socio):
  - `GET /api/finanzas/gastos-generales?mes=yyyy-mm` responde `[{id, fecha, concepto, categoria, monto, pagadoPor: {personaId, nombre}|null, nota, deLaPlanilla: bool}]`.
  - `POST` con `{fecha, concepto, categoria, monto, pagado_por: personaId|null, nota}` responde 201 `{id}`.
  - `PUT /:id` responde 204.
  - `DELETE /:id` responde 204.
  - 400 con categoría, monto o socio inválidos.
- `resumenMes` suma `gastosGenerales` (total del mes, con fecha mayor o igual a `finanzas_desde`). Cambia `ganancia` = ganancia de eventos menos gastos generales.
- `porSocio[s]` = round((ganancia de eventos menos gastos generales) / socios), más sus gastos de evento aprobados, más los gastos generales que pagó.
- UI: en el resumen del mes:
  - la línea "Gastos generales" con el total;
  - debajo de los eventos, la sección "Gastos generales" con la lista y "Cargar gasto general" (diálogo con fecha, concepto, categoría, monto, "Lo pagó" y nota);
  - en cada renglón, editar y borrar.

- [ ] **Step 1:** tests:
  - `resta de la ganancia y del reparto`. Un evento de $1.000.000 sin gastos y un gasto general de $100.000 que pagó Lucas: ganancia 900.000, Matias 450.000, Lucas 550.000.
  - `fuera de finanzas desde no cuenta`.
  - `valida`: categoría `Viajes` da 400; pagado_por de alguien que no es socio da 400.
  - `solo socios`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** `npm test` verde. Recorrida corta en `finanzas.py`: cargar un gasto general y ver la ganancia del mes bajar.
- [ ] **Step 5:** commit `"finanzas: gastos generales del mes"`.

### Task 5: Falta cobrar e historia 2026

**Files:**
- Modify `src/finanzas.js`, `src/rutas/finanzas.js`, `src/rutas/eventos.js`, `src/rutas/gastos.js`, `src/avisos.js` y `public/finanzas.js`.
- Test `test/historia.test.js`.

**Interfaces:**
- `faltaCobrar(db, hoy) -> [{eventoId, fecha, tipo, monto, cobrado, falta}]` toma los eventos en finanzas con monto y cobrado menor al monto. `GET /api/finanzas/falta-cobrar`.
- `esHistoria(fila)`: es `fila.origen === 'finanzas-2026'`.
  - `GET /eventos` y el resumen de WhatsApp los excluyen.
  - `GET /eventos/:id` da 404 para el equipo y les responde a los socios.
  - `PUT /eventos/:id`, `DELETE /eventos/:id`, `PUT /finanzas/eventos/:id/monto`, `PUT /finanzas/eventos/:id/montos`, `POST /eventos/:id/gastos`, aprobar, rechazar y borrar gastos, y `POST /eventos/:id/hoja` dan 409 `Es historia de 2026: no se puede cambiar`.
  - Cobros y `pagarDeuda` siguen andando.
- UI:
  - acceso "Falta cobrar" en Finanzas con número y lista;
  - en la cuenta de un evento de la historia, un cartel "Historia de 2026 (de la planilla)" y sin botones de edición, salvo cobros.

- [ ] **Step 1:** tests:
  - `falta cobrar lista de todos los meses`.
  - `historia: el equipo no la ve` (lista y por id).
  - `historia: no se edita pero se cobra y se paga`.
  - `historia: fuera del WhatsApp`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** implementar.
- [ ] **Step 4:** `npm test` verde.
- [ ] **Step 5:** commit `"finanzas: falta cobrar e historia 2026"`.

### Task 6: Script de finanzas 2026 y prueba en una copia

**Files:**
- Create `scripts/importar/finanzas.py` y `scripts/importar/probar_finanzas.mjs`.

**Interfaces:**
- `finanzas.py <xlsx> <salida.json> [--comparacion comparacion.md]`.
- Eventos de la hoja `Eventos`:
  - Cobro según "Cobrado": "Sí" = Presupuesto, "Parcial" = Cobrado $, "No" = sin cobro. Fecha del evento.
  - Gastos Extras: si la descripción menciona monotributo, seguro, cuota, cochera o insumo, pasan a gasto general del mes con la categoría correspondiente (Impuestos, Seguros, Otros, Cochera, Equipamiento). Si no, quedan como gasto del evento.
- `Empleados_por_evento`:
  - Se une por nombre de evento normalizado.
  - Pagado `Sí|Si` → `pagadoEn` = Fecha de pago, o la del evento si falta o es anterior.
  - Los que no se unen salen listados como advertencia y no se cargan hasta resolverlos con Matias.
- `Movimientos_extras` → gastos generales. `pagadoPor` sale de la nota: Lucas o Mati.
- `--comparacion` escribe una tabla por mes con lo del archivo al lado de la tabla RESUMEN MENSUAL del Dashboard.
- `probar_finanzas.mjs <paquete.json>` carga el paquete con `cargar()` en una base en memoria y compara `resumenMes` de cada mes con el `porMes` de la previa. Imprime OK o las diferencias.

- [ ] **Step 1:** correr con la planilla actual y revisar las advertencias. Expected: 168 eventos; aparece "Fiesta Cumbia Porteñito" como no unido.
- [ ] **Step 2:** `node scripts/importar/probar_finanzas.mjs datos/finanzas-2026.json`. Expected: OK en los 12 meses.
- [ ] **Step 3:** comparar con el Dashboard. Las diferencias tienen que poder explicarse: cobros mal cargados que se corrigen con la regla del "Sí", gastos que se mueven entre evento y general. Mostrarle la tabla a Matias.
- [ ] **Step 4:** commit `"importar: script de finanzas 2026"`. Los JSON con datos reales no se suben al repo: `datos/` va en `.gitignore`.

### Task 7: Revisión final y publicación

- [ ] `npm test` y todas las recorridas.
- [ ] Revisor nuevo (opus) con el Review Focus de este plan.
- [ ] Arreglos con test que falle primero.
- [ ] Preguntarle a Matias cómo publicar. Después, mandarle `agenda-2026.json` para que lo cargue desde Ajustes y avisarle que apague el resumen de WhatsApp.
