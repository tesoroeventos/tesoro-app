# Servicios con detalle (diseño corto)

## Para qué
En los presupuestos de Matias, cada servicio es un título con precio (Sonido, Iluminación, Pantalla, Alquiler o una combinación). Debajo va, sin precio, lo que incluye. Hoy cada renglón es un servicio con su monto, así que un renglón sin monto no deja guardar y en el PDF todo sale como servicios separados.

## Enfoques
- **A (elegido por Matias):** un renglón sin monto es detalle del servicio de arriba. Coincide con cómo ya carga.
- **B:** una caja "Qué incluye" por servicio. Más ordenada, pero lleva un paso más por servicio.

## Cómo funciona
- **Formulario:** los renglones se cargan como hoy.
  - Un renglón sin monto que tiene un servicio con precio arriba se muestra corrido a la derecha (detalle).
  - Si el primer renglón no tiene monto: error "Falta el precio de "<renglón>": el primer renglón es el título del servicio".
  - Al editar, el detalle guardado vuelve a aparecer como renglones corridos debajo de su título.
- **Datos:** `presupuesto_servicios.detalle` (JSON con un string por renglón, o NULL), en la migración 5.
  - La API recibe y devuelve `servicios: [{ descripcion, monto, detalle: string[] }]`, y `detalle` es opcional.
  - El cliente agrupa los renglones antes de mandar.
- **PDF:** el título va con su precio y abajo, en letra más chica y sin precio, un renglón por cada detalle con "·" adelante. El total suma solo los títulos.
- **Sigue usando solo los títulos:**
  - el "Servicio" del evento al confirmar;
  - la lámina automática ("pantalla" en un título);
  - el total.
- **Al duplicar** se copia el detalle.
- **Sugerencias:** Sonido, Iluminación, Pantalla, Alquiler, Sonido e iluminación, Sonido, iluminación y pantalla.
