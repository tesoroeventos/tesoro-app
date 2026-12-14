# Etapa 3: Presupuestos y Finanzas (diseño)

Fecha: 14/12/2026. Parte de la app Tesoro Eventos (diseño general: `2026-12-13-app-tesoro-design.md`). Las etapas 1 (agenda) y 2 (novedades) ya están en producción en Railway.

## Para qué es

Reemplazar la PWA de presupuestos (tesoroeventos.github.io/presupuestos) y la planilla de finanzas Control Pagos dentro de la misma app, para que Matias y Lucas manejen la plata de cada evento sin Sheets: lo que se presupuestó, lo que se cobró, lo que se le paga a cada uno del equipo, los gastos y lo que le toca a cada socio.

## Usuarios

- Socios (Matias y Lucas): todo lo de esta etapa.
- Equipo: solo carga sus propios gastos de un evento (comida, combustible) y ve el estado de esos gastos. Nunca ve montos del evento, del presupuesto ni de otras personas.

## Lo que haría que fracase aunque funcione

- Que alguien del equipo vea plata que no es suya.
- Que haya que cargar lo mismo dos veces (en el presupuesto y en la agenda, o en la agenda y en finanzas).
- Que los números del resumen no cierren con lo cargado.
- Que el lunes, a la hora de pagar, falte alguien que fue al evento.

## Decidido con Matias

### Presupuestos
- Datos como la PWA actual: evento (tipo), cliente, lugar, fecha del evento, fecha de emisión, servicios (cada uno con descripción y total), descuento opcional y total.
- Numeración correlativa de cinco cifras que sigue la de la PWA actual (último conocido: 00159).
- Ajustes de presupuestos: teléfonos de Matias y Lucas (salen en todos los presupuestos, porque el cliente siempre tiene que tener con quién hablar), Instagram, condiciones (vigencia, reserva, cancelación, formas de pago) y la lámina de formatos para pantalla LED (contenido editable desde la app).
- La lámina se agrega al presupuesto cuando algún servicio menciona "pantalla". Tiene que verse bien: es lo que mira el cliente para entregar el material.
- Estados: Presupuestado, Confirmado, Señado, Cobrado, Cancelado. Al confirmarlo se engancha a un evento de la agenda o crea uno nuevo.
- El PDF se arma en el celular (enfoque A, abajo) y se comparte por WhatsApp.

### Finanzas
- Pase automático: desde el día del evento, un evento Confirmado aparece en finanzas con sus datos y las personas que fueron (las asignadas en la agenda). No se copia nada: evento y finanzas son el mismo registro.
- La mayoría de los eventos no tiene presupuesto: el monto del evento se carga a mano (en la agenda o en finanzas). Si tiene presupuesto, el monto es el total del presupuesto.
- Pago del personal: no hay tarifa ni fórmula. Los socios deciden cuánto cobra cada uno después del evento, casi siempre los lunes. Pantalla "Para cargar pagos": los eventos ya pasados con personas sin monto, con un campo por persona. Los socios no llevan monto (van por el 50/50).
- Se saca la tarifa de Ajustes.
- Lo que se le debe a cada persona = sus montos de eventos sin pagar + sus gastos aprobados sin pagar. Como hoy, se elige una persona, se ve el detalle y se marca todo pagado de una vez.
- Gastos del personal: cada persona asignada a un evento puede cargar un gasto suyo (concepto, monto, foto del ticket opcional). Los socios lo aprueban o rechazan. Aprobado, suma a lo que se le paga a esa persona y cuenta como gasto del evento. Queda a nombre de la persona elegida en el celular (PIN único, aceptado porque los socios aprueban).
- Gastos extras del evento: los cargan los socios (flete, algo comprado para ese evento). Cuentan como gasto del evento; no se le deben a nadie.
- Cobros del cliente: una lista por evento (seña, saldo, lo que sea, con fecha y monto). De ahí sale el estado de cobro (no cobrado, parcial, cobrado) y el estado Señado o Cobrado del presupuesto.
- Ganancia del evento = monto del evento − pagos al personal − gastos (aprobados y extras). A cada socio le corresponde la mitad. No se registra lo que retira cada socio: la app solo muestra lo que le corresponde a cada uno, por evento y en total del mes.
- Resumen del mes: facturado, cobrado, pendiente de cobro, pendiente de pagar al personal, ganancia y lo que le corresponde a cada socio.
- Evento cancelado (14/12): no cuenta en finanzas para nada, aunque se haya quedado una seña. Los cobros que tenga quedan registrados en el evento y en su presupuesto, pero fuera de todos los totales.
- Plata de un socio (14/12): si un socio pone plata de su bolsillo en un evento (nafta, comida), se le devuelve. Lo carga como gasto de ese evento, igual que el equipo, y cuenta como gasto del evento. En ese evento le corresponde su mitad de la ganancia más lo que adelantó.

## Enfoques del PDF del presupuesto

- A, elegido: el celular arma el presupuesto en HTML con la marca y lo convierte a PDF ahí mismo (como la PWA actual), y se comparte con el menú de compartir del celular. Sale igual a lo que se ve y la lámina puede ser vistosa. El PDF es una imagen (texto no seleccionable) y en celulares viejos tarda un par de segundos.
- B: el servidor dibuja el PDF en código. Nítido y liviano, pero cada cambio de diseño cuesta más y la lámina vistosa es lo más difícil.
- C: el servidor imprime la página con un navegador propio. Lo mejor de los dos, pero suma un navegador entero en Railway (más pesado y más caro).
- Se eligió A por continuidad con lo que ya usan. Si hace falta PDF con texto (empresas), se pasa a B sin tocar el resto.

## Lo demás del cómo (igual que etapas 1 y 2)

Node 22 + Express 5 + SQLite en Railway, PWA sin framework, tests con node:test y recorridas con Playwright. Mismo estilo visual aprobado.

## Propuestas de Claude (Matias puede cambiarlas)

- Navegación de los socios: cuatro pestañas abajo, Agenda, Novedades, Presupuestos y Finanzas. El equipo sigue con dos.
- Número inicial: en Ajustes de presupuestos hay un campo "próximo número" para arrancar donde quedó la PWA (00160 si nada cambió).
- La lámina se puede agregar o quitar a mano en cada presupuesto, además de la regla automática de "pantalla".
- Monto del evento con presupuesto: lo pone el presupuesto y no se edita a mano en la agenda; si cambia el presupuesto, cambia el monto.
- Un monto de persona vacío significa "sin cargar"; 0 es válido (alguien que fue y no cobra). Los montos en 0 que dejó la tarifa vacía de las etapas 1 y 2 se pasan a "sin cargar".
- Ganancia sobre lo facturado (el monto), no sobre lo cobrado; el resumen muestra al lado cuánto falta cobrar, así se ve si la ganancia ya está en la mano.
- El equipo ve sus gastos con estado (pendiente, aprobado, rechazado) en el detalle del evento. Es la única plata que ve, y es la suya.
- Los socios ven un contador de "gastos para aprobar" en la pestaña Finanzas. No hay WhatsApp nuevo en esta etapa.
- Los gastos que carga un socio quedan aprobados de entrada (no hace falta que el otro los apruebe).
- Recibos queda para la etapa 4, como estaba.
- Mes de cada número: todo va por el mes del evento (facturado, cobrado, pagos, gastos, ganancia), como hacía el resumen de Control Pagos. Una seña cobrada en noviembre para un evento de enero cuenta en enero.
- Un presupuesto por evento. Si el cliente pide cambios, se edita el mismo presupuesto y conserva su número; el número se asigna al guardarlo por primera vez. Si hace falta otro aparte, se usa "Duplicar", que le da un número nuevo. La pantalla LED va como un servicio más del mismo presupuesto.
- Al confirmar el presupuesto, el evento toma de ahí tipo, cliente, lugar, fecha y monto. Después cada uno sigue su vida: el presupuesto es el documento que se mandó y la agenda es lo operativo; solo el monto sigue al presupuesto. Si se cancela uno, se cancela el otro.

## Queda para quien lo construya

Estructura de tablas, rutas, cómo se empaqueta la librería de PDF (sin depender de un CDN en producción), y el diseño visual de cada pantalla dentro del estilo aprobado, mostrado a Matias antes de cerrar.
