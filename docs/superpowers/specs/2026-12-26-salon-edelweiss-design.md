# Eventos del salón Edelweiss (diseño corto)

## Para qué
Edelweiss es un salón de Matias y no pertenece a Tesoro. Sus fechas van en la agenda para saber que el día está ocupado y quién va (DJ e iluminador), pero no tienen que tocar nada de la plata de Tesoro. En la planilla vieja estaban pintadas de otro color.

## Enfoques
- **Casilla por evento, que se tilda sola cuando el Lugar dice Edelweiss** (elegido): explícito y se puede corregir.
- Solo por el texto del Lugar: es frágil, porque basta escribir "Salon Edelweis" para que no lo detecte, y no se puede desmarcar.

## Cómo funciona
- **Datos:** `eventos.edelweiss` (0 o 1), en la migración 6. La migración marca los eventos que ya existen y cuyo lugar contiene "edelweiss" (sin importar mayúsculas).
- **API:**
  - `edelweiss: boolean`. Si no viene, sale del lugar.
  - Con edelweiss el monto queda en null.
  - Marcar como Edelweiss un evento que tiene presupuesto da 409.
  - `armarEvento` devuelve `edelweiss` para todos los roles.
- **Finanzas:** los eventos Edelweiss no entran en ningún cálculo (`EN_FINANZAS` agrega `e.edelweiss = 0`). Quedan fuera de los totales del mes, de Falta cobrar, de Para cargar pagos y de A pagar al personal.
- **Gastos:** cargar un gasto en un evento Edelweiss da 409.
- **Presupuestos:** confirmar sobre un evento Edelweiss da 409, y la pantalla no lo ofrece.
- **Agenda:** franja de otro color y etiqueta "Edelweiss". Sin monto para los socios. El equipo lo ve y sale en el resumen de WhatsApp como cualquier evento.
- **Formulario:** casilla "Salón Edelweiss (no es de Tesoro)". Se tilda sola cuando el lugar dice Edelweiss y nadie tocó la casilla. Con la casilla tildada se oculta el monto.
- **Carga de la agenda desde la planilla:** los eventos con lugar Edelweiss entran marcados.
