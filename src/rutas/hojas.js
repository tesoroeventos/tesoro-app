// Hoja de ruta de cada evento y los catálogos que usa (tipos de luces, equipos, vehículos).
import { Router } from 'express';
import { requiereEquipo, requiereAdmin } from '../auth.js';
import { armarEvento } from './eventos.js';
import { frenarHistoria } from '../historia.js';
import { hojaVacia, normalizarHoja, diffHojas, CATEGORIAS } from '../../public/hoja/comun.js';

const esSocio = (req) => req.sesion?.rol === 'admin';
const ahora = () => new Date().toISOString();
const COLOR = /^#[0-9a-fA-F]{6}$/;

/* ---------- catálogos ---------- */
const CATALOGOS = {
  luces: {
    tabla: 'tipos_luz', campos: ['nombre', 'sigla', 'color'], orden: 'nombre COLLATE NOCASE',
    validar: (b) => {
      const nombre = String(b.nombre ?? '').trim();
      const sigla = String(b.sigla ?? '').trim().slice(0, 2);
      if (!nombre) return { error: 'Falta el nombre' };
      if (!COLOR.test(b.color ?? '')) return { error: 'El color no es válido' };
      return { datos: { nombre, sigla: sigla || nombre[0].toUpperCase(), color: b.color } };
    },
  },
  equipos: {
    tabla: 'catalogo_equipos', campos: ['categoria', 'nombre'], orden: 'nombre COLLATE NOCASE',
    validar: (b) => {
      const nombre = String(b.nombre ?? '').trim();
      if (!nombre) return { error: 'Falta el nombre' };
      if (!CATEGORIAS.includes(b.categoria)) return { error: 'La categoría no es válida' };
      return { datos: { categoria: b.categoria, nombre } };
    },
  },
  vehiculos: {
    tabla: 'vehiculos', campos: ['nombre', 'patente', 'notas'], orden: 'nombre COLLATE NOCASE',
    validar: (b) => {
      const nombre = String(b.nombre ?? '').trim();
      if (!nombre) return { error: 'Falta el nombre' };
      return { datos: { nombre, patente: String(b.patente ?? '').trim().toUpperCase(), notas: String(b.notas ?? '').trim() } };
    },
  },
};

// Los catálogos que dibuja una hoja: los activos más los dados de baja que la hoja todavía usa.
function catalogosDeHoja(db, hoja, { soloUsados = false } = {}) {
  const usadosLuz = new Set(hoja.estructuras.flatMap((e) => e.fx.map((f) => f.lib)).filter((x) => x != null));
  const usadosVeh = new Set(hoja.vehiculos.map((v) => v.vid).filter((x) => x != null));
  const filtrar = (filas, usados) => filas.filter((f) => usados.has(f.id) || (!soloUsados && f.activo));
  const limpiar = (f) => { const { activo, ...resto } = f; return resto; };
  return {
    luces: filtrar(db.prepare('SELECT id, nombre, sigla, color, activo FROM tipos_luz ORDER BY nombre COLLATE NOCASE').all(), usadosLuz).map(limpiar),
    vehiculos: filtrar(db.prepare('SELECT id, nombre, patente, notas, activo FROM vehiculos ORDER BY nombre COLLATE NOCASE').all(), usadosVeh).map(limpiar),
  };
}

const leerHoja = (db, eventoId) => db.prepare('SELECT * FROM hojas_ruta WHERE evento_id = ?').get(eventoId);

export function rutasHojas() {
  const r = Router();

  // Sin hoja de ruta propia: 404 claro. Con evento inexistente, también 404.
  const conEvento = (req, res) => {
    const db = req.app.locals.db;
    const fila = db.prepare('SELECT * FROM eventos WHERE id = ?').get(Number(req.params.id));
    if (!fila) { res.status(404).json({ error: 'No existe ese evento' }); return null; }
    return fila;
  };
  const sinHoja = (res) => res.status(404).json({ error: 'Este evento no tiene hoja de ruta' });
  const cambiosDe = (db, id) => db.prepare('SELECT fecha, texto FROM hoja_cambios WHERE evento_id = ? ORDER BY id DESC LIMIT 15').all(id);

  r.get('/eventos/:id/hoja', requiereEquipo, (req, res) => {
    const db = req.app.locals.db;
    const ev = conEvento(req, res);
    if (!ev) return;
    const h = leerHoja(db, ev.id);
    const evento = armarEvento(db, ev, esSocio(req) && req.query.como !== 'equipo');
    // ?como=equipo: el socio ve exactamente lo que ve el equipo (la versión publicada).
    if (!esSocio(req) || req.query.como === 'equipo') {
      if (!h?.publicada) return sinHoja(res);
      const pub = JSON.parse(h.publicada);
      return res.json({ hoja: pub.hoja, catalogos: pub.catalogos, versionPub: h.version_pub, publicadaEn: h.publicada_en, cambios: cambiosDe(db, ev.id), evento });
    }
    if (!h) return sinHoja(res);
    const borrador = JSON.parse(h.borrador);
    const catalogos = catalogosDeHoja(db, borrador);
    const pub = h.publicada ? JSON.parse(h.publicada) : null;
    res.json({
      borrador, version: h.version, publicada: !!pub, versionPub: h.version_pub, publicadaEn: h.publicada_en,
      hayCambios: pub ? JSON.stringify(pub.hoja) !== JSON.stringify(borrador) : true,
      cambios: cambiosDe(db, ev.id), catalogos, evento,
    });
  });

  r.post('/eventos/:id/hoja', requiereAdmin, frenarHistoria, (req, res) => {
    const db = req.app.locals.db;
    const ev = conEvento(req, res);
    if (!ev) return;
    if (leerHoja(db, ev.id)) return res.status(409).json({ error: 'Este evento ya tiene hoja de ruta' });
    db.prepare('INSERT INTO hojas_ruta (evento_id, borrador, version, actualizado) VALUES (?, ?, 1, ?)').run(ev.id, JSON.stringify(hojaVacia()), ahora());
    res.status(201).json({ version: 1 });
  });

  r.put('/eventos/:id/hoja', requiereAdmin, (req, res) => {
    const db = req.app.locals.db;
    const ev = conEvento(req, res);
    if (!ev) return;
    const { contenido, version } = req.body ?? {};
    if (!contenido || typeof contenido !== 'object' || !Number.isInteger(version)) return res.status(400).json({ error: 'Faltan los datos de la hoja' });
    const hoja = normalizarHoja(contenido);
    const resultado = db.transaction(() => {
      const h = leerHoja(db, ev.id);
      if (!h) return { status: 404 };
      if (h.version !== version) return { status: 409, h };
      db.prepare('UPDATE hojas_ruta SET borrador = ?, version = version + 1, actualizado = ? WHERE evento_id = ?').run(JSON.stringify(hoja), ahora(), ev.id);
      return { status: 200, version: h.version + 1 };
    })();
    if (resultado.status === 404) return sinHoja(res);
    if (resultado.status === 409) {
      return res.status(409).json({ error: 'La hoja cambió mientras la editabas', version: resultado.h.version, contenido: JSON.parse(resultado.h.borrador) });
    }
    res.json({ version: resultado.version });
  });

  r.post('/eventos/:id/hoja/publicar', requiereAdmin, (req, res) => {
    const db = req.app.locals.db;
    const ev = conEvento(req, res);
    if (!ev) return;
    const salida = db.transaction(() => {
      const h = leerHoja(db, ev.id);
      if (!h) return null;
      const borrador = JSON.parse(h.borrador);
      const catalogos = catalogosDeHoja(db, borrador, { soloUsados: true });
      const anterior = h.publicada ? JSON.parse(h.publicada) : null;
      // Si hay que publicar lo decide la hoja entera; el resumen es solo para "Últimos cambios".
      if (anterior && JSON.stringify(anterior.hoja) === JSON.stringify(borrador)) return { versionPub: h.version_pub, cambios: [] };
      let cambios = ['Hoja de ruta publicada'];
      if (anterior) {
        cambios = diffHojas(anterior.hoja, borrador, { luces: [...anterior.catalogos.luces, ...catalogos.luces], vehiculos: [...anterior.catalogos.vehiculos, ...catalogos.vehiculos] });
        if (!cambios.length) cambios = ['Otros cambios en la hoja'];
      }
      const fecha = ahora();
      db.prepare('UPDATE hojas_ruta SET publicada = ?, version_pub = version_pub + 1, publicada_en = ? WHERE evento_id = ?')
        .run(JSON.stringify({ hoja: borrador, catalogos }), fecha, ev.id);
      const anotar = db.prepare('INSERT INTO hoja_cambios (evento_id, fecha, texto) VALUES (?, ?, ?)');
      // Se anotan al revés para que, ordenados del más nuevo al más viejo, queden en el orden del resumen.
      [...cambios].reverse().forEach((t) => anotar.run(ev.id, fecha, t));
      return { versionPub: h.version_pub + 1, cambios };
    })();
    if (!salida) return sinHoja(res);
    res.json(salida);
  });

  r.post('/eventos/:id/hoja/despublicar', requiereAdmin, (req, res) => {
    const db = req.app.locals.db;
    const ev = conEvento(req, res);
    if (!ev) return;
    const n = db.prepare('UPDATE hojas_ruta SET publicada = NULL, publicada_en = NULL WHERE evento_id = ?').run(ev.id).changes;
    if (!n) return sinHoja(res);
    res.status(204).end();
  });

  r.delete('/eventos/:id/hoja', requiereAdmin, (req, res) => {
    const db = req.app.locals.db;
    const ev = conEvento(req, res);
    if (!ev) return;
    db.transaction(() => {
      db.prepare('DELETE FROM hoja_cambios WHERE evento_id = ?').run(ev.id);
      db.prepare('DELETE FROM hojas_ruta WHERE evento_id = ?').run(ev.id);
    })();
    res.status(204).end();
  });

  r.post('/eventos/:id/hoja/duplicar', requiereAdmin, (req, res) => {
    const db = req.app.locals.db;
    const ev = conEvento(req, res);
    if (!ev) return;
    const h = leerHoja(db, ev.id);
    if (!h) return sinHoja(res);
    const destino = Number(req.body?.destino);
    if (!db.prepare('SELECT 1 FROM eventos WHERE id = ?').get(destino)) return res.status(404).json({ error: 'No existe el evento de destino' });
    if (leerHoja(db, destino)) return res.status(409).json({ error: 'Ese evento ya tiene hoja de ruta' });
    db.prepare('INSERT INTO hojas_ruta (evento_id, borrador, version, actualizado) VALUES (?, ?, 1, ?)').run(destino, h.borrador, ahora());
    res.status(201).json({ eventoId: destino });
  });

  /* ---------- catálogos ---------- */
  const catalogo = (req, res) => {
    const c = CATALOGOS[req.params.tipo];
    if (!c) res.status(404).json({ error: 'No existe ese catálogo' });
    return c;
  };

  r.get('/catalogos/:tipo', requiereAdmin, (req, res) => {
    const c = catalogo(req, res);
    if (!c) return;
    res.json(req.app.locals.db.prepare(`SELECT id, ${c.campos.join(', ')} FROM ${c.tabla} WHERE activo = 1 ORDER BY ${c.orden}`).all());
  });

  r.post('/catalogos/:tipo', requiereAdmin, (req, res) => {
    const c = catalogo(req, res);
    if (!c) return;
    const { error, datos } = c.validar(req.body ?? {});
    if (error) return res.status(400).json({ error });
    const info = req.app.locals.db.prepare(`INSERT INTO ${c.tabla} (${c.campos.join(', ')}) VALUES (${c.campos.map((k) => `@${k}`).join(', ')})`).run(datos);
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  });

  r.put('/catalogos/:tipo/:id', requiereAdmin, (req, res) => {
    const c = catalogo(req, res);
    if (!c) return;
    const { error, datos } = c.validar(req.body ?? {});
    if (error) return res.status(400).json({ error });
    const n = req.app.locals.db.prepare(`UPDATE ${c.tabla} SET ${c.campos.map((k) => `${k} = @${k}`).join(', ')} WHERE id = @id AND activo = 1`)
      .run({ ...datos, id: Number(req.params.id) }).changes;
    if (!n) return res.status(404).json({ error: 'No existe' });
    res.status(204).end();
  });

  r.delete('/catalogos/:tipo/:id', requiereAdmin, (req, res) => {
    const c = catalogo(req, res);
    if (!c) return;
    req.app.locals.db.prepare(`UPDATE ${c.tabla} SET activo = 0 WHERE id = ?`).run(Number(req.params.id));
    res.status(204).end();
  });

  return r;
}
