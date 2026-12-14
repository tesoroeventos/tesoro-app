# Etapa 4: hoja de ruta dentro de la app de Tesoro

Diseño aprobado por partes en la conversación del 14/12/2026. Sigue al diseño general (`2026-12-13-app-tesoro-design.md`) y a la etapa 3.

## Para qué

Hay eventos complejos donde el equipo arma sin un líder de Tesoro en el lugar. Para esos, Matias o Lucas arman una hoja de ruta con todo lo que hace falta saber y llevar. El objetivo es que el equipo arme solo y no se olvide nada en el depósito. Hoy esa hoja vive en una app aparte (tesoroeventos.github.io/hoja-de-ruta), con los datos guardados en el celular de quien la arma y un "link vivo" en Apps Script para que el equipo la vea. Esta etapa la pasa adentro de la app de Tesoro, colgada de cada evento.

Lo que dijo Matias:
- Las hojas las arman al 100% él o Lucas. El equipo solo las lee.
- Sirven sobre todo para armar sin líder y para no olvidarse nada de llevar.
- No van en todos los eventos, solo en los complejos.
- Es una guía escrita, sin interacción. El checklist para marcar desde el link, el "Armado OK" y las novedades desde el link no funcionaron y se sacan. Si algo se rompe o pasa algo, el equipo avisa por WhatsApp al terminar el evento, como siempre.
- El calculador de address DMX no hace falta: cada luz lleva su address cargado a mano.
- Eligió traer el editor completo (opción A) en vez de una versión liviana o de dejar la app vieja enlazada.

## Objetivos

- Cada evento de la agenda puede tener una hoja de ruta. Los socios la arman y la editan desde el evento.
- El editor tiene las mismas partes que la app actual: Datos, Horarios, Equipo, Plano, Luces y Lista.
- Lo que el evento ya tiene no se carga de nuevo: fecha, tipo de evento (como nombre), cliente, lugar, servicio y personal asignado salen de la agenda.
- Los catálogos (tipos de luces, catálogo de equipos, vehículos) se cargan una vez en Ajustes y sirven para todas las hojas.
- El equipo ve la hoja dentro del evento, sin link aparte, y la puede bajar en PDF.
- Se puede duplicar la hoja de otro evento (mismo salón o mismo armado).

## Fuera de esta etapa

- Recibos: se posterga. Matias casi no los usa. El generador actual (tesoroeventos.github.io/generador-de-recibos) sigue para Tesoro y Delta. Esto cambia el diseño general, que decía que al corte se dejaba de usar la app de recibos: ahora sigue en uso.
- Calculador de address y aviso de address superpuestos. El aviso necesita la cantidad de canales de cada modelo, que deja de cargarse.
- Todo lo que el equipo hacía desde el link: marcar el checklist, confirmar "Armado OK" y mandar novedades.
- Avisos nuevos por WhatsApp por la hoja de ruta. Matias no quiere cargar al equipo de mensajes.
- El link vivo de Apps Script: deja de hacer falta.
- Pasar las hojas que ya existen en la app vieja: va con la migración de la etapa 5.

## Lo que no puede pasar

- Que el equipo vea plata. La hoja no muestra montos de ningún tipo.
- Que el equipo vea una hoja a medio armar.
- Que haya que cargar dos veces lo mismo que ya está en el evento.
- Que se pierda lo que un socio venía cargando en el celular (por un corte de señal o porque el otro socio editó la misma hoja al mismo tiempo).
- Que en el lugar del evento, sin señal, el equipo no pueda ver la hoja.

## Enfoques considerados

- **A. Traer el editor completo a cada evento.** Elegido por Matias. Aprovecha el código de la app actual (plano con elementos que se arrastran, planta de luces, catálogo, PDF) y no pierde nada de lo que ya funciona.
- B. Hoja liviana: listas más una foto del plano y una lista de luces. Más rápido, pero pierde el plano a escala y la planta.
- C. Dejar la app vieja y publicar su PDF en el evento. Sigue habiendo dos apps y doble carga.

## Cómo funciona

### Dónde aparece

- En el detalle del evento, para los socios: botón "Armar hoja de ruta" si no tiene, o "Hoja de ruta" para abrir el editor si ya tiene.
- Para el equipo: si el evento tiene una hoja publicada, el detalle muestra "Hoja de ruta" y abre la vista de lectura. Si no tiene o no está publicada, no aparece nada.
- En la lista de la agenda, los eventos con hoja publicada llevan una marca chica (decisión de Claude) para que se note cuáles la tienen.
- Aviso de WhatsApp de lunes y miércoles: si el evento tiene hoja publicada, el mensaje suma un renglón "Tiene hoja de ruta: mirala en la app" (decisión de Claude). No se manda ningún mensaje nuevo.

### Borrador y publicado

Igual que en la app actual (decisión de Claude, sigue el flujo que Matias ya usa):
- Los socios editan un borrador. Se guarda solo mientras editan.
- El equipo ve únicamente la última versión publicada.
- "Publicar" la primera vez deja la hoja visible para el equipo. Después, el botón dice "Publicar cambios" cuando el borrador es distinto de lo publicado.
- Cada publicación guarda una versión y anota en "Últimos cambios" qué se movió (la app actual ya arma ese resumen comparando versiones con `diffEv`). El equipo ve los últimos cambios arriba de la hoja, con fecha y hora.
- Se puede despublicar (deja de verla el equipo) y borrar la hoja.
- Los datos que salen del evento (fecha, lugar, cliente, personal) se leen siempre del evento en el momento, no de la versión publicada. Si se cambia la fecha en la agenda, la hoja muestra la nueva sin republicar. Esos datos no entran en "Últimos cambios", que solo anota lo que se cambió en la hoja.

### Partes del editor

Mismas pestañas que hoy:

- **Datos:** el nombre del evento, la fecha, el cliente, el lugar y el servicio se muestran desde la agenda, sin editar ahí. Se cargan dirección, contacto en el lugar y reglas del día (una por renglón, con las reglas por defecto de la app actual). Arriba, la lista "Falta completar" (dirección, contacto, responsable, horarios a confirmar, luces sin address).
- **Horarios:** el cronograma con día, hora, qué pasa y "a confirmar", con subir, bajar y borrar. El día de cada renglón se elige entre "2 días antes", "Día antes", "Día del evento" y "Día después" (Matias: generalmente se arma uno o dos días antes, no más). La fecha se calcula sola desde la fecha del evento en la agenda y se muestra como hoy ("Jue 24/09"). Si se mueve el evento o se duplica la hoja, el cronograma acompaña sin tocar nada. Por defecto los renglones nuevos son "Día del evento".
- **Equipo:**
  - Quiénes arman: el personal asignado al evento en la agenda, leído en vivo (Matias eligió esta opción). Si se suma o se saca a alguien en la agenda, la hoja cambia sola, sin republicar. La hoja solo guarda los nombres de afuera que se agreguen (gente que no está en las personas de la app, un DJ contratado, por ejemplo).
  - Responsable en el lugar: se elige de esa lista o se escribe un nombre.
  - Quién hace qué durante el evento (nombre y tarea): el nombre se elige de esa lista o se escribe.
  - Vehículos del catálogo con quién maneja.
- **Plano:**
  - Ancho y largo en metros.
  - Foto o croquis de fondo opcional (se sube como imagen al servidor, con el mismo límite de 10 MB que los tickets).
  - Paleta de elementos (tarima, pantalla, PA, sub, demora, monitor, control, DJ, tablero, usina, truss, texto).
  - Tocar para editar y arrastrar para ubicar; girar, duplicar y borrar.
  - Fase del tablero por elemento.
- **Luces:** estructuras (truss con largo y aparejos, o grupo). Cada estructura tiene luces de los tipos del catálogo, que se agregan por cantidad. Al tocar una luz se carga su universo y address a mano. Se ve cómo sale la planta. Sin calculador ni aviso de superposición.
- **Lista (qué llevar):** equipos del catálogo con cantidad, agrupados por categoría (Sonido, Microfonía, Soportes, Cableado y splitters, Pantalla, Estructuras, Control y energía, DJ, Varios). Se pueden agregar renglones libres. Las luces se suman solas desde la planta. Abajo, el checklist del armado (texto, uno por renglón), que sale en el PDF con casilleros para marcar en papel.

### Lo que ve el equipo

Una vista de lectura, en el estilo de la app, con:
- los últimos cambios;
- lo que está "a confirmar";
- dónde (dirección con enlace a Google Maps y contacto con enlace para llamar);
- el cronograma;
- el equipo y los vehículos;
- el plano y la planta de luces, con opción de ampliar;
- qué llevar;
- las reglas;
- el checklist como lista de texto;
- el botón para bajar el PDF.

Nada para marcar ni enviar.

Sin señal: la app guarda en el celular la última hoja que se abrió de cada evento. Si no hay conexión, la muestra con un aviso de que puede no estar al día. El PDF también sirve de respaldo.

### PDF

Se arma en el celular con jsPDF, ya incluido en la app desde la etapa 3, pasando la función `buildPDF` de la app actual. Lleva las mismas páginas: resumen (el evento, cronograma, equipo, reglas), plano de ubicación, planta de luces, patch DMX con las address cargadas, y lista de equipos para marcar al cargar y al volver. El estilo y los colores se ajustan a los de la app nueva (logo de Tesoro, azul y lima). No lleva montos. Lo pueden bajar los socios y el equipo.

### Catálogos en Ajustes

Tres listas nuevas en Ajustes, solo para socios:
- **Tipos de luces:** nombre, sigla (2 letras) y color. La cantidad de canales deja de usarse.
- **Catálogo de equipos:** nombre y categoría.
- **Vehículos:** nombre, patente y notas.

Las hojas guardan referencias a los catálogos. Si se borra un elemento del catálogo que alguna hoja usa, la hoja lo sigue mostrando con su nombre. El constructor decide cómo: por ejemplo, copiando el nombre al usarlo, como ya hace la lista de la app actual.

El evento de la agenda tiene un campo de texto "vehículo" desde la etapa 1. Sigue igual. La hoja tiene su propia sección de vehículos con chofer, que es la que sale en el PDF.

### Guardado y dos socios a la vez

- El borrador se guarda en el servidor mientras se edita, con una pequeña espera para no mandar cada tecla.
- Cada guardado lleva la versión del borrador que tenía el celular. Si el otro socio guardó en el medio, el servidor no pisa: avisa que la hoja cambió y la vuelve a cargar. Lo que se perdería es como mucho lo de los últimos segundos.
- Si se corta la señal mientras se edita, la app avisa que no se guardó y reintenta. No se sale del editor sin avisar si hay cambios sin guardar.
- Lo que no llegó al servidor queda guardado en el celular aunque se cierre la app (por ejemplo, al pasar a WhatsApp a copiar un contacto en un lugar sin señal). Al volver a abrir la hoja se manda solo. Si mientras tanto el otro socio guardó la misma hoja, la app pregunta con cuál quedarse: la del celular o la del servidor (decisión de Claude).

### Duplicar

Desde una hoja, "Duplicar en otro evento": se elige un evento sin hoja y se copia el borrador. Lo que sale del evento no se copia, porque viene del evento nuevo. La copia queda sin publicar.

### Permisos y datos

- Solo los socios crean, editan, publican, despublican, borran y duplican hojas y editan los catálogos. Se controla en el servidor.
- El equipo solo puede leer la versión publicada de cualquier evento (la agenda no es privada) y bajar su PDF. Nunca recibe el borrador.
- Si se borra el evento, se borran su hoja, sus versiones, sus cambios y la foto del plano. El cartel de confirmación de borrar evento avisa que tiene hoja de ruta. Cancelar el evento no toca la hoja.

## Lo que queda para el constructor

- Cómo se guarda la hoja en SQLite. La forma natural es un documento JSON por evento para el borrador y otro por versión publicada, más una tabla de cambios, porque el editor de la app actual trabaja con un objeto así.
- Cómo se pasa el código del editor y del PDF de la app actual (un solo `index.html` de 108 KB con plantillas en texto) al estilo de módulos y al helper `el()` de la app nueva. Se puede pasar por partes, manteniendo las funciones de dibujo (`svgPlano`, `svgPlantaTodo`, `buildPDF`).
- El dibujo exacto de las pantallas, dentro del estilo aprobado (azul #0F1A2E, lima #C3D118, cintas de gaffer, Barlow). Se le muestra a Matias antes de cerrar.
- Cómo guarda el celular la última hoja abierta para verla sin señal.
- Detalles del resumen de "Últimos cambios".
