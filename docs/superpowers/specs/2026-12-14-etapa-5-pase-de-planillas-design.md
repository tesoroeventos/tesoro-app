# Etapa 5: pase de las planillas a la app

Diseño hablado con Matias el 14/12/2026. Reemplaza la etapa 5 del diseño general ("migración de todo desde Sheets"): ahora se pasa poco y a propósito.

## Para qué

Matias quiere dos cosas.
- Tener control de la plata. Lo pendiente de 2026 no se pierde, y se puede comparar 2027 con 2026.
- Empezar a probar la agenda de la app ya, con los eventos que quedan de diciembre.

El resto (agenda vieja, novedades, hojas de ruta de la app vieja) se queda en las planillas. Si hace falta algo, que es raro, lo busca ahí.

Lo que dijo Matias:
- De las planillas pasa solo finanzas. Lo que retira cada socio (hoja Pagos_socios) no hace falta, y tampoco lo de Fede.
- 2026 entra como historia de solo lectura. Lo pendiente queda abierto para cobrarlo y pagarlo desde la app.
- Eligió la opción B: Claude prepara los datos revisándolos con él y la app solo los carga.
- Los gastos que no son de un evento (monotributo, seguros, cocheras, cuotas, equipamiento) pasan a ser gastos generales del mes. No se cuelgan más de un evento.
- La agenda de la planilla del 19/12/2026 al 31/12/2026 se pasa ahora, para ir probando.
- Mientras convivan las dos, el WhatsApp de lunes y miércoles se apaga desde la app.

## Objetivos

1. Interruptor en Ajustes para prender y apagar el resumen de WhatsApp de lunes y miércoles.
2. Carga de datos preparados: los socios suben un archivo en Ajustes, ven qué se va a cargar y confirman.
3. Agenda del 19/12 al 31/12/2026 cargada desde `Agenda_Tesoro_Eventos_V2.xlsx`.
4. Gastos generales del mes en Finanzas.
5. Finanzas 2026 desde `Control_Pagos_Tesoro_Eventos_2026.xlsx`, cerrada al 31/12. Se carga en enero con el archivo final; el mecanismo y el armado quedan listos y probados antes con la versión actual.

## Fuera de esta etapa

- Pagos_socios (retiros de cada socio), Cobros_Fede, Dashboard y Datos de la planilla de finanzas.
- Agenda anterior al 19/12/2026, la agenda 2027 de la planilla, Equipamiento y Resumen de la planilla de agenda.
- Riders de la agenda (son links de Drive). Si hace falta, se suben al evento a mano.
- Hojas de ruta de la app vieja y novedades.
- Un importador general de Excel dentro de la app: Claude arma el archivo afuera, con un script que queda en el repo.

## Lo que no puede pasar

- Que el equipo reciba dos WhatsApp por semana (planilla y app).
- Que un pendiente de 2026 (un cobro o un pago al personal) se pierda en el pase.
- Que los números de 2026 en la app no coincidan con la planilla: facturado, cobrado, costo de personal, gastos y ganancia por mes.
- Que una carga repetida duplique eventos.
- Que el equipo vea plata, como siempre.

## Enfoques considerados

- A. Importador de Excel dentro de la app. Lo más trabajoso, y la app tendría que resolver sola los datos raros de la planilla.
- **B. Claude prepara un archivo de datos limpio y la app solo lo carga.** Elegido. Lo difícil (nombres escritos de varias maneras, pagos que no apuntan a ningún evento, montos raros) se resuelve mirándolo con Matias.
- C. Solo totales por mes. Pierde el detalle de cada evento y de cada persona.

## Cómo funciona

### 1. Interruptor del resumen de WhatsApp

- En Ajustes, una fila "Resumen de WhatsApp (lunes y miércoles)" con Encendido / Apagado.
- La tarea de las 8:00 de lunes y miércoles no manda nada si está apagado, y lo deja anotado en el registro del servidor.
- Los avisos de novedades asignadas no dependen de este interruptor.
- Por defecto está encendido. Matias lo apaga a mano hasta fin de año.

### 2. Carga de datos preparados

- Claude arma un archivo de datos (JSON) con un script que queda en el repo, en `scripts/importar/`. El script lee el Excel y escribe el archivo; se puede volver a correr en enero con el Excel final.
- En Ajustes (solo socios): "Cargar datos de las planillas". Se elige el archivo y la app muestra un resumen antes de cargar:
  - cuántos eventos, pagos al personal, cobros, gastos de evento y gastos generales;
  - totales por mes (facturado, cobrado, personal, gastos, ganancia), para compararlos con la planilla;
  - nombres de personas que no están en la app;
  - si ya hubo una carga del mismo origen y se va a reemplazar, y qué se perdería de lo que se agregó en la app a esos eventos (hoja de ruta, gastos, cobros, rider).
- Confirmar carga todo de una vez. Si algo falla, no se carga nada.
- Cada carga tiene un origen (`agenda-2026` o `finanzas-2026`). Los eventos creados por una carga quedan marcados con su origen. Volver a cargar el mismo origen reemplaza los eventos de ese origen: no duplica.
- Personas: se buscan por nombre, sin importar mayúsculas ni tildes. El archivo ya trae los nombres como están en la app (Claude los unifica con Matias al armarlo: Nicolas = Nico, Teso = Matias, etc.).
  - En la agenda (eventos que vienen), un nombre que no está en la app no se crea. Queda anotado en las observaciones del evento ("Personal sin cargar en la app: …") y el resumen previo lo avisa, para cargar la persona y volver a subir si hace falta.
  - En finanzas 2026, la persona se crea dada de baja (no aparece para asignar), porque hace falta para guardar lo que se le pagó o se le debe.

### 3. Agenda del 19/12 al 31/12/2026

- Pasan fecha, estado (Confirmado, Cancelado, Pendiente), evento, cliente, lugar, servicio, personal, vehículo y observaciones.
- La hora de la planilla se ignora (la app no maneja hora).
- "TESO NO ESTA" no se pasa: es un aviso de que Matias no está, no un evento (decisión de Claude).
- Son eventos normales de la agenda: el equipo los ve, se les puede armar hoja de ruta y entran en el resumen de WhatsApp si está encendido. No cuentan en Finanzas porque "Finanzas desde" está en 01/01/2027.

### 4. Gastos generales del mes

- Nueva sección en Finanzas, dentro del mes: "Gastos generales", con la lista del mes y "Cargar gasto general".
- Cada gasto tiene fecha, concepto, categoría (Impuestos, Seguros, Cochera, Equipamiento, Mantenimiento, Vehículos, Otros), monto, quién lo pagó y una nota opcional.
  - Quién lo pagó: "La caja de Tesoro" (por defecto), Matias o Lucas.
  - Si lo pagó un socio de su bolsillo, se le devuelve, igual que con los gastos de un evento.
- Se resta de la ganancia del mes. A cada socio le toca la mitad de esa ganancia (ya descontados los gastos generales), más lo que haya adelantado de su bolsillo.
- Se puede editar y borrar. Solo socios.
- Respeta "Finanzas desde" como el resto.

### 5. Finanzas 2026 (en enero)

Cómo entra cada hoja:

- **Eventos:**
  - Cada renglón es un evento del origen `finanzas-2026`, Confirmado, con tipo = nombre, fecha y monto = Presupuesto.
  - Lo cobrado lo define la columna Cobrado (Matias: hay "Cobrado $" mal cargados). "Sí" = cobrado completo (un cobro por el Presupuesto entero); "Parcial" = un cobro por lo que dice Cobrado $; "No" = sin cobros. El cobro lleva la fecha del evento y la nota "De la planilla".
  - Los Gastos Extras entran como gastos del evento, aprobados, sin persona, con la descripción como concepto. Los que en realidad son generales (monotributo, seguros, cuota de la TV, cocheras, insumos) pasan a gastos generales de ese mes, pagados por la caja; Claude los marca al armar el archivo y Matias los ve en la comparación. Los pagos al personal anotados como gasto ("Nico", "Juani, Facu, Augusto", "Guille y Facu") quedan como gasto del evento porque no tienen el monto por persona (Matias aprobó la sugerencia).
- **Empleados_por_evento:**
  - Cada renglón es una asignación de esa persona a ese evento (por nombre de evento), con monto = Total a pagar.
  - Si dice Pagado "Sí" o "Si" (Matias: los "Si" sin tilde están pagos), la asignación queda pagada en la Fecha de pago (si falta o es anterior al evento, en la fecha del evento); si no, queda pendiente y aparece en "A pagar al personal".
  - Los pagos que no apuntan a ningún evento (por ejemplo "Fiesta Cumbia Porteñito") se resuelven con Matias al armar el archivo.
- **Movimientos_extras:**
  - Cada renglón es un gasto general.
  - "Quién lo pagó" sale de la nota cuando dice Lucas o Mati ("Devolver a Lucas", "Pago Visa Lucas"); si no dice, la caja.
  - El renglón TOTAL y el de sugerencia no se pasan.
- **Reemplazo de diciembre:** la carga de finanzas 2026 reemplaza a los eventos del origen `agenda-2026`, porque la planilla de finanzas es la que tiene la plata. El resumen previo muestra cuáles y qué se pierde de lo agregado en la app.
- **Finanzas desde:** al cargar, pasa a 01/01/2026.

Lo de 2026 queda de solo lectura, salvo lo pendiente:
- Los eventos de `finanzas-2026` no aparecen en la agenda (ni en "ver pasados") ni en el WhatsApp. Solo en Finanzas.
- No se pueden cambiar sus datos, su monto, los montos del personal ni sus gastos. El servidor responde que es historia de 2026.
- Sí se pueden registrar cobros y pagar lo que se debe al personal.

Para que lo pendiente de cualquier mes no quede escondido, Finanzas suma un acceso "Falta cobrar", con la lista de eventos (desde "Finanzas desde") que no están cobrados del todo, igual que "A pagar al personal".

### Control de que cierra

Antes de mandar el archivo, Claude compara los totales por mes del archivo con la tabla "RESUMEN MENSUAL" del Dashboard de la planilla (facturado, cobrado, personal, gastos y ganancia) y le muestra la comparación a Matias. Se usa esa tabla y no las tarjetas de arriba del Dashboard, porque las tarjetas tienen una fórmula mal (COSTO PERSONAL suma la columna de gastos extras) y no coinciden con los datos (decisión de Claude). La app muestra la misma tabla en el resumen previo a cargar.

### Eventos de 2026 que ya están en la app

- Al cargar la agenda: si ya hay en la app un evento del mismo día con el mismo nombre que no vino de una carga, el resumen previo lo marca como posible duplicado y no lo carga dos veces (decisión de Claude).
- Al cargar finanzas 2026: el resumen previo lista los eventos de 2026 que están en la app y no vinieron de ninguna carga (los de prueba de diciembre, o alguno cargado a mano). Se ofrece borrarlos en la misma carga, con su lista a la vista, para que no se cuenten dos veces cuando "Finanzas desde" pase a 2026 (decisión de Claude).

### Dónde se prueba antes de enero

La carga de finanzas 2026 se prueba en una copia local de la base, con la versión actual de la planilla, no en la app de verdad (decisión de Claude). En la app de verdad se carga una sola vez, en enero, con el archivo final. La agenda de diciembre sí se carga en la app de verdad ahora.

## Lo que queda para el constructor

- Formato exacto del archivo de datos y validación en el servidor.
- Cómo se marca el origen (columna en eventos) y cómo se bloquea la edición de la historia.
- Dibujo de las pantallas nuevas dentro del estilo de la app.
- Orden de entrega: primero el interruptor, la carga y la agenda de diciembre (para que Matias pruebe ya), después los gastos generales y la carga de finanzas 2026.
