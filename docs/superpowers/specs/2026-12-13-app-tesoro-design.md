# App Tesoro Eventos: diseño

Fecha: 13/12/2026. Dueños: Matias y Lucas (socios de Tesoro Eventos).

## Para qué es

Tesoro Eventos (sonido, luces, DJ y pantallas LED para eventos, zona Zárate-Campana) hoy maneja todo con varias planillas de Google Sheets con Apps Script y varias PWA sueltas: la agenda (Agenda Tesoro Eventos V2 + AgendaV2Mobile), la planilla de finanzas Control Pagos, el libro de presupuestos con su PWA, el generador de recibos, la app de hoja de ruta y una app de novedades. Los socios saltan entre todo eso y el equipo depende de preguntarles a ellos dónde es el evento, con quién van y qué tienen que hacer.

La idea es una sola app para celular, nueva, propia de Tesoro, que reemplaza todas las planillas ("basta de Sheets"). El equipo ve la agenda, sus tareas y baja hojas de ruta y riders. Los socios manejan todo desde ahí: agenda, novedades, presupuestos, recibos, hoja de ruta y finanzas. Cuando llega la fecha de un evento, sus datos pasan solos a finanzas.

## Usuarios

- Equipo: muchas personas (técnicos, armadores). Usan solo el celular. Solo ven, con una excepción: pueden marcar una novedad propia como hecha.
- Administradores: Matias y Lucas. Usan el celular y a veces una PC.

## Objetivos

- Una sola app, enfocada en celular, que se abre con un link y se puede agregar a la pantalla de inicio (PWA). En PC se ve igual con más espacio.
- Interfaz amigable, muy interactiva pero fácil de manejar.
- El equipo se entera solo de sus eventos y tareas sin preguntar.
- Los socios dejan de tocar Sheets para todo.
- El pase de un evento a finanzas el día del evento es automático.

## Fuera de alcance

- Lo de Fede (cobros de equipos vendidos) no se pasa ni se hace.
- Recibos de Delta Software: siguen en su app actual (generador-de-recibos). Acá solo Tesoro. (Decisión de Claude, Matias no la objetó.)
- Stock/depósito (stock-tesoro) no se integra por ahora.

## Lo que haría que fracase aunque funcione

- Que el equipo tenga que seguir preguntándoles a los socios.
- Que la app los llene de mensajes de WhatsApp de más (Matias no quiere sobrecargar al equipo con avisos).
- Que los datos de plata se puedan ver sin la clave de administrador.
- Que para alguna tarea haya que volver a abrir un Sheet.
- Que sea complicada de usar desde el celular.

## Ingreso

- Equipo: un único PIN compartido para todos, que los socios les pasan junto con el link. Los socios lo cambian desde Ajustes cuando quieran; al cambiarlo, los que tenían el PIN viejo tienen que volver a ingresarlo.
- La primera vez, después del PIN, cada persona toca su nombre en la lista de personas activas y queda guardado en el celular (se puede cambiar). Con eso la app le muestra lo suyo primero. No hay control de que elija bien; se aceptó porque nada de lo que ve el equipo es privado.
- Administradores: cada uno con su usuario y clave propia. Todo lo de plata (finanzas, presupuestos, recibos) y toda la carga queda protegido del lado del servidor, no solo escondido en pantalla.

## Módulos

### Agenda (ven todos, cargan los admins)

- Campos que usan hoy en la agenda de Sheets: fecha, día, estado, evento (tipo), cliente, lugar, servicio, personal asignado, vehículo, observaciones, rider.
- El equipo ve "Mis eventos" arriba y el resto de la agenda abajo, con quién va a cada evento.
- Cada evento puede tener rider (PDF o imagen subido por los admins) y hoja de ruta; si están, se descargan desde el evento.
- El personal se elige de la lista de personas de Ajustes, nunca escrito a mano.
- Al asignar personal, cada persona toma su tarifa por defecto; el admin puede cambiar el monto de una persona en ese evento puntual.
- Actualización 13/12/2026 (Matias): no hay tarifa fija por persona. Lo que cobra cada uno depende del trabajo, el lugar, las horas y el tipo de evento. Por ahora la tarifa queda en 0 y el monto se carga a mano en cada evento si hace falta. Cómo se calcula el pago del personal se define en la etapa de finanzas, antes de armar el pase automático.

### Avisos de WhatsApp de la agenda

- Hoy el Apps Script de la agenda (`enviarResumenWhatsApp`) manda los lunes y miércoles un recordatorio con evento, lugar y día a las personas afectadas a cada evento. La app lo reemplaza con la misma lógica y el mismo contenido, mandando por UltraMsg al teléfono cargado en Ajustes. El detalle exacto (qué eventos entran, horario, texto) se toma del script actual.

### Novedades (cargan los admins, ven todos)

- Una novedad es una tarea: armar, reparar, retirar o lo que sea. Los admins la cargan y la asignan a una o más personas.
- Al asignarla, al asignado le llega un WhatsApp avisándole, porque si no entra a la app no se entera. Es el único aviso por novedad.
- Todos pueden ver todas las novedades; cada uno ve las suyas arriba. Hay un contador de pendientes.
- El asignado puede marcarla como hecha; los admins la cierran después de controlar.
- Los admins pueden marcarla como urgente y queda arriba de todo.
- Los riders de bandas que estaban pensados para la app de novedades van al evento, junto con el rider.

#### Novedades: detalle acordado el 14/12/2026

- Datos: qué hay que hacer (texto corto, obligatorio), tipo (Armar, Reparar, Retirar, Otro), para cuándo (fecha opcional), dónde (texto opcional), evento de la agenda (opcional), una foto opcional (JPG, PNG o WebP, hasta 10 MB) y la marca de urgente.
- Estados: Pendiente, Hecha y Cerrada. La marca como hecha el asignado o un socio. La cierran solo los socios, que también la pueden reabrir. Si la fecha pasó y sigue pendiente, figura como vencida, en rojo.
- WhatsApp al asignar (decisiones de Claude): al crearla se avisa a cada asignado activo que tenga teléfono. Al editarla, solo a los que se suman. Si un aviso falla, la novedad se guarda igual y la app les dice a los socios a quién no le llegó. No se avisa por WhatsApp cuando alguien la marca hecha: los socios lo ven en la app con un contador "para cerrar".
- Texto del aviso: "Tesoro Eventos: tenés una novedad nueva. <Tipo>: <qué hacer>. Para el <día dd/mm>. Entrá a la app para verla." (sin fecha si no tiene; con el link si está la variable APP_URL).
- Quién la marca hecha (decisión de Claude): como el equipo entra con PIN único, el celular manda la persona elegida y el servidor solo acepta si esa persona está asignada. No hay forma de comprobar que sea ella: se aceptó porque las novedades no son privadas.
- Las cerradas no se muestran por defecto; los socios pueden verlas con un filtro.
- Navegación: abajo, dos pestañas, Agenda y Novedades, con el número de pendientes propias (equipo) o de novedades para cerrar (socios).

### Presupuestos (admins)

- Hace lo que hace hoy la PWA de presupuestos (tesoroeventos.github.io/presupuestos): numeración correlativa compartida entre los dos socios, PDF con el logo de Tesoro, compartir por WhatsApp, estados (Presupuestado, Confirmado, Señado, Cobrado, Cancelado). La numeración sigue desde el último número del Registro actual.
- Un presupuesto aceptado se engancha a un evento de la agenda o crea uno nuevo. De ahí sale el monto que llega a finanzas.
- Todo presupuesto lleva el contacto de Matias y de Lucas (nombre y teléfono). Casi siempre llaman a Matias, y el día del evento el cliente tiene que tener con quién hablar si él no atiende.
- Si el presupuesto incluye pantalla LED, se le agrega una lámina con los requisitos de formato en que el cliente tiene que entregar el material para poder reproducirlo. Tiene que verse bien (es lo que mira el cliente). El contenido de esa lámina se edita desde Presupuestos, sin tocar código.

### Recibos (admins)

- Como el generador de recibos actual pero solo Tesoro: PDF tipo ticket de 80 mm con branding, numeración TE-0001 que sigue desde la última emitida, historial guardado en el servidor (hoy está solo en el celular).

### Hoja de ruta (cargan los admins, ven todos)

- La app de hoja de ruta actual (tesoroeventos.github.io/hoja-de-ruta): plano, planta de luces con address DMX y calculador de patch, vehículos, catálogo de equipos de sonido (splitters, micrófonos, pies) y sección Varios, PDF para compartir. Ahora cuelga de cada evento.

### Finanzas (admins)

- Igual que la planilla Control Pagos de hoy, sin lo de Fede:
  - Eventos con monto (del presupuesto), estado de cobro (Sí, Parcial, No) y monto cobrado.
  - Personal por evento: lo que se le debe a cada uno y si está pagado; botón para pagar todos los pendientes de una persona de una vez.
  - Gastos extras por evento.
  - Reparto de la ganancia 50/50 entre Matias y Lucas (después de personal y gastos) y pagos a socios.
  - Resumen del mes arriba de todo.
- Pase automático: el día del evento, el evento entra a finanzas con tipo, lugar, fecha, personal con su monto y el monto del presupuesto.
- Pedido de Matias (13/12/2026), para la etapa de finanzas: gastos del personal por evento. Cada persona carga desde el evento un gasto suyo (ticket de comida, combustible u otro) con el monto y, si tiene, la foto del ticket. Eso aparece en finanzas como gasto de ese evento. A definir en esa etapa: si los socios lo aprueban antes de que cuente, si se le devuelve a la persona junto con su pago, y cómo se sabe quién lo cargó, ya que el equipo entra con un PIN único.
- Decisiones de Claude sobre el pase (a revisar por Matias):
  - Evento y finanzas son el mismo registro: "pasar a finanzas" significa que desde su fecha el evento aparece en finanzas. No se copia nada, así que si después cambian el personal o un monto, finanzas lo refleja. Una vez que a una persona se le registra el pago de ese evento, su monto queda fijo.
  - Pasan los eventos confirmados. Los tentativos o pendientes no pasan hasta que se confirman; los cancelados no pasan, y si un evento se cancela después de su fecha sale de finanzas salvo que ya tenga cobros o pagos, en cuyo caso queda marcado como cancelado para que los socios lo resuelvan.
  - La mayoría de los eventos no lleva presupuesto: es el caso normal, no la excepción. Esos eventos pasan igual con todos los datos de la agenda (tipo, lugar, fecha, personal con sus montos) y el monto del evento se carga a mano. Ese monto se puede poner al crear el evento en la agenda (campo que ven solo los admins) o después desde finanzas. Si llega el día y sigue vacío, el evento queda marcado "falta monto" en finanzas hasta que lo completen.
- Cobros del cliente (decisión de Claude): hay una sola lista de cobros por evento (seña, saldo, lo que sea), cargable desde el presupuesto o desde finanzas. El estado del presupuesto (Señado, Cobrado) y el estado de cobro en finanzas (Sí, Parcial, No) salen de esa lista, así no se cargan dos veces ni se contradicen. Una seña cobrada semanas antes del evento queda registrada en el evento desde ese día.

### Ajustes (admins)

- Personas: nombre, teléfono, tarifa por defecto, activo o no. Una persona cargada acá aparece para la agenda, las novedades y los pagos, con el mismo nombre en todos lados.
- Matias y Lucas también son personas: se anotan como personal en los eventos y reciben los avisos y las novedades como cualquiera. Pero están marcados como socios: lo suyo no cuenta como gasto de personal ni genera deuda, porque cobran por el reparto 50/50 como siempre.
- PIN del equipo.

## Datos existentes

Se pasan a la app: eventos de la agenda 2026 y 2027, la lista de personal, el historial de finanzas (sin Fede) y el Registro de presupuestos. Están en Google Drive de Matias, que está conectado: se pueden leer directo de ahí. Los nombres de personal de la agenda vieja (texto libre separado por comas o barras) hay que unificarlos contra la lista de personas al migrar.

## Cómo se construye (decidido)

Enfoques considerados:

- A, elegido: Node.js (ESM) + Express + SQLite en Railway, el stack que Matias ya usa (stock-tesoro, Da el Punto). El mismo servidor entrega la PWA, guarda los archivos subidos, controla PIN y claves, y corre las tareas programadas (avisos de lunes y miércoles, pase a finanzas). Código en un repo de la cuenta tesoroeventos en GitHub; Railway publica solo en cada push. Hay que agregar backup diario de la base porque ahí va la plata.
- B: Supabase (base, login, archivos, tareas) + PWA en GitHub Pages. Sin servidor propio y con backups incluidos, pero es herramienta nueva para Matias y la lógica queda repartida y es más difícil de depurar.
- Descartado: seguir con Apps Script usando un Sheet escondido como base. Es lento (ya dio error de tiempo agotado en finanzas) y el /exec público no sirve para datos de plata.

WhatsApp: UltraMsg, como hoy.

## Lecciones de los sistemas actuales que aplican

- Fechas: en el frontend, parsear "yyyy-mm-dd" partiendo por guiones y armando `new Date(año, mes, día)`; nunca `toISOString()` para fechas de eventos, porque corre un día por UTC.
- El Sheets de Matias usa `;` como separador de fórmulas (solo importa al leer datos viejos).

## Cuándo arranca

Es la implementación 2027. Hasta fin de 2026 todo sigue en los Sheets y apps actuales, que ya tienen cargado lo de este año. Mientras tanto la app se construye, se prueba y se modifica sin apuro y sin convivir con lo viejo: no hace falta puente ni doble carga.

El corte es al empezar 2027: se hace la migración final de datos, la app pasa a ser la única herramienta y ese mismo día se apagan los disparadores del Apps Script (para que nadie reciba dos WhatsApp) y se dejan de usar las apps de presupuestos y recibos (para que no se pisen los números).

## Propuestas de Claude (Matias puede cambiarlas)

- Orden de construcción: 1) base, ingreso, Ajustes, agenda y avisos de lunes y miércoles; 2) novedades; 3) presupuestos y finanzas con el pase automático; 4) recibos y hoja de ruta; 5) migración y corte. Cada etapa se puede probar con datos reales copiados antes del corte.
- El aspecto (colores, pantallas) se define con bocetos antes de programar cada etapa. Marca: logo de Tesoro en letra tipo pincel, acento verde lima #C3D118.

## Queda para quien lo construya

- Estructura de la base, rutas de la API, librerías.
- Cómo se guardan las sesiones del PIN y de los admins.
- Dónde se guardan los archivos subidos (volumen de Railway u otro).
- Diseño visual dentro de la marca, a validar con bocetos.

## Aspecto (aprobado por Matias el 13/12/2026)

Bocetos: lienzo "App Tesoro, bocetos etapa 1" (https://claude.ai/artifact/NhrutmvmnboNQ195rdzyHV).

- Fondo azul noche #0F1A2E, superficies #18253F, líneas #2B3A5A / #22304D, texto #E9EDF2, texto secundario #9AA6BD.
- Verde lima de la marca #C3D118 para lo propio ("Mis eventos", el nombre de uno) y las acciones principales; texto oscuro #10180A encima.
- Estados: Confirmado lima, Pendiente #F0A43A, Tentativo #79B4E8, Cancelado #F0625A (tachado).
- Los días se rotulan como cinta de gaffer escrita con fibrón (Permanent Marker): cinta lima para los eventos propios, blanca #E7E3D6 para el resto.
- Tipografía: Barlow Condensed para títulos y números, Barlow para el texto.
- Logo: el sticker de Tesoro con borde blanco, sobre el fondo azul.
