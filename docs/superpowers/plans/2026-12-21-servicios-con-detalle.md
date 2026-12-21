# Servicios con detalle: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Que los renglones sin monto de un presupuesto sean el detalle del servicio de arriba, en el formulario y en el PDF.
**Architecture:** La columna `presupuesto_servicios.detalle` (JSON) va en el renglón del título. El formulario agrupa los renglones y el PDF los muestra debajo del título.
**Tech Stack:** Node 22, Express 5, better-sqlite3, node:test con supertest, PWA en JS sin framework, Playwright.
**Spec:** docs/superpowers/specs/2026-12-21-servicios-con-detalle-design.md

## Global Constraints
- Textos en castellano rioplatense. Migración 5 con `PRAGMA user_version`.
- Un cliente viejo que manda servicios sin `detalle` sigue funcionando.

## Review Focus
1. Editar un presupuesto con detalle y guardarlo sin tocar nada no pierde ni duplica el detalle.
2. Un renglón con descripción y sin monto como primer renglón da el error que pide el diseño, no "Revisá el monto".
3. Un detalle que dice "pantalla" no hace que la lámina se agregue sola.

---

### Task 1: Servidor
**Files:** `src/db.js`, `src/schema.sql`, `src/rutas/presupuestos.js`. Test: `test/servicios-detalle.test.js`
- [ ] Tests:
  - `'guarda y devuelve el detalle'`: un servicio `{ descripcion: 'Sonido e iluminación', monto: 3000000, detalle: ['Line Array 4 x lado + Subs', 'Par leds'] }` vuelve igual por GET y el total es 3000000.
  - `'sin detalle devuelve lista vacía'`.
  - `'detalle mal formado da 400'`: un `detalle` que no es lista de textos da el error `'El detalle de "Sonido" no es válido'`. Los renglones vacíos se descartan.
  - `'duplicar copia el detalle'`.
  - `'confirmar usa solo los títulos'`: el `servicio` del evento es `'Sonido e iluminación'`.
  - `'la lámina mira solo los títulos'`: un detalle que dice "Pantalla" no hace que `llevaLamina` sea true.
- [ ] Run, ver FAIL. Implementar: migración 5; `serviciosDe` devuelve `detalle: string[]`; `guardarServicios` guarda el JSON; `validar` normaliza el detalle. Run `npm test` y ver verde. Commit `presupuestos: detalle de cada servicio`.

### Task 2: Formulario y PDF
**Files:** `public/presupuestos.js`, `public/documento-presupuesto.js`, `public/estilos.css`, `public/sw.js` (`tesoro-v24`). Recorrida: `scripts/verificacion/servicios_detalle.py`
- [ ] Recorrida: cargar los renglones de la captura de Matias (título con 3.000.000 y 5 renglones sin monto) y guardar. En el documento hay 1 `.dp-servicio` con 5 `.dp-detalle` y el total es $ 3.000.000. Al editar, aparecen 6 renglones y 5 con la clase `detalle`. Un formulario cuyo primer renglón no tiene monto muestra el error del diseño. Sin errores de JavaScript.
- [ ] Ver FALLA. Implementar:
  - Agrupar los renglones al guardar.
  - Marcar la clase `detalle` en cada `actualizar()`.
  - Expandir el detalle al editar.
  - En el PDF, el detalle va debajo de cada servicio.
  - Actualizar las sugerencias.
- [ ] Run la recorrida nueva, `presupuestos.py` y `npm test`. Commit `presupuestos: pantallas del detalle`.

### Task 3: Revisión final y publicación
- [ ] Revisión de toda la rama con un revisor nuevo, y arreglos. Preguntar antes de juntar y subir.
