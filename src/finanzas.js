// Cuentas de finanzas. Funciones puras sobre la base: reciben "hoy" para poder probarlas.
// Un evento está en finanzas si está Confirmado y su fecha ya llegó. Los cancelados no cuentan en nada.
// Desde Ajustes se elige desde qué fecha cuenta (para no mezclar lo que se llevó en planillas).
export const CATEGORIAS_GENERALES = ['Impuestos', 'Seguros', 'Cochera', 'Equipamiento', 'Mantenimiento', 'Vehículos', 'Otros'];

// Los eventos del salón Edelweiss son de Matias, no de Tesoro: no entran en ninguna cuenta.
const EN_FINANZAS = "e.estado = 'Confirmado' AND e.fecha <= @hoy AND e.fecha >= @desde AND e.edelweiss = 0";

export function leerFinanzasDesde(db) {
  return db.prepare("SELECT valor FROM ajustes WHERE clave = 'finanzas_desde'").get()?.valor ?? null;
}
const desde = (db) => leerFinanzasDesde(db) ?? '0000-01-01';

const socios = (db) => db.prepare('SELECT id, nombre FROM personas WHERE es_socio = 1 AND activo = 1 ORDER BY nombre COLLATE NOCASE').all();
const suma = (lista, f = (x) => x) => lista.reduce((s, x) => s + (f(x) ?? 0), 0);

export function cuentaEvento(db, eventoId) {
  const e = db.prepare('SELECT id, fecha, tipo, lugar, cliente, estado, monto, origen, parte_de, edelweiss FROM eventos WHERE id = ?').get(eventoId);
  if (!e) return null;
  const personal = db.prepare(`SELECT p.id personaId, p.nombre, p.es_socio esSocio, a.monto, a.pagado_en pagadoEn
    FROM asignaciones a JOIN personas p ON p.id = a.persona_id WHERE a.evento_id = ? ORDER BY p.nombre COLLATE NOCASE`).all(eventoId)
    .map((p) => ({ ...p, esSocio: !!p.esSocio }));
  const gastos = db.prepare(`SELECT g.id, g.persona_id personaId, p.nombre, g.concepto, g.monto, g.estado, g.pagado_en pagadoEn, g.foto_archivo IS NOT NULL tieneFoto
    FROM gastos g LEFT JOIN personas p ON p.id = g.persona_id WHERE g.evento_id = ? ORDER BY g.id`).all(eventoId)
    .map((g) => ({ ...g, tieneFoto: !!g.tieneFoto }));
  const cobros = db.prepare('SELECT id, fecha, monto, nota FROM cobros WHERE evento_id = ? ORDER BY fecha, id').all(eventoId);
  const totalPersonal = suma(personal.filter((p) => !p.esSocio), (p) => p.monto);
  const aprobados = gastos.filter((g) => g.estado === 'Aprobado');
  const totalGastos = suma(aprobados, (g) => g.monto);
  const cobrado = suma(cobros, (c) => c.monto);
  // Un día de un evento largo no tiene monto (está en el día 1): resta lo que cuesta.
  const principal = e.parte_de == null ? null : db.prepare('SELECT id, tipo, fecha FROM eventos WHERE id = ?').get(e.parte_de);
  const parteDe = principal ? { eventoId: principal.id, tipo: principal.tipo, fecha: principal.fecha } : null;
  const ganancia = parteDe ? -(totalPersonal + totalGastos) : e.monto == null ? null : e.monto - totalPersonal - totalGastos;
  let estadoCobro = parteDe ? 'Parte de otro' : 'Falta monto';
  if (!parteDe && e.monto != null) estadoCobro = cobrado <= 0 ? 'No cobrado' : cobrado < e.monto ? 'Parcial' : 'Cobrado';
  const lista = socios(db);
  const porSocio = lista.map((s) => ({
    personaId: s.id, nombre: s.nombre,
    // Solo la parte de la ganancia: lo que el socio puso de su bolsillo va en "A devolver a socios".
    monto: ganancia == null ? null : Math.round(ganancia / lista.length),
  }));
  return {
    eventoId: e.id, fecha: e.fecha, tipo: e.tipo, lugar: e.lugar, cliente: e.cliente, estado: e.estado, monto: e.monto,
    cobrado, estadoCobro, cobros, personal, gastos, totalPersonal, totalGastos, ganancia, porSocio,
    faltanMontos: personal.some((p) => !p.esSocio && p.monto == null),
    historia: e.origen === 'finanzas-2026',
    parteDe,
    edelweiss: !!e.edelweiss,
  };
}

export function eventosEnFinanzas(db, mes, hoy) {
  return db.prepare(`SELECT e.id FROM eventos e WHERE ${EN_FINANZAS} AND substr(e.fecha, 1, 7) = @mes ORDER BY e.fecha, e.id`)
    .all({ hoy, mes, desde: desde(db) }).map((f) => cuentaEvento(db, f.id));
}

// Eventos en finanzas, de cualquier mes, con plata por cobrar.
export function faltaCobrar(db, hoy) {
  return db.prepare(`SELECT e.id eventoId, e.fecha, e.tipo, e.lugar, e.monto, coalesce((SELECT sum(c.monto) FROM cobros c WHERE c.evento_id = e.id), 0) cobrado
    FROM eventos e WHERE ${EN_FINANZAS} AND e.monto IS NOT NULL ORDER BY e.fecha, e.id`).all({ hoy, desde: desde(db) })
    .filter((e) => e.cobrado < e.monto).map((e) => ({ ...e, falta: e.monto - e.cobrado }));
}

export function paraCargarPagos(db, hoy) {
  const filas = db.prepare(`SELECT e.id eventoId, e.fecha, e.tipo, e.lugar, p.id personaId, p.nombre
    FROM eventos e JOIN asignaciones a ON a.evento_id = e.id JOIN personas p ON p.id = a.persona_id
    WHERE ${EN_FINANZAS} AND p.es_socio = 0 AND a.monto IS NULL ORDER BY e.fecha, e.id, p.nombre COLLATE NOCASE`).all({ hoy, desde: desde(db) });
  const porEvento = new Map();
  for (const f of filas) {
    if (!porEvento.has(f.eventoId)) porEvento.set(f.eventoId, { eventoId: f.eventoId, fecha: f.fecha, tipo: f.tipo, lugar: f.lugar, personas: [] });
    porEvento.get(f.eventoId).personas.push({ personaId: f.personaId, nombre: f.nombre });
  }
  return [...porEvento.values()];
}

function itemsAdeudados(db, hoy, personaId = null) {
  const filtro = personaId == null ? '' : 'AND p.id = @personaId';
  const pagos = db.prepare(`SELECT 'pago' tipo, NULL id, p.id personaId, p.nombre, e.id eventoId, e.fecha, e.tipo evento, NULL concepto, a.monto
    FROM asignaciones a JOIN eventos e ON e.id = a.evento_id JOIN personas p ON p.id = a.persona_id
    WHERE ${EN_FINANZAS} AND p.es_socio = 0 AND a.monto > 0 AND a.pagado_en IS NULL ${filtro}`).all({ hoy, personaId, desde: desde(db) });
  const gastos = db.prepare(`SELECT 'gasto' tipo, g.id, p.id personaId, p.nombre, e.id eventoId, e.fecha, e.tipo evento, g.concepto, g.monto
    FROM gastos g JOIN eventos e ON e.id = g.evento_id JOIN personas p ON p.id = g.persona_id
    WHERE ${EN_FINANZAS} AND p.es_socio = 0 AND g.estado = 'Aprobado' AND g.pagado_en IS NULL ${filtro}`).all({ hoy, personaId, desde: desde(db) });
  return [...pagos, ...gastos].sort((a, b) => a.fecha.localeCompare(b.fecha));
}

export function deudas(db, hoy) {
  const porPersona = new Map();
  for (const it of itemsAdeudados(db, hoy)) {
    if (!porPersona.has(it.personaId)) porPersona.set(it.personaId, { personaId: it.personaId, nombre: it.nombre, total: 0, items: [] });
    const d = porPersona.get(it.personaId);
    d.total += it.monto;
    const { personaId, nombre, ...item } = it;
    d.items.push(item);
  }
  return [...porPersona.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

export function pagarDeuda(db, personaId, hoy) {
  return db.transaction(() => {
    const items = itemsAdeudados(db, hoy, personaId);
    const pagarAsig = db.prepare('UPDATE asignaciones SET pagado_en = ? WHERE evento_id = ? AND persona_id = ? AND pagado_en IS NULL');
    const pagarGasto = db.prepare('UPDATE gastos SET pagado_en = ? WHERE id = ? AND pagado_en IS NULL');
    for (const it of items) {
      if (it.tipo === 'pago') pagarAsig.run(hoy, it.eventoId, personaId);
      else pagarGasto.run(hoy, it.id);
    }
    return { total: suma(items, (i) => i.monto) };
  })();
}

// Lo que cada socio puso de su bolsillo y todavía no se le devolvió, de cualquier mes.
function itemsADevolver(db, hoy, personaId = null) {
  const filtro = personaId == null ? '' : 'AND p.id = @personaId';
  const generales = db.prepare(`SELECT 'general' tipo, g.id, p.id personaId, p.nombre, g.fecha, g.concepto, g.monto, NULL eventoId, NULL evento
    FROM gastos_generales g JOIN personas p ON p.id = g.pagado_por
    WHERE p.es_socio = 1 AND g.devuelto_en IS NULL AND g.fecha >= @desde ${filtro}`).all({ personaId, desde: desde(db) });
  const gastos = db.prepare(`SELECT 'gasto' tipo, g.id, p.id personaId, p.nombre, e.fecha, g.concepto, g.monto, e.id eventoId, e.tipo evento
    FROM gastos g JOIN eventos e ON e.id = g.evento_id JOIN personas p ON p.id = g.persona_id
    WHERE ${EN_FINANZAS} AND p.es_socio = 1 AND g.estado = 'Aprobado' AND g.pagado_en IS NULL ${filtro}`).all({ hoy, personaId, desde: desde(db) });
  return [...generales, ...gastos].sort((a, b) => a.fecha.localeCompare(b.fecha));
}

export function devoluciones(db, hoy) {
  const porSocio = new Map();
  for (const it of itemsADevolver(db, hoy)) {
    if (!porSocio.has(it.personaId)) porSocio.set(it.personaId, { personaId: it.personaId, nombre: it.nombre, total: 0, items: [] });
    const d = porSocio.get(it.personaId);
    d.total += it.monto;
    const { personaId, nombre, ...item } = it;
    d.items.push(item);
  }
  return [...porSocio.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

export function devolver(db, personaId, hoy) {
  return db.transaction(() => {
    const items = itemsADevolver(db, hoy, personaId);
    const general = db.prepare('UPDATE gastos_generales SET devuelto_en = ? WHERE id = ? AND devuelto_en IS NULL');
    const gasto = db.prepare('UPDATE gastos SET pagado_en = ? WHERE id = ? AND pagado_en IS NULL');
    for (const it of items) (it.tipo === 'general' ? general : gasto).run(hoy, it.id);
    return { total: suma(items, (i) => i.monto) };
  })();
}

// Gastos generales de un mes que entran en finanzas (desde "Finanzas desde").
export function gastosGeneralesMes(db, mes) {
  return db.prepare(`SELECT g.id, g.fecha, g.concepto, g.categoria, g.monto, g.pagado_por, p.nombre, g.nota, g.origen
    FROM gastos_generales g LEFT JOIN personas p ON p.id = g.pagado_por
    WHERE substr(g.fecha, 1, 7) = @mes AND g.fecha >= @desde ORDER BY g.fecha, g.id`).all({ mes, desde: desde(db) })
    .map((g) => ({ id: g.id, fecha: g.fecha, concepto: g.concepto, categoria: g.categoria, monto: g.monto,
      pagadoPor: g.pagado_por == null ? null : { personaId: g.pagado_por, nombre: g.nombre }, nota: g.nota, deLaPlanilla: g.origen != null }));
}

export function resumenMes(db, mes, hoy) {
  const eventos = eventosEnFinanzas(db, mes, hoy);
  const conMonto = eventos.filter((e) => e.monto != null || e.parteDe);
  const lista = socios(db);
  const porSocio = new Map(lista.map((s) => [s.id, { personaId: s.id, nombre: s.nombre, monto: 0 }]));
  for (const e of conMonto) for (const s of e.porSocio) if (porSocio.has(s.personaId)) porSocio.get(s.personaId).monto += s.monto;
  // Los gastos generales se reparten entre los socios. Lo que alguno pagó de su bolsillo va en "A devolver a socios".
  const generales = gastosGeneralesMes(db, mes);
  const gastosGenerales = suma(generales, (g) => g.monto);
  if (lista.length) {
    for (const s of porSocio.values()) s.monto -= Math.round(gastosGenerales / lista.length);
  }
  const idsSocios = new Set(socios(db).map((s) => s.id));
  const pendientePersonal = suma(eventos, (e) => suma(e.personal.filter((p) => !p.esSocio && !p.pagadoEn), (p) => p.monto)
    + suma(e.gastos.filter((g) => g.estado === 'Aprobado' && !g.pagadoEn && g.personaId != null && !idsSocios.has(g.personaId)), (g) => g.monto));
  return {
    facturado: suma(conMonto, (e) => e.monto),
    cobrado: suma(eventos, (e) => e.cobrado),
    pendienteCobro: suma(conMonto, (e) => Math.max(e.monto - e.cobrado, 0)),
    pendientePersonal,
    gastosGenerales,
    ganancia: suma(conMonto, (e) => e.ganancia) - gastosGenerales,
    porSocio: [...porSocio.values()],
    eventos: eventos.length,
    eventosSinMonto: eventos.length - conMonto.length,
    eventosConMontosSinCargar: eventos.filter((e) => e.faltanMontos).length,
  };
}
