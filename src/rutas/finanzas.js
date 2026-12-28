import { Router } from 'express';
import { requiereAdmin } from '../auth.js';
import { hoyAR, esFechaValida } from '../fechas.js';
import { presupuestoDeEvento } from './presupuestos.js';
import { frenarHistoria, NO_SE_CAMBIA } from '../historia.js';
import { devoluciones, devolver, faltaCobrar, CATEGORIAS_GENERALES, gastosGeneralesMes, leerFinanzasDesde, cuentaEvento, eventosEnFinanzas, paraCargarPagos, deudas, pagarDeuda, resumenMes } from '../finanzas.js';

const mesDe = (q) => (/^\d{4}-\d{2}$/.test(String(q ?? '')) ? q : hoyAR().slice(0, 7));
const montoValido = (v) => v === null || (Number.isInteger(v) && v >= 0);

// Los eventos del salón Edelweiss no son de Tesoro: no llevan monto ni cobros.
function frenarEdelweiss(req, res, next) {
  if (req.app.locals.db.prepare('SELECT edelweiss FROM eventos WHERE id = ?').get(Number(req.params.id))?.edelweiss) {
    return res.status(409).json({ error: 'Ese evento es del salón Edelweiss, no de Tesoro' });
  }
  next();
}

export function rutasFinanzas() {
  const r = Router();
  const db = (req) => req.app.locals.db;

  r.get('/ajustes/finanzas', requiereAdmin, (req, res) => res.json({ desde: leerFinanzasDesde(db(req)) }));
  r.put('/ajustes/finanzas', requiereAdmin, (req, res) => {
    const v = req.body?.desde || null;
    if (v != null && !esFechaValida(v)) return res.status(400).json({ error: 'La fecha no es válida' });
    if (v == null) db(req).prepare("DELETE FROM ajustes WHERE clave = 'finanzas_desde'").run();
    else db(req).prepare("INSERT INTO ajustes (clave, valor) VALUES ('finanzas_desde', ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor").run(v);
    res.status(204).end();
  });

  // Gastos generales del mes.
  const gastoGeneral = (req) => {
    const b = req.body ?? {};
    if (!esFechaValida(b.fecha)) return { error: 'La fecha no es válida' };
    if (typeof b.concepto !== 'string' || !b.concepto.trim()) return { error: 'Falta el concepto' };
    if (!CATEGORIAS_GENERALES.includes(b.categoria)) return { error: 'La categoría no es válida' };
    if (!Number.isInteger(b.monto) || b.monto < 0) return { error: 'El monto no es válido' };
    const pagadoPor = b.pagado_por ?? null;
    if (pagadoPor != null && !db(req).prepare('SELECT 1 FROM personas WHERE id = ? AND es_socio = 1').get(pagadoPor)) return { error: 'Lo tiene que haber pagado un socio o la caja' };
    const nota = typeof b.nota === 'string' && b.nota.trim() ? b.nota.trim() : null;
    return { fila: [b.fecha, b.concepto.trim(), b.categoria, b.monto, pagadoPor, nota] };
  };
  r.get('/finanzas/gastos-generales', requiereAdmin, (req, res) => {
    if (!/^\d{4}-\d{2}$/.test(String(req.query.mes ?? ''))) return res.status(400).json({ error: 'Falta el mes' });
    res.json(gastosGeneralesMes(db(req), req.query.mes));
  });
  r.post('/finanzas/gastos-generales', requiereAdmin, (req, res) => {
    const g = gastoGeneral(req);
    if (g.error) return res.status(400).json({ error: g.error });
    const id = db(req).prepare('INSERT INTO gastos_generales (fecha, concepto, categoria, monto, pagado_por, nota, creado) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(...g.fila, new Date().toISOString()).lastInsertRowid;
    res.status(201).json({ id: Number(id) });
  });
  const frenarGeneralDeHistoria = (req, res, next) => {
    const g = db(req).prepare('SELECT origen FROM gastos_generales WHERE id = ?').get(Number(req.params.id));
    if (g?.origen === 'finanzas-2026') return res.status(409).json({ error: NO_SE_CAMBIA });
    next();
  };
  r.put('/finanzas/gastos-generales/:id', requiereAdmin, frenarGeneralDeHistoria, (req, res) => {
    const g = gastoGeneral(req);
    if (g.error) return res.status(400).json({ error: g.error });
    // Si cambia quién lo pagó, vuelve a quedar a devolver.
    const r2 = db(req).prepare(`UPDATE gastos_generales SET devuelto_en = CASE WHEN pagado_por IS ? THEN devuelto_en ELSE NULL END,
      fecha = ?, concepto = ?, categoria = ?, monto = ?, pagado_por = ?, nota = ? WHERE id = ?`).run(g.fila[4], ...g.fila, Number(req.params.id));
    if (!r2.changes) return res.status(404).json({ error: 'Ese gasto no existe' });
    res.status(204).end();
  });
  r.delete('/finanzas/gastos-generales/:id', requiereAdmin, frenarGeneralDeHistoria, (req, res) => {
    const r2 = db(req).prepare('DELETE FROM gastos_generales WHERE id = ?').run(Number(req.params.id));
    if (!r2.changes) return res.status(404).json({ error: 'Ese gasto no existe' });
    res.status(204).end();
  });

  r.get('/finanzas/devoluciones', requiereAdmin, (req, res) => res.json(devoluciones(db(req), hoyAR())));
  r.post('/finanzas/devoluciones/:personaId/devolver', requiereAdmin, (req, res) => res.json(devolver(db(req), Number(req.params.personaId), hoyAR())));
  r.get('/finanzas/falta-cobrar', requiereAdmin, (req, res) => res.json(faltaCobrar(db(req), hoyAR())));
  r.get('/finanzas/resumen', requiereAdmin, (req, res) => res.json(resumenMes(db(req), mesDe(req.query.mes), hoyAR())));
  r.get('/finanzas/eventos', requiereAdmin, (req, res) => res.json(eventosEnFinanzas(db(req), mesDe(req.query.mes), hoyAR())));
  r.get('/finanzas/para-cargar', requiereAdmin, (req, res) => res.json(paraCargarPagos(db(req), hoyAR())));
  r.get('/finanzas/deudas', requiereAdmin, (req, res) => res.json(deudas(db(req), hoyAR())));
  r.post('/finanzas/deudas/:personaId/pagar', requiereAdmin, (req, res) => res.json(pagarDeuda(db(req), Number(req.params.personaId), hoyAR())));

  r.get('/finanzas/eventos/:id', requiereAdmin, (req, res) => {
    const c = cuentaEvento(db(req), Number(req.params.id));
    if (!c) return res.status(404).json({ error: 'No existe ese evento' });
    const pr = presupuestoDeEvento(db(req), c.eventoId);
    res.json({ ...c, presupuesto: pr ? { id: pr.id, numero: pr.numero } : null });
  });

  r.put('/finanzas/eventos/:id/montos', requiereAdmin, frenarHistoria, (req, res) => {
    const d = db(req);
    const id = Number(req.params.id);
    if (!d.prepare('SELECT 1 FROM eventos WHERE id = ?').get(id)) return res.status(404).json({ error: 'No existe ese evento' });
    const montos = Array.isArray(req.body?.montos) ? req.body.montos : [];
    for (const m of montos) {
      const a = d.prepare(`SELECT a.pagado_en, p.es_socio, p.nombre FROM asignaciones a JOIN personas p ON p.id = a.persona_id
        WHERE a.evento_id = ? AND a.persona_id = ?`).get(id, Number(m.persona_id));
      if (!a || a.es_socio) return res.status(400).json({ error: 'Esa persona no está en el evento' });
      const v = m.monto === '' || m.monto == null ? null : Number(m.monto);
      if (!montoValido(v)) return res.status(400).json({ error: `El monto de ${a.nombre} no es válido` });
      if (a.pagado_en) return res.status(409).json({ error: `A ${a.nombre} ya se le pagó este evento` });
    }
    const upd = d.prepare('UPDATE asignaciones SET monto = ? WHERE evento_id = ? AND persona_id = ?');
    d.transaction(() => { for (const m of montos) upd.run(m.monto === '' || m.monto == null ? null : Number(m.monto), id, Number(m.persona_id)); })();
    res.status(204).end();
  });

  r.put('/finanzas/eventos/:id/monto', requiereAdmin, frenarHistoria, frenarEdelweiss, (req, res) => {
    const d = db(req);
    const id = Number(req.params.id);
    if (!d.prepare('SELECT 1 FROM eventos WHERE id = ?').get(id)) return res.status(404).json({ error: 'No existe ese evento' });
    if (presupuestoDeEvento(d, id)) return res.status(409).json({ error: 'El monto lo pone el presupuesto' });
    if (d.prepare('SELECT parte_de FROM eventos WHERE id = ?').get(id).parte_de != null) return res.status(400).json({ error: 'El monto de un evento de varios días va en el día principal' });
    const v = req.body?.monto === '' || req.body?.monto == null ? null : Number(req.body.monto);
    if (!montoValido(v)) return res.status(400).json({ error: 'El monto tiene que ser un número entero, sin centavos' });
    d.prepare('UPDATE eventos SET monto = ?, actualizado = ? WHERE id = ?').run(v, new Date().toISOString(), id);
    res.status(204).end();
  });

  r.post('/finanzas/eventos/:id/cobros', requiereAdmin, frenarEdelweiss, (req, res) => {
    const d = db(req);
    const id = Number(req.params.id);
    if (!d.prepare('SELECT 1 FROM eventos WHERE id = ?').get(id)) return res.status(404).json({ error: 'No existe ese evento' });
    const { fecha, nota } = req.body ?? {};
    const monto = Number(req.body?.monto);
    if (!esFechaValida(fecha)) return res.status(400).json({ error: 'La fecha del cobro no es válida' });
    if (!Number.isInteger(monto) || monto <= 0) return res.status(400).json({ error: 'El cobro tiene que ser un número entero mayor que 0' });
    const info = d.prepare('INSERT INTO cobros (evento_id, fecha, monto, nota, creado) VALUES (?, ?, ?, ?, ?)')
      .run(id, fecha, monto, nota ? String(nota).trim() : null, new Date().toISOString());
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  });

  r.delete('/finanzas/cobros/:id', requiereAdmin, (req, res) => {
    const info = db(req).prepare('DELETE FROM cobros WHERE id = ?').run(Number(req.params.id));
    if (!info.changes) return res.status(404).json({ error: 'No existe ese cobro' });
    res.status(204).end();
  });

  return r;
}
