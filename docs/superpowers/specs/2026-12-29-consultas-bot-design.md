# Consultas del bot de WhatsApp con aviso push (diseño corto)

## Para qué
El bot de WhatsApp de Tesoro corre aparte, en Railway, y detecta cuando un cliente pregunta por una fecha. El celular del bot queda en casa, y a veces nadie llega a contestar. Matias quiere que el bot le pase la consulta a la app y que a él y a Lucas les llegue una notificación push.

## Enfoques
- **Push del navegador (elegido):** llega como aviso de la app, separado de los chats. En iPhone necesita la app agregada a la pantalla de inicio.
- **WhatsApp al número personal por UltraMsg:** más simple, pero llega mezclado con el resto de los chats.

## Cómo funciona
- **`POST /api/consultas`** (solo el bot):
  - Header `X-Clave-Bot` igual a la variable `CLAVE_BOT`, comparado en tiempo constante.
  - Sin `CLAVE_BOT` configurada responde 503. Con la clave mal o ausente, 401.
  - Body `{ fecha, numero, mensaje, disponibilidad, timestamp }`:
    - `fecha` acepta `yyyy-mm-dd` o `dd/mm/yyyy` y se guarda como `yyyy-mm-dd`;
    - si la fecha no es válida pero llega texto, se guarda en `fecha_texto` y la consulta se acepta igual, para no perder un cliente;
    - `numero` es obligatorio;
    - textos con largo máximo: mensaje 2000, disponibilidad 60;
    - `timestamp` es opcional y, si falta o no es válido, se usa la hora de llegada.
  - Responde 201 `{ id }`. La push sale después de responder y, si falla, no tira el pedido.
- **Tablas (migración 8):**
  - `consultas_whatsapp (id, fecha, fecha_texto, numero, mensaje, disponibilidad, recibida, atendida_en, creado)`;
  - `suscripciones_push (id, endpoint UNIQUE, p256dh, auth, usuario, creado)`.
- **Push:**
  - la librería `web-push`, con `VAPID_PUBLICA`, `VAPID_PRIVADA` y `VAPID_ASUNTO` (por defecto `APP_URL`);
  - se manda a todas las suscripciones de los socios;
  - si el servicio responde 404 o 410, la suscripción se borra;
  - texto: título "Consulta por el <día dd/mm>", cuerpo "<disponibilidad>. <mensaje recortado>";
  - al tocar el aviso se abre `#/consultas`.
- **Suscribirse (solo socios):**
  - `GET /api/push/clave` devuelve `{ publica }`, o null si falta configurar;
  - `POST /api/push/suscripciones` recibe `{ endpoint, keys: { p256dh, auth } }` y hace upsert;
  - `DELETE /api/push/suscripciones` recibe `{ endpoint }`.
- **Ajustes:** tarjeta "Avisos en este celular" con los estados:
  - "Recibir avisos";
  - "Activados" (con "Dejar de recibir");
  - "Bloqueados en el navegador";
  - "En iPhone, agregá la app a la pantalla de inicio".
- **Consultas (solo socios):**
  - `GET /api/consultas` trae primero las sin atender y después las últimas 30 atendidas;
  - `POST /api/consultas/:id/atendida`;
  - pantalla `#/consultas` con la fecha, la disponibilidad, el mensaje, el número como enlace `https://wa.me/<dígitos>` y el botón "Atendida";
  - en la Agenda, los socios ven un acceso "N consultas de WhatsApp sin atender" cuando hay alguna.
- **El equipo nunca ve consultas ni números.**
- **Lado del bot:** un `fetch` POST con el header. Se le pasan a Matias las líneas o se agrega en el repo del bot si da acceso.
