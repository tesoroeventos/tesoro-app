import { Router } from 'express';
import { requiereAdmin } from '../auth.js';
import { esFechaValida, hoyAR } from '../fechas.js';

const AJUSTES_INICIALES = {
  proximoNumero: 160, // la PWA anterior llegó al 00159
  contacto: { matias: '', lucas: '', instagram: '' },
  condiciones: { vigencia: '', reserva: '', cancelacion: '', formasPago: '' },
  condicionesMuni: { vigencia: '', reserva: '', cancelacion: '', formasPago: '' },
  lamina: { titulo: 'Material para la pantalla LED', items: [] },
};

export function leerAjustesPresupuestos(db) {
  const fila = db.prepare("SELECT valor FROM ajustes WHERE clave = 'presupuestos'").get();
  const guardado = fila ? JSON.parse(fila.valor) : {};
  return {
    proximoNumero: guardado.proximoNumero ?? AJUSTES_INICIALES.proximoNumero,
    contacto: { ...AJUSTES_INICIALES.contacto, ...guardado.contacto },
    condiciones: { ...AJUSTES_INICIALES.condiciones, ...guardado.condiciones },
    condicionesMuni: { ...AJUSTES_INICIALES.condicionesMuni, ...guardado.condicionesMuni },
    lamina: { ...AJUSTES_INICIALES.lamina, ...guardado.lamina },
  };
}

function guardarAjustes(db, ajustes) {
  db.prepare("INSERT INTO ajustes (clave, valor) VALUES ('presupuestos', ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor")
    .run(JSON.stringify(ajustes));
}

export const totalPresupuesto = (servicios, descuento = 0) => servicios.reduce((s, x) => s + x.monto, 0) - (descuento || 0);

const sinTildes = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export function llevaLamina({ lamina, servicios }) {
  if (lamina === 'si') return true;
  if (lamina === 'no') return false;
  return servicios.some((s) => sinTildes(s.descripcion).includes('pantalla'));
}

const serviciosDe = (db, id) => db.prepare('SELECT descripcion, monto, detalle FROM presupuesto_servicios WHERE presupuesto_id = ? ORDER BY orden').all(id)
  .map((s) => ({ ...s, detalle: s.detalle ? JSON.parse(s.detalle) : [] }));

// Fechas del presupuesto, ordenadas. Los presupuestos viejos solo tienen fecha_evento.
export const fechasDe = (p) => (p.fechas ? JSON.parse(p.fechas) : p.fecha_evento ? [p.fecha_evento] : []);

// Los otros días de un evento largo: uno por fecha, parte del principal (sin monto, para no contar la plata dos veces).
// Si ese día ya estaba cargado en la agenda con el mismo nombre, sin monto ni presupuesto, se usa ese.
function sumarDias(db, principalId, fechas, ahora) {
  const principal = db.prepare('SELECT * FROM eventos WHERE id = ?').get(principalId);
  const cubiertas = new Set([principal.fecha, ...db.prepare('SELECT fecha FROM eventos WHERE parte_de = ?').all(principalId).map((e) => e.fecha)]);
  const candidatos = db.prepare(`SELECT e.id, e.tipo FROM eventos e WHERE e.fecha = ? AND e.id != ? AND e.parte_de IS NULL AND e.monto IS NULL AND e.edelweiss = 0
    AND e.estado != 'Cancelado' AND NOT EXISTS (SELECT 1 FROM presupuestos p WHERE p.evento_id = e.id)
    AND NOT EXISTS (SELECT 1 FROM eventos h WHERE h.parte_de = e.id) ORDER BY e.id`);
  const usar = db.prepare("UPDATE eventos SET parte_de = ?, estado = 'Confirmado', actualizado = ? WHERE id = ?");
  const nuevo = db.prepare(`INSERT INTO eventos (fecha, estado, tipo, cliente, lugar, servicio, vehiculo, parte_de, creado, actualizado)
    VALUES (?, 'Confirmado', ?, ?, ?, ?, ?, ?, ?, ?)`);
  for (const f of fechas) {
    if (cubiertas.has(f)) continue;
    const ya = candidatos.all(f, principalId).find((e) => sinTildes(e.tipo).trim() === sinTildes(principal.tipo).trim());
    if (ya) usar.run(principalId, ahora, ya.id);
    else nuevo.run(f, principal.tipo, principal.cliente, principal.lugar, principal.servicio, principal.vehiculo, principalId, ahora, ahora);
    cubiertas.add(f);
  }
}

// Estado que se muestra: Señado y Cobrado salen de los cobros del evento enganchado.
function estadoMostrado(db, p) {
  if (p.estado !== 'Confirmado' || !p.evento_id) return p.estado;
  const cobrado = db.prepare('SELECT coalesce(sum(monto), 0) s FROM cobros WHERE evento_id = ?').get(p.evento_id).s;
  if (cobrado <= 0) return 'Confirmado';
  return cobrado >= totalPresupuesto(serviciosDe(db, p.id), p.descuento) ? 'Cobrado' : 'Señado';
}

// Presupuesto enganchado a un evento, con su total (o null).
export function presupuestoDeEvento(db, eventoId) {
  const p = db.prepare('SELECT id, numero, descuento FROM presupuestos WHERE evento_id = ?').get(eventoId);
  return p ? { id: p.id, numero: p.numero, total: totalPresupuesto(serviciosDe(db, p.id), p.descuento) } : null;
}

export function armarPresupuesto(db, p, { completo = false } = {}) {
  const servicios = serviciosDe(db, p.id);
  const base = {
    id: p.id, numero: p.numero, tipo: p.tipo, cliente: p.cliente, lugar: p.lugar,
    fechaEvento: p.fecha_evento, fechas: fechasDe(p), fechaEmision: p.fecha_emision, descuento: p.descuento,
    total: totalPresupuesto(servicios, p.descuento), estado: estadoMostrado(db, p), eventoId: p.evento_id,
  };
  if (!completo) return base;
  return { ...base, lamina: p.lamina, condiciones: p.condiciones, servicios, llevaLamina: llevaLamina({ lamina: p.lamina, servicios }), ajustes: leerAjustesPresupuestos(db) };
}

function validar(body) {
  const tipo = String(body.tipo ?? '').trim();
  if (!tipo) return { error: 'Falta el tipo de evento' };
  const texto = (v) => (v == null ? null : String(v).trim() || null);
  let fechas;
  if (Array.isArray(body.fechas)) {
    const sueltas = body.fechas.filter((f) => f != null && f !== '');
    if (sueltas.some((f) => !esFechaValida(f))) return { error: 'Hay una fecha que no es válida' };
    fechas = [...new Set(sueltas)].sort();
  } else {
    if (body.fecha_evento && !esFechaValida(body.fecha_evento)) return { error: 'La fecha del evento no es válida' };
    fechas = body.fecha_evento ? [body.fecha_evento] : [];
  }
  const fechaEvento = fechas[0] ?? null;
  const fechaEmision = body.fecha_emision || hoyAR();
  if (!esFechaValida(fechaEmision)) return { error: 'La fecha de emisión no es válida' };
  const descuento = body.descuento == null || body.descuento === '' ? 0 : Number(body.descuento);
  if (!Number.isInteger(descuento) || descuento < 0) return { error: 'El descuento tiene que ser un número entero, sin centavos' };
  const servicios = [];
  for (const s of Array.isArray(body.servicios) ? body.servicios : []) {
    const descripcion = String(s?.descripcion ?? '').trim();
    const monto = Number(s?.monto);
    if (!descripcion) return { error: 'Cada servicio necesita una descripción' };
    if (!Number.isInteger(monto) || monto < 0) return { error: `El monto de "${descripcion}" no es válido` };
    // Sin la clave detalle (una pantalla vieja en caché) queda en null: al editar se conserva el detalle guardado.
    if (s.detalle === undefined) { servicios.push({ descripcion, monto, detalle: null }); continue; }
    const detalle = s.detalle ?? [];
    if (!Array.isArray(detalle) || detalle.some((d) => typeof d !== 'string')) return { error: `El detalle de "${descripcion}" no es válido` };
    servicios.push({ descripcion, monto, detalle: detalle.map((d) => d.trim()).filter(Boolean) });
  }
  const lamina = ['auto', 'si', 'no'].includes(body.lamina) ? body.lamina : 'auto';
  // Condiciones: si no se eligen, las de la municipalidad cuando el cliente lo dice.
  let condiciones = body.condiciones;
  if (condiciones == null || condiciones === '') condiciones = sinTildes(body.cliente ?? '').includes('municipalidad') ? 'municipalidad' : 'generales';
  if (!['generales', 'municipalidad'].includes(condiciones)) return { error: 'Las condiciones no son válidas' };
  return { datos: { tipo, cliente: texto(body.cliente), lugar: texto(body.lugar), fecha_evento: fechaEvento, fechas: fechas.length ? JSON.stringify(fechas) : null, fecha_emision: fechaEmision, descuento, lamina, condiciones }, servicios };
}

function guardarServicios(db, id, servicios) {
  // Lo que vino sin detalle (null) toma el detalle guardado del servicio con la misma descripción.
  const antes = serviciosDe(db, id);
  for (const s of servicios) {
    if (s.detalle != null) continue;
    const i = antes.findIndex((a) => a.descripcion === s.descripcion);
    s.detalle = i >= 0 ? antes.splice(i, 1)[0].detalle : [];
  }
  db.prepare('DELETE FROM presupuesto_servicios WHERE presupuesto_id = ?').run(id);
  const ins = db.prepare('INSERT INTO presupuesto_servicios (presupuesto_id, orden, descripcion, monto, detalle) VALUES (?, ?, ?, ?, ?)');
  servicios.forEach((s, i) => ins.run(id, i, s.descripcion, s.monto, s.detalle?.length ? JSON.stringify(s.detalle) : null));
}

export function crearPresupuesto(db, datos, servicios) {
  return db.transaction(() => {
    const aj = leerAjustesPresupuestos(db);
    const usado = db.prepare('SELECT max(numero) m FROM presupuestos').get().m ?? 0;
    const numero = Math.max(aj.proximoNumero, usado + 1);
    const ahora = new Date().toISOString();
    const info = db.prepare(`INSERT INTO presupuestos (numero, tipo, cliente, lugar, fecha_evento, fechas, fecha_emision, descuento, lamina, condiciones, creado, actualizado)
      VALUES (@numero, @tipo, @cliente, @lugar, @fecha_evento, @fechas, @fecha_emision, @descuento, @lamina, @condiciones, @ahora, @ahora)`).run({ fechas: null, condiciones: 'generales', ...datos, numero, ahora });
    const id = Number(info.lastInsertRowid);
    guardarServicios(db, id, servicios);
    guardarAjustes(db, { ...aj, proximoNumero: numero + 1 });
    return { id, numero };
  })();
}

export function rutasPresupuestos() {
  const r = Router();
  const leer = (req, res) => {
    const p = req.app.locals.db.prepare('SELECT * FROM presupuestos WHERE id = ?').get(Number(req.params.id));
    if (!p) res.status(404).json({ error: 'No existe ese presupuesto' });
    return p;
  };

  r.get('/ajustes/presupuestos', requiereAdmin, (req, res) => res.json(leerAjustesPresupuestos(req.app.locals.db)));

  r.put('/ajustes/presupuestos', requiereAdmin, (req, res) => {
    const db = req.app.locals.db;
    const actual = leerAjustesPresupuestos(db);
    const b = req.body ?? {};
    if (b.proximoNumero !== undefined && (!Number.isInteger(Number(b.proximoNumero)) || Number(b.proximoNumero) < 1)) {
      return res.status(400).json({ error: 'El próximo número tiene que ser un entero mayor que 0' });
    }
    const limpio = (o, campos) => Object.fromEntries(campos.map((c) => [c, String(o?.[c] ?? '').trim()]));
    guardarAjustes(db, {
      proximoNumero: b.proximoNumero !== undefined ? Number(b.proximoNumero) : actual.proximoNumero,
      contacto: b.contacto ? limpio(b.contacto, ['matias', 'lucas', 'instagram']) : actual.contacto,
      condiciones: b.condiciones ? limpio(b.condiciones, ['vigencia', 'reserva', 'cancelacion', 'formasPago']) : actual.condiciones,
      condicionesMuni: b.condicionesMuni ? limpio(b.condicionesMuni, ['vigencia', 'reserva', 'cancelacion', 'formasPago']) : actual.condicionesMuni,
      lamina: b.lamina ? { titulo: String(b.lamina.titulo ?? '').trim(), items: (Array.isArray(b.lamina.items) ? b.lamina.items : []).map((i) => String(i).trim()).filter(Boolean) } : actual.lamina,
    });
    res.status(204).end();
  });

  r.get('/presupuestos', requiereAdmin, (req, res) => {
    const db = req.app.locals.db;
    const q = String(req.query.q ?? '').trim();
    const filas = q
      ? db.prepare(`SELECT * FROM presupuestos WHERE cliente LIKE @l OR tipo LIKE @l OR printf('%05d', numero) LIKE @l ORDER BY numero DESC`).all({ l: `%${q}%` })
      : db.prepare('SELECT * FROM presupuestos ORDER BY numero DESC').all();
    res.json(filas.map((p) => armarPresupuesto(db, p)));
  });

  r.get('/presupuestos/:id', requiereAdmin, (req, res) => {
    const p = leer(req, res);
    if (p) res.json(armarPresupuesto(req.app.locals.db, p, { completo: true }));
  });

  r.post('/presupuestos', requiereAdmin, (req, res) => {
    const { error, datos, servicios } = validar(req.body ?? {});
    if (error) return res.status(400).json({ error });
    res.status(201).json(crearPresupuesto(req.app.locals.db, datos, servicios));
  });

  r.put('/presupuestos/:id', requiereAdmin, (req, res) => {
    const db = req.app.locals.db;
    const p = leer(req, res);
    if (!p) return;
    const { error, datos, servicios } = validar(req.body ?? {});
    if (error) return res.status(400).json({ error });
    db.transaction(() => {
      db.prepare(`UPDATE presupuestos SET tipo = @tipo, cliente = @cliente, lugar = @lugar, fecha_evento = @fecha_evento, fechas = @fechas,
        fecha_emision = @fecha_emision, descuento = @descuento, lamina = @lamina, condiciones = @condiciones, actualizado = @ahora WHERE id = @id`)
        .run({ ...datos, id: p.id, ahora: new Date().toISOString() });
      guardarServicios(db, p.id, servicios);
      if (p.evento_id) {
        db.prepare('UPDATE eventos SET monto = ?, actualizado = ? WHERE id = ?')
          .run(totalPresupuesto(servicios, datos.descuento), new Date().toISOString(), p.evento_id);
        // Un día agregado a un presupuesto ya confirmado va directo a la agenda.
        if (p.estado !== 'Cancelado') sumarDias(db, p.evento_id, JSON.parse(datos.fechas ?? '[]'), new Date().toISOString());
      }
    })();
    res.status(204).end();
  });

  r.post('/presupuestos/:id/confirmar', requiereAdmin, (req, res) => {
    const db = req.app.locals.db;
    const p = leer(req, res);
    if (!p) return;
    if (p.estado === 'Cancelado') return res.status(409).json({ error: 'El presupuesto está cancelado' });
    const total = totalPresupuesto(serviciosDe(db, p.id), p.descuento);
    const ahora = new Date().toISOString();
    let eventoId = req.body?.evento_id == null || req.body.evento_id === '' ? null : Number(req.body.evento_id);
    if (eventoId != null) {
      const destino = db.prepare('SELECT parte_de, edelweiss FROM eventos WHERE id = ?').get(eventoId);
      if (!destino) return res.status(404).json({ error: 'No existe ese evento' });
      if (destino.edelweiss) return res.status(409).json({ error: 'Ese evento es del salón Edelweiss, no de Tesoro' });
      if (destino.parte_de != null) return res.status(409).json({ error: 'Ese evento es un día de otro evento: elegí el día principal o creá uno nuevo' });
      const otro = db.prepare('SELECT numero FROM presupuestos WHERE evento_id = ? AND id != ?').get(eventoId, p.id);
      if (otro) return res.status(409).json({ error: `Ese evento ya tiene el presupuesto ${String(otro.numero).padStart(5, '0')}` });
    } else if (p.evento_id) {
      eventoId = p.evento_id;
    } else if (!p.fecha_evento) {
      return res.status(400).json({ error: 'El presupuesto no tiene fecha del evento' });
    }
    db.transaction(() => {
      if (eventoId == null) {
        const servicio = serviciosDe(db, p.id).map((s) => s.descripcion).join(', ') || null;
        eventoId = Number(db.prepare(`INSERT INTO eventos (fecha, estado, tipo, cliente, lugar, servicio, monto, creado, actualizado)
          VALUES (?, 'Confirmado', ?, ?, ?, ?, ?, ?, ?)`).run(p.fecha_evento, p.tipo, p.cliente, p.lugar, servicio, total, ahora, ahora).lastInsertRowid);
      } else {
        db.prepare("UPDATE eventos SET estado = 'Confirmado', monto = ?, actualizado = ? WHERE id = ?").run(total, ahora, eventoId);
      }
      db.prepare("UPDATE presupuestos SET estado = 'Confirmado', evento_id = ?, actualizado = ? WHERE id = ?").run(eventoId, ahora, p.id);
      sumarDias(db, eventoId, fechasDe(p), ahora);
    })();
    res.json({ eventoId });
  });

  r.post('/presupuestos/:id/cancelar', requiereAdmin, (req, res) => {
    const db = req.app.locals.db;
    const p = leer(req, res);
    if (!p) return;
    const ahora = new Date().toISOString();
    db.transaction(() => {
      db.prepare("UPDATE presupuestos SET estado = 'Cancelado', actualizado = ? WHERE id = ?").run(ahora, p.id);
      if (p.evento_id) db.prepare("UPDATE eventos SET estado = 'Cancelado', actualizado = ? WHERE id = ? OR parte_de = ?").run(ahora, p.evento_id, p.evento_id);
    })();
    res.json(armarPresupuesto(db, db.prepare('SELECT * FROM presupuestos WHERE id = ?').get(p.id)));
  });

  r.post('/presupuestos/:id/duplicar', requiereAdmin, (req, res) => {
    const db = req.app.locals.db;
    const p = leer(req, res);
    if (!p) return;
    const { tipo, cliente, lugar, fecha_evento, fechas, descuento, lamina, condiciones } = p;
    res.status(201).json(crearPresupuesto(db, { tipo, cliente, lugar, fecha_evento, fechas, fecha_emision: hoyAR(), descuento, lamina, condiciones }, serviciosDe(db, p.id)));
  });

  r.delete('/presupuestos/:id', requiereAdmin, (req, res) => {
    const p = leer(req, res);
    if (!p) return;
    if (p.estado === 'Confirmado') return res.status(409).json({ error: 'Un presupuesto confirmado no se borra: cancelalo' });
    req.app.locals.db.prepare('DELETE FROM presupuestos WHERE id = ?').run(p.id);
    res.status(204).end();
  });

  return r;
}
