# Presupuestos de varios días: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que un presupuesto lleve varias fechas y que, al confirmarlo, cree un evento por día en la agenda sin contar la plata dos veces.

**Architecture:** La columna nueva `presupuestos.fechas` guarda un JSON con las fechas ordenadas, y `fecha_evento` sigue siendo la primera. La columna nueva `eventos.parte_de` apunta del día N al evento principal (día 1), que es el que tiene el monto y el enganche al presupuesto. En Finanzas, cada día es un evento propio; los que son "parte de" no tienen monto y su ganancia es menos lo que cuestan.

**Tech Stack:** Node 22, Express 5, better-sqlite3, node:test con supertest, PWA en JS sin framework, Playwright (python) para las recorridas.

**Spec:** docs/superpowers/specs/2026-12-21-presupuesto-varios-dias-design.md

## Global Constraints

- Mensajes y textos de la interfaz en castellano rioplatense, como el resto de la app.
- El equipo nunca ve montos ni el número de presupuesto.
- Un presupuesto sin `fechas` (cliente viejo o caché del service worker) sigue funcionando con `fecha_evento`.
- Migraciones con `PRAGMA user_version` en `MIGRACIONES` de `src/db.js`. Esta es la 4.

## Review Focus

1. Volver a confirmar un presupuesto ya confirmado no duplica días que ya existen.
2. Confirmar enganchando a un evento existente cuya fecha no es la primera del presupuesto: ese evento es el principal y se crean los otros días, sin crear uno nuevo en la fecha del principal.
3. Un día "parte de" no aparece en Falta cobrar ni cuenta como evento sin monto.
4. Borrar el evento principal deja los otros días como eventos sueltos (`parte_de` en NULL), sin error.
5. Fechas repetidas o desordenadas en el formulario se guardan ordenadas y sin repetir.

---

### Task 1: Fechas del presupuesto, confirmar y cancelar en el servidor

**Files:**
- Modify: `src/db.js` (migración 4), `src/schema.sql`, `src/rutas/presupuestos.js`, `src/rutas/eventos.js`
- Test: `test/presupuesto-dias.test.js`

**Interfaces:**
- Produces:
  - `presupuestos.fechas TEXT` (JSON de `yyyy-mm-dd`, ordenadas y sin repetir, o NULL).
  - `eventos.parte_de INTEGER REFERENCES eventos(id) ON DELETE SET NULL`.
  - El body acepta `fechas: string[]`, y si no viene usa `[fecha_evento]`. La respuesta trae `fechas: string[]` (puede venir vacía).
  - `armarEvento` agrega `dias: { numero, total, principalId } | null` para todos los roles.

- [ ] **Step 1: Write the failing tests** in `test/presupuesto-dias.test.js`, usando el `preparar()` de `test/presupuestos.test.js`:
  - `'guarda las fechas ordenadas y sin repetir'`: crear con `fechas: ['2027-01-11', '2027-01-09', '2027-01-10', '2027-01-09']`. Resultado: `fechas` es `['2027-01-09','2027-01-10','2027-01-11']` y `fechaEvento` es `'2027-01-09'`. Una fecha inválida da 400 con el error `'Hay una fecha que no es válida'`.
  - `'sin fechas usa fecha_evento'`: crear solo con `fecha_evento: '2027-03-20'`. Resultado: `fechas` es `['2027-03-20']`.
  - `'confirmar crea un evento por día'`: tres fechas y confirmar.
    - Se crean 3 eventos Confirmado.
    - El del 09 tiene `monto` igual al total y está enganchado al presupuesto.
    - Los del 10 y 11 tienen `monto` NULL y `parte_de` igual al id del 09.
    - `GET /api/eventos/:id` del 10, como equipo, trae `dias` igual a `{ numero: 2, total: 3, principalId }` y no trae `monto`.
  - `'volver a confirmar agrega solo el día nuevo'`: confirmar, editar sumando `'2027-01-12'`, confirmar de nuevo. Quedan 4 eventos, sin repetir fecha.
  - `'enganchar a un evento existente'`: crear un evento el 10. Confirmar el presupuesto con `evento_id` de ese evento. El del 10 queda como principal con el monto, y se crean el 09 y el 11 con `parte_de` igual al 10. Su `dias.numero` sale de ordenar por fecha: el 09 es el día 1.
  - `'cancelar cancela todos los días'`: después de confirmar, cancelar. Los 3 eventos quedan Cancelado.
  - `'borrar el principal suelta los días'`: `DELETE /api/eventos/<principal>` da 204 (el evento no tiene cobros). Los otros quedan con `parte_de` NULL y `dias` null.
  - `'duplicar copia las fechas'`.
- [ ] **Step 2: Run** `node --test test/presupuesto-dias.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Migración 4: `ALTER TABLE` agrega las dos columnas si faltan, y el `schema.sql` también las lleva.
  - `validar` en presupuestos normaliza `fechas` y fija `fecha_evento` en la primera.
  - `confirmar` toma como principal el evento que corresponda según la regla de hoy. Después, por cada fecha del presupuesto distinta de la del principal que todavía no tenga un evento con `parte_de` igual al principal, inserta un evento con `fecha`, `tipo`, `cliente`, `lugar`, `servicio`, estado Confirmado, sin monto y con `parte_de`. Todo dentro de la transacción que ya existe.
  - `cancelar` también cancela `WHERE parte_de = principal`.
  - `armarEvento` calcula `dias`: el grupo es el principal más sus días, ordenado por fecha. Si hay un solo evento, `dias` queda en null.
- [ ] **Step 4: Run** `npm test`. Expected: todo en verde.
- [ ] **Step 5: Commit** `presupuestos: varias fechas y un evento por día`.

### Task 2: Finanzas con días que son parte de otro evento

**Files:**
- Modify: `src/finanzas.js`
- Test: `test/finanzas-dias.test.js`

**Interfaces:**
- Consumes: `eventos.parte_de` (Task 1).
- Produces: `cuentaEvento` agrega `parteDe: { eventoId, tipo, fecha } | null`. Cuando hay `parteDe`, `ganancia` es `-(totalPersonal + totalGastos)` y `estadoCobro` es `'Parte de otro'`.

- [ ] **Step 1: Write the failing tests.** Confirmar un presupuesto de $900.000 (fechas el 01 y el 02 de un mes que ya pasó). Asignar a Nico $100.000 el día 1 y $80.000 el día 2.
  - `resumenMes` de ese mes da `facturado` 900000, `ganancia` 720000 y `eventosSinMonto` 0.
  - `GET /api/finanzas/falta-cobrar` lista solo el día 1.
  - La cuenta del día 2 trae `parteDe.eventoId` igual al id del día 1 y `ganancia` -80000.
  - `deudas` de Nico suma 180000.
- [ ] **Step 2: Run** `node --test test/finanzas-dias.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `cuentaEvento` lee `parte_de`.
  - `resumenMes`: `conMonto` incluye los eventos con `parteDe`, y `eventosSinMonto` no los cuenta.
- [ ] **Step 4: Run** `npm test`. Expected: verde.
- [ ] **Step 5: Commit** `finanzas: días de un evento largo`.

### Task 3: Pantallas

**Files:**
- Modify: `public/presupuestos.js`, `public/documento-presupuesto.js`, `public/app.js` (tarjeta y detalle del evento), `public/finanzas.js`, `public/estilos.css`, `public/sw.js` (caché `tesoro-v21`)
- Create: `scripts/verificacion/presupuesto_dias.py`

**Interfaces:**
- Consumes: `fechas` del presupuesto, `dias` del evento y `parteDe` de la cuenta.

- [ ] **Step 1: Write the walkthrough** `scripts/verificacion/presupuesto_dias.py` contra `semilla.sh`. El socio:
  - crea un presupuesto, carga la fecha 2027-01-09 y con "Agregar día" suma el 10 y el 11;
  - guarda: la lista muestra "+2" y la cinta del documento tiene los tres días;
  - confirma creando un evento nuevo: la agenda muestra "Día 2 de 3" en el del 10;
  - en el equipo, el evento del 10 muestra "Día 2 de 3" y en la página no aparece ningún "$".

  Sin errores de JavaScript.
- [ ] **Step 2: Run it.** Expected: FALLA.
- [ ] **Step 3: Implement.**
  - **Formulario:** el campo "Fechas" tiene una fila por día, con un input date y un botón quitar de 44px, más el botón "Agregar día". Manda `fechas`.
  - **Cinta:** días unidos con `', '` y `' y '` antes del último, cada uno con `fechaConDia`.
  - **Lista:** `etiquetaDia(primer día)` más `' +N'`.
  - **Tarjeta y detalle de la agenda:** "Día N de M".
  - **Finanzas:** en la cuenta de un día que es parte de otro, en lugar del monto va "El monto está en el día 1", con un enlace a la cuenta del principal. En la lista del mes, "Parte de <tipo>" en vez de "Falta monto".
- [ ] **Step 4: Run** el walkthrough nuevo, `finanzas.py`, `presupuestos.py` y `npm test`. Expected: todo OK.
- [ ] **Step 5: Commit** `presupuestos: pantallas para varios días`.

### Task 4: Condiciones para la municipalidad

**Files:**
- Modify: `src/db.js` (migración 4 suma `presupuestos.condiciones TEXT NOT NULL DEFAULT 'generales'`), `src/schema.sql`, `src/rutas/presupuestos.js`, `public/presupuestos.js`, `public/documento-presupuesto.js`
- Test: `test/presupuesto-condiciones.test.js`, más un paso en `scripts/verificacion/presupuesto_dias.py`

**Interfaces:**
- Produces:
  - Los ajustes traen `condicionesMuni: { vigencia, reserva, cancelacion, formasPago }` (strings, vacíos por defecto).
  - El presupuesto trae `condiciones: 'generales' | 'municipalidad'`.
  - Body: `condiciones` opcional. Cualquier otro valor da 400 con el error `'Las condiciones no son válidas'`.

- [ ] **Step 1: Tests.**
  - `'cliente municipalidad elige las de la muni'`: crear con cliente `'Municipalidad de Zárate'`. Resultado: `condiciones` es `'municipalidad'`.
  - `'se puede elegir a mano'`: crear con cliente `'Municipalidad'` y `condiciones: 'generales'`. Resultado: `'generales'`.
  - `'ajustes guardan las de la muni sin tocar las generales'`: `PUT /ajustes/presupuestos` con `condicionesMuni.formasPago` igual a `'Pago a 30 días'`. Las generales quedan iguales y el GET devuelve las dos.
  - `'duplicar copia la elección'`.
  - `'valor raro da 400'`.
- [ ] **Step 2: Run** `node --test test/presupuesto-condiciones.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **Ajustes:** `condicionesMuni` se guarda en los ajustes, con el mismo `limpio`.
  - **Formulario del presupuesto:** un select "Condiciones" (Generales / Municipalidad). Al escribir el cliente, si contiene "municipalidad" y el usuario no tocó el select, se pasa a Municipalidad.
  - **Ajustes en pantalla:** subtítulo "Condiciones para la municipalidad", con los cuatro campos.
  - **PDF:** usa `ajustes.condicionesMuni` cuando `p.condiciones === 'municipalidad'`.
- [ ] **Step 4: Run** `npm test` y la recorrida. Expected: verde.
- [ ] **Step 5: Commit** `presupuestos: condiciones para la municipalidad`.

### Task 5: Revisión final y publicación

- [ ] Revisión de toda la rama con un revisor nuevo, y arreglos según el skill.
- [ ] Preguntar a Matias antes de juntar con `etapa-1-agenda` y subir.
