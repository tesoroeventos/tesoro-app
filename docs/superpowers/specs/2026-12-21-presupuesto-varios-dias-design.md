# Presupuestos de varios días (diseño corto)

## Para qué
Matias arma presupuestos de festivales y eventos de 2, 3 o más días. Hoy el presupuesto admite una sola fecha, así que no puede ponerlas todas en el PDF. Además, al confirmar se crea un solo evento en la agenda.

## Qué quiere
- En el presupuesto se cargan todas las fechas, incluso días salteados.
- En los eventos de varios días cambia el personal y el armado de un día a otro. Por eso cada día es un evento propio en la agenda, con su personal, su hoja de ruta y su lugar en el resumen de WhatsApp.
- La plata no se cuenta varias veces.

No entra en esta etapa:
- Horarios por día.
- Montos distintos por día dentro del presupuesto.
- Quitar días ya confirmados desde el presupuesto: un día que ya no va se cancela desde la agenda.

## Enfoques
1. **Un evento por día, atados al mismo presupuesto.** Este es el elegido: Matias contó que el personal cambia por día.
2. **Un solo evento con fecha desde/hasta.** Lleva una sola lista de personal y no sirve si el armado cambia. Además obliga a tocar la agenda, el resumen y la vista del equipo para entender rangos.
3. **Solo fechas en el PDF**, cargando a mano los días que siguen. Es lo más barato, pero cada vez hay que copiar los datos y nada ata los días entre sí.

## Cómo funciona
- **Formulario del presupuesto:** "Fecha del evento" pasa a "Fechas", con "Agregar día" y un botón para quitar cada día. Las fechas se guardan ordenadas y sin repetir. `fecha_evento` sigue siendo el primer día, para no romper lo que ya la usa (lista, duplicar, la opción "mismo día" al confirmar).
- **PDF:** la cinta muestra todos los días, unidos con comas y una "y" antes del último.
- **Lista de presupuestos:** muestra el primer día con "+N" cuando hay más.
- **Confirmar:**
  - el primer día es el evento principal, con el monto total y el enganche al presupuesto, como hoy;
  - por cada otra fecha que no tenga ya su evento se crea uno con los mismos datos, sin monto, marcado como parte del principal;
  - si se confirma enganchando a un evento existente, ese es el principal y se crean los días que faltan;
  - volver a confirmar después de agregar un día crea solo el día nuevo.
- **Cancelar el presupuesto:** cancela el principal y todos sus días.
- **Agenda:** cada día de un evento de varios días muestra "Día N de M". El equipo lo ve igual, sin montos.
- **Finanzas.** Esto es un ajuste sobre lo que se le dijo a Matias: los días no se suman en un único renglón. Cada día entra en Finanzas cuando pasa, en su propio mes, con su personal y sus gastos.
  - El monto y los cobros van en el día 1.
  - Los otros días figuran como "Parte de <evento>, día N". No cuentan como "evento sin monto"; su ganancia es menos lo que cuestan.
  - Así los totales del mes y el reparto dan bien, y el personal de cada día se paga cuando pasa su día.
  - Si el festival cruza de mes, cada día cuenta en el suyo.
- Si se borra el evento principal, los otros días quedan como eventos sueltos.

## Lo que queda para quien lo arme
- El formato exacto de la cinta.
- Dónde se muestra "Día N de M" en la tarjeta.
- Cómo se ve un día que es "parte de" en la cuenta del evento de Finanzas.

## Condiciones para la municipalidad (sumado el 21/12)
Para los presupuestos de la municipalidad las condiciones cambian. Hoy Matias escribe las condiciones globales y después las borra, y eso también cambia los presupuestos viejos, porque el PDF lee las condiciones al abrirse.

- En Ajustes de presupuestos se suma un segundo juego, "Condiciones para la municipalidad", con los mismos cuatro campos: Vigencia, Reserva, Cancelación y Formas de pago. El campo que queda vacío no sale en el PDF.
- Cada presupuesto guarda cuál usa: `generales` o `municipalidad`. Si el formulario no lo manda, se elige `municipalidad` cuando el cliente contiene "municipalidad" (sin importar tildes ni mayúsculas) y `generales` en los demás casos. El usuario lo puede cambiar.
- Solo cambia el texto de las condiciones. No hay otros campos para la municipalidad (Matias lo confirmó: "es presupuesto, así que eso alcanza").
- Al duplicar un presupuesto se copia la elección.
