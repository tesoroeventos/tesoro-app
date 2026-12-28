# A devolver a socios (diseño corto)

## Para qué
Cuando un socio paga un gasto de Tesoro de su bolsillo, hoy la app le suma esa plata en "Le toca a" del mes del gasto. En un mes sin ganancia eso se lee mal (Lucas $31.200 y Mati $ -31.200), y si no hubo de dónde devolverle, la deuda no pasa al mes siguiente. Matias quiere que lo que alguien pone de su bolsillo quede registrado y que la app le recuerde devolverlo.

## Enfoques
- **A:** mostrar "Se le devuelve" en el mes y saldarlo por fuera. No recuerda nada.
- **B (elegido):** una lista "A devolver a socios" igual a "A pagar al personal", con todo lo que cada socio puso y todavía no se le devolvió, de cualquier mes, y el botón "Devuelto".

## Cómo funciona
- **Qué se devuelve:**
  - los gastos generales con `pagado_por` de un socio;
  - los gastos de evento aprobados a nombre de un socio, en eventos que están en finanzas.

  En los dos casos, solo lo que todavía no está devuelto.
- **Datos:**
  - `gastos_generales.devuelto_en` (fecha o NULL), en la migración 7.
  - Los gastos de evento usan su `pagado_en`, igual que los del personal.
- **Reparto:** "Le toca a" pasa a ser solo la parte de la ganancia: `round(ganancia / socios)`, en el mes y en cada evento. Ya no suma lo que pagó cada uno.
- **API:**
  - `GET /api/finanzas/devoluciones` devuelve `[{ personaId, nombre, total, items: [{ tipo: 'general'|'gasto', id, fecha, concepto, monto, evento? }] }]`.
  - `POST /api/finanzas/devoluciones/:personaId/devolver` marca todo lo pendiente de ese socio con la fecha de hoy y devuelve `{ total }`.
  - Solo socios.
- **Finanzas:**
  - acceso "A devolver a socios" debajo de "A pagar al personal", con el total o "No hay nada para devolver";
  - una vista con cada socio, sus renglones y el botón "Devuelto";
  - la insignia de la pestaña Finanzas suma esos pendientes.
- **Mes en pérdida:** si la ganancia del mes o del evento es cero o menos, en lugar de "Le toca a" dice "No hay ganancia para repartir". Un mes con ganancia negativa la muestra en rojo.
- **Carga de finanzas 2026:** los gastos generales de la planilla pagados por un socio entran como ya devueltos (se saldaron en la época de la planilla). Es decisión mía y la reviso con Matias en enero.
- **Editar un gasto general ya devuelto:** conserva la marca de devuelto, salvo que cambie quién lo pagó.
