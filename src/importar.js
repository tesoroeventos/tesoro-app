// Carga de paquetes preparados desde las planillas (etapa 5).
// Un paquete trae eventos (con personal, cobros y gastos) y gastos generales de un origen.
// Volver a cargar un origen reemplaza lo cargado antes con ese origen.
import { join } from 'node:path';
import { rmSync } from 'node:fs';
import { esFechaValida } from './fechas.js';
import { CATEGORIAS_GENERALES } from './finanzas.js';

export const ORIGENES = ['agenda-2026', 'finanzas-2026'];
const ESTADOS = ['Confirmado', 'Pendiente', 'Tentativo', 'Cancelado'];
const NOTA_PLANILLA = 'De la planilla';
const esDeLaPlanilla = `coalesce(nota, '') LIKE '${NOTA_PLANILLA}%'`;
export const normalizar = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
const montoValido = (v, { positivo = false } = {}) => Number.isInteger(v) && (positivo ? v > 0 : v >= 0);
const textoValido = (v) => typeof v === 'string' && v.trim().length > 0;
const lista = (v) => (v === undefined ? [] : v);

export function validarPaquete(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return { error: 'El archivo no tiene el formato de un paquete de datos' };
  if (p.version !== 1) return { error: 'El archivo es de otra versión' };
  if (!ORIGENES.includes(p.origen)) return { error: 'El archivo no dice de qué planilla viene' };
  if (p.finanzasDesde != null && !esFechaValida(p.finanzasDesde)) return { error: 'La fecha de "Finanzas desde" no es válida' };
  if (!Array.isArray(p.eventos) || !Array.isArray(lista(p.gastosGenerales))) return { error: 'Faltan los eventos del archivo' };
  for (const [i, e] of p.eventos.entries()) {
    const quien = `Evento ${i + 1} (${e?.tipo ?? 'sin nombre'})`;
    const mal = (m) => ({ error: `${quien}: ${m}` });
    if (!e || typeof e !== 'object') return mal('no se puede leer');
    if (!esFechaValida(e.fecha)) return mal('la fecha no es válida');
    if (!ESTADOS.includes(e.estado)) return mal('el estado no es válido');
    if (!textoValido(e.tipo)) return mal('falta el nombre del evento');
    if (e.monto != null && !montoValido(e.monto)) return mal('el monto no es válido');
    for (const x of ['personal', 'cobros', 'gastos']) if (!Array.isArray(lista(e[x]))) return mal(`la lista de ${x} no es válida`);
    for (const g of lista(e.personal)) {
      if (!textoValido(g?.nombre)) return mal('hay una persona sin nombre');
      if (g.monto != null && !montoValido(g.monto)) return mal(`el monto de ${g.nombre} no es válido`);
      if (g.pagadoEn != null && !esFechaValida(g.pagadoEn)) return mal(`la fecha de pago de ${g.nombre} no es válida`);
    }
    for (const c of lista(e.cobros)) if (!esFechaValida(c?.fecha) || !montoValido(c?.monto, { positivo: true })) return mal('hay un cobro mal cargado');
    for (const g of lista(e.gastos)) if (!textoValido(g?.concepto) || !montoValido(g?.monto)) return mal('hay un gasto mal cargado');
  }
  for (const [i, g] of lista(p.gastosGenerales).entries()) {
    const mal = (m) => ({ error: `Gasto general ${i + 1} (${g?.concepto ?? 'sin concepto'}): ${m}` });
    if (!g || !esFechaValida(g.fecha)) return mal('la fecha no es válida');
    if (!textoValido(g.concepto)) return mal('falta el concepto');
    if (!CATEGORIAS_GENERALES.includes(g.categoria)) return mal('la categoría no es válida');
    if (!montoValido(g.monto)) return mal('el monto no es válido');
    if (g.pagadoPor != null && !['matias', 'lucas'].includes(normalizar(g.pagadoPor))) return mal('quién lo pagó tiene que ser Matias, Lucas o la caja');
  }
  return { ok: true };
}

const personasPorNombre = (db) => new Map(db.prepare('SELECT id, nombre, es_socio, activo FROM personas').all().map((p) => [normalizar(p.nombre), p]));

// Eventos que se borran al cargar este paquete.
function aReemplazar(db, p, borrarSueltos) {
  const origenes = p.origen === 'finanzas-2026' ? ['finanzas-2026', 'agenda-2026'] : [p.origen];
  const filas = db.prepare(`SELECT * FROM eventos WHERE origen IN (${origenes.map(() => '?').join(', ')}) ORDER BY fecha, id`).all(...origenes);
  const sueltos = p.origen === 'finanzas-2026'
    ? db.prepare("SELECT * FROM eventos WHERE origen IS NULL AND fecha >= '2026-01-01' AND fecha <= '2026-12-31' ORDER BY fecha, id").all() : [];
  return { filas, sueltos, borrar: borrarSueltos ? [...filas, ...sueltos] : filas };
}

// Lo que se agregó en la app a un evento cargado y se perdería al reemplazarlo.
function cosasDeLaApp(db, e) {
  const que = [];
  const hay = (sql) => !!db.prepare(sql).get(e.id);
  if (hay('SELECT 1 FROM hojas_ruta WHERE evento_id = ?')) que.push('hoja de ruta');
  if (hay('SELECT 1 FROM gastos WHERE evento_id = ? AND (persona_id IS NOT NULL OR foto_archivo IS NOT NULL)')
    || (e.origen === 'agenda-2026' && hay('SELECT 1 FROM gastos WHERE evento_id = ?'))) que.push('gastos');
  if (hay(`SELECT 1 FROM cobros WHERE evento_id = ? AND NOT ${esDeLaPlanilla}`)) que.push('cobros');
  if (e.rider_archivo) que.push('rider');
  if (e.origen !== 'finanzas-2026' && hay('SELECT 1 FROM asignaciones WHERE evento_id = ? AND (monto IS NOT NULL OR pagado_en IS NOT NULL)')) que.push('pagos al personal');
  if (e.origen !== 'finanzas-2026' && e.actualizado !== e.creado) que.push('cambios hechos en la app');
  if (hay('SELECT 1 FROM novedades WHERE evento_id = ?')) que.push('novedades');
  if (hay('SELECT 1 FROM presupuestos WHERE evento_id = ?')) que.push('presupuesto');
  return que;
}

// Pagos al personal marcados en la app sobre eventos finanzas-2026 que el paquete trae sin pagar: se mantienen.
const claveEvento = (fecha, tipo) => `${fecha}|${normalizar(tipo)}`;
function pagosDeLaApp(db, p) {
  if (p.origen !== 'finanzas-2026') return [];
  const pagados = new Map();
  db.prepare(`SELECT e.fecha, e.tipo, p.nombre, a.pagado_en FROM asignaciones a JOIN eventos e ON e.id = a.evento_id JOIN personas p ON p.id = a.persona_id
    WHERE e.origen = 'finanzas-2026' AND a.pagado_en IS NOT NULL`).all()
    .forEach((f) => pagados.set(`${claveEvento(f.fecha, f.tipo)}|${normalizar(f.nombre)}`, f));
  const salida = [];
  for (const e of p.eventos) for (const g of lista(e.personal)) {
    const f = pagados.get(`${claveEvento(e.fecha, e.tipo)}|${normalizar(g.nombre)}`);
    if (f && !g.pagadoEn && (g.monto ?? 0) > 0) salida.push({ fecha: e.fecha, tipo: e.tipo.trim(), nombre: g.nombre.trim(), pagadoEn: f.pagado_en });
  }
  return salida;
}

function duplicadosDeAgenda(db, p) {
  if (p.origen !== 'agenda-2026') return new Set();
  const dup = new Set();
  const buscar = db.prepare('SELECT tipo FROM eventos WHERE origen IS NULL AND fecha = ?');
  p.eventos.forEach((e, i) => { if (buscar.all(e.fecha).some((x) => normalizar(x.tipo) === normalizar(e.tipo))) dup.add(i); });
  return dup;
}

export function previa(db, p, { borrarSueltos = false } = {}) {
  const personas = personasPorNombre(db);
  const dup = duplicadosDeAgenda(db, p);
  const eventos = p.eventos.filter((_, i) => !dup.has(i));
  const faltantes = new Map();
  eventos.forEach((e) => lista(e.personal).forEach((g) => { const k = normalizar(g.nombre); if (!personas.has(k) && !faltantes.has(k)) faltantes.set(k, g.nombre.trim()); }));
  const meses = new Map();
  const mes = (f) => { const k = f.slice(0, 7); if (!meses.has(k)) meses.set(k, { mes: k, facturado: 0, cobrado: 0, personal: 0, gastos: 0, gastosGenerales: 0, ganancia: 0 }); return meses.get(k); };
  eventos.filter((e) => e.estado === 'Confirmado').forEach((e) => {
    const m = mes(e.fecha);
    m.facturado += e.monto ?? 0;
    m.cobrado += lista(e.cobros).reduce((s, c) => s + c.monto, 0);
    m.personal += lista(e.personal).reduce((s, g) => s + (g.monto ?? 0), 0);
    m.gastos += lista(e.gastos).reduce((s, g) => s + g.monto, 0);
  });
  lista(p.gastosGenerales).forEach((g) => { mes(g.fecha).gastosGenerales += g.monto; });
  const porMes = [...meses.values()]
    .map((m) => ({ ...m, ganancia: m.facturado - m.personal - m.gastos - m.gastosGenerales }))
    .filter((m) => m.facturado || m.cobrado || m.personal || m.gastos || m.gastosGenerales)
    .sort((a, b) => a.mes.localeCompare(b.mes));
  const { filas, sueltos } = aReemplazar(db, p, borrarSueltos);
  return {
    origen: p.origen,
    eventos: eventos.length,
    personal: eventos.reduce((s, e) => s + lista(e.personal).length, 0),
    cobros: eventos.reduce((s, e) => s + lista(e.cobros).length, 0),
    gastos: eventos.reduce((s, e) => s + lista(e.gastos).length, 0),
    gastosGenerales: lista(p.gastosGenerales).length,
    porMes,
    nombresFaltantes: [...faltantes.values()].sort((a, b) => a.localeCompare(b, 'es')),
    duplicados: [...dup].map((i) => ({ fecha: p.eventos[i].fecha, tipo: p.eventos[i].tipo })),
    pagosQueSeMantienen: pagosDeLaApp(db, p).map(({ fecha, tipo, nombre }) => ({ fecha, tipo, nombre })),
    reemplaza: {
      eventos: filas.length,
      gastosGenerales: db.prepare('SELECT count(*) n FROM gastos_generales WHERE origen = ?').get(p.origen).n,
      conCosasDeLaApp: filas.map((e) => ({ id: e.id, fecha: e.fecha, tipo: e.tipo, que: cosasDeLaApp(db, e) })).filter((x) => x.que.length),
    },
    sueltos2026: sueltos.map((e) => ({ id: e.id, fecha: e.fecha, tipo: e.tipo, que: cosasDeLaApp(db, e) })),
  };
}

export function cargar(db, p, { borrarSueltos = false, archivosDir = null } = {}) {
  const ahora = new Date().toISOString();
  const archivos = [];
  const resultado = db.transaction(() => {
    const mantener = new Map(pagosDeLaApp(db, p).map((x) => [`${claveEvento(x.fecha, x.tipo)}|${normalizar(x.nombre)}`, x.pagadoEn]));
    const { borrar } = aReemplazar(db, p, borrarSueltos);
    for (const e of borrar) {
      if (e.rider_archivo) archivos.push(e.rider_archivo);
      db.prepare('SELECT foto_archivo FROM gastos WHERE evento_id = ? AND foto_archivo IS NOT NULL').all(e.id).forEach((g) => archivos.push(g.foto_archivo));
      db.prepare('DELETE FROM eventos WHERE id = ?').run(e.id);
    }
    db.prepare('DELETE FROM gastos_generales WHERE origen = ?').run(p.origen);

    const personas = personasPorNombre(db);
    const creadas = [];
    const dup = duplicadosDeAgenda(db, p);
    const insEvento = db.prepare(`INSERT INTO eventos (fecha, estado, tipo, cliente, lugar, servicio, vehiculo, observaciones, monto, origen, edelweiss, creado, actualizado)
      VALUES (@fecha, @estado, @tipo, @cliente, @lugar, @servicio, @vehiculo, @observaciones, @monto, @origen, @edelweiss, @creado, @creado)`);
    const insPersona = db.prepare('INSERT INTO personas (nombre, activo) VALUES (?, 0)');
    const insAsig = db.prepare('INSERT INTO asignaciones (evento_id, persona_id, monto, pagado_en) VALUES (?, ?, ?, ?)');
    const leerAsig = db.prepare('SELECT monto, pagado_en FROM asignaciones WHERE evento_id = ? AND persona_id = ?');
    const sumarAsig = db.prepare('UPDATE asignaciones SET monto = ?, pagado_en = ? WHERE evento_id = ? AND persona_id = ?');
    const insCobro = db.prepare('INSERT INTO cobros (evento_id, fecha, monto, nota, creado) VALUES (?, ?, ?, ?, ?)');
    const insGasto = db.prepare("INSERT INTO gastos (evento_id, persona_id, concepto, monto, estado, creado) VALUES (?, NULL, ?, ?, 'Aprobado', ?)");
    let cargados = 0;
    p.eventos.forEach((e, i) => {
      if (dup.has(i)) return;
      const faltan = [];
      const gente = [];
      for (const g of lista(e.personal)) {
        let per = personas.get(normalizar(g.nombre));
        if (!per && p.origen === 'finanzas-2026') {
          per = { id: Number(insPersona.run(g.nombre.trim()).lastInsertRowid), nombre: g.nombre.trim() };
          personas.set(normalizar(g.nombre), per);
          creadas.push(per.nombre);
        }
        if (per) gente.push([per, g]); else faltan.push(g.nombre.trim());
      }
      const obs = [e.observaciones?.trim(), faltan.length ? `Personal sin cargar en la app: ${faltan.join(', ')}` : null].filter(Boolean).join('\n');
      const edel = p.origen !== 'finanzas-2026' && normalizar(e.lugar).includes('edelweiss');
      const id = Number(insEvento.run({
        fecha: e.fecha, estado: e.estado, tipo: e.tipo.trim(), cliente: e.cliente ?? null, lugar: e.lugar ?? null, servicio: e.servicio ?? null,
        vehiculo: e.vehiculo ?? null, observaciones: obs || null, monto: edel ? null : e.monto ?? null, origen: p.origen, creado: ahora,
        edelweiss: edel ? 1 : 0,
      }).lastInsertRowid);
      for (const [per, gOriginal] of gente) {
        const pagoApp = mantener.get(`${claveEvento(e.fecha, e.tipo)}|${normalizar(gOriginal.nombre)}`);
        const g = pagoApp && !gOriginal.pagadoEn ? { ...gOriginal, pagadoEn: pagoApp } : gOriginal;
        const antes = leerAsig.get(id, per.id);
        if (!antes) { insAsig.run(id, per.id, g.monto ?? null, g.pagadoEn ?? null); continue; }
        // La misma persona dos veces en un evento: se suman los montos; queda pagado solo si los dos lo están.
        const monto = antes.monto == null && g.monto == null ? null : (antes.monto ?? 0) + (g.monto ?? 0);
        sumarAsig.run(monto, antes.pagado_en && g.pagadoEn ? [antes.pagado_en, g.pagadoEn].sort()[1] : null, id, per.id);
      }
      lista(e.cobros).forEach((c) => insCobro.run(id, c.fecha, c.monto, c.nota ?? NOTA_PLANILLA, ahora));
      lista(e.gastos).forEach((g) => insGasto.run(id, g.concepto.trim(), g.monto, ahora));
      cargados += 1;
    });
    const socio = (n) => (n == null ? null : [...personas.values()].find((x) => x.es_socio && normalizar(x.nombre) === normalizar(n))?.id ?? null);
    // Lo que un socio pagó en la época de la planilla se toma como ya devuelto.
    const insGeneral = db.prepare('INSERT INTO gastos_generales (fecha, concepto, categoria, monto, pagado_por, nota, origen, devuelto_en, creado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    lista(p.gastosGenerales).forEach((g) => { const quien = socio(g.pagadoPor); insGeneral.run(g.fecha, g.concepto.trim(), g.categoria, g.monto, quien, g.nota ?? null, p.origen, quien ? g.fecha : null, ahora); });
    if (p.finanzasDesde) {
      db.prepare("INSERT INTO ajustes (clave, valor) VALUES ('finanzas_desde', ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor").run(p.finanzasDesde);
    }
    return { eventos: cargados, personasCreadas: creadas };
  })();
  if (archivosDir) archivos.forEach((a) => rmSync(join(archivosDir, a), { force: true }));
  return resultado;
}
