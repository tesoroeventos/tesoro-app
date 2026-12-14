// Lógica de la hoja de ruta sin pantalla: la usan el servidor y el celular.

export const REGLAS_DEF = [
  'El responsable toma las decisiones en el lugar. Si hay que cambiar algo, lo define él.',
  'Todo equipo colgado va con su safety colocada.',
  'Avisar al grupo en cada paso: carga lista, llegada, armado OK, prueba OK.',
  'Al terminar el evento: novedades al grupo (roturas, faltantes, problemas).',
];
export const CHECK_DEF = [
  'Energía conectada y tensión controlada',
  'Estructuras armadas y niveladas',
  'Luces colgadas según la planta, con safety en cada una',
  'Luces con su address y probadas desde la consola',
  'Sonido funcionando',
  'Pantalla armada y probada con contenido',
  'Foto del armado completo al grupo + "ARMADO OK"',
];
export const CATEGORIAS = ['Sonido', 'Microfonía', 'Soportes', 'Cableado y splitters', 'Pantalla', 'Estructuras', 'Control y energía', 'DJ', 'Varios'];
export const TIPOS_PLANO = {
  tarima: { n: 'Tarima', cat: 'estructura', w: 6, h: 2 },
  pantalla: { n: 'Pantalla', cat: 'pantalla', w: 5, h: 0.4 },
  pa: { n: 'PA', cat: 'sonido', w: 0.8, h: 0.8 },
  sub: { n: 'Sub', cat: 'sonido', w: 0.8, h: 0.8 },
  demora: { n: 'Demora', cat: 'sonido', w: 0.6, h: 0.6 },
  monitor: { n: 'Monitor', cat: 'sonido', w: 0.7, h: 0.5 },
  control: { n: 'Control', cat: 'control', w: 3, h: 1.5 },
  dj: { n: 'DJ', cat: 'control', w: 2, h: 1 },
  tablero: { n: 'Tablero', cat: 'energia', w: 0.8, h: 0.6 },
  usina: { n: 'Usina', cat: 'energia', w: 1.8, h: 1 },
  truss: { n: 'Truss', cat: 'truss', w: 0.3, h: 6 },
  zona: { n: 'Texto', cat: 'zona', w: 3, h: 1 },
};
export const DIAS_CRONO = [
  { dia: -2, texto: '2 días antes' }, { dia: -1, texto: 'Día antes' }, { dia: 0, texto: 'Día del evento' }, { dia: 1, texto: 'Día después' },
];
export const textoDia = (dia) => DIAS_CRONO.find((d) => d.dia === dia)?.texto ?? 'Día del evento';
const FASES = ['', 'L1', 'L2', 'L3'];

export const uid = () => Math.random().toString(36).slice(2, 9);

export function hojaVacia() {
  return {
    direccion: '', contacto: '', reglas: [...REGLAS_DEF],
    cronograma: [
      { dia: -1, hora: '', texto: 'Carga en depósito', conf: false },
      { dia: -1, hora: '', texto: 'Armado', conf: false },
      { dia: 0, hora: '', texto: 'Inicio del evento', conf: false },
      { dia: 0, hora: '', texto: 'Fin del evento y desarme', conf: false },
    ],
    responsable: '', armadoExtra: [], durante: [], vehiculos: [],
    plano: { ancho: 15, largo: 20, fondo: null, items: [] },
    estructuras: [], equipos: [], checklist: [...CHECK_DEF],
  };
}

/* ---------- normalizar lo que llega ---------- */
const MAX_LISTA = 400;
const texto = (v) => (v == null ? '' : String(v).slice(0, 500));
const lista = (v) => (Array.isArray(v) ? v.slice(0, MAX_LISTA) : []);
const objeto = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
function numero(v, def, min, max) {
  const n = Number(v);
  if (v === '' || v == null || !Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, Math.round(n * 100) / 100));
}
const idValido = (v) => (typeof v === 'string' && /^[\w-]{1,20}$/.test(v) ? v : uid());
const refCatalogo = (v) => (Number.isInteger(Number(v)) && v !== '' && v != null ? Number(v) : null);
const MAX_FONDO = 2_500_000;
const fondoValido = (v) => (typeof v === 'string' && v.length < MAX_FONDO && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v) ? v : null);

export function normalizarHoja(x) {
  const o = objeto(x);
  const base = hojaVacia();
  const o2 = (k, f) => (o[k] === undefined ? base[k] : f(o[k]));
  const plano = objeto(o.plano);
  return {
    direccion: texto(o.direccion),
    contacto: texto(o.contacto),
    reglas: o2('reglas', (v) => lista(v).map(texto)),
    cronograma: o2('cronograma', (v) => lista(v).map((c) => {
      const k = objeto(c);
      const dia = Number(k.dia);
      return { dia: [-2, -1, 0, 1].includes(dia) ? dia : 0, hora: texto(k.hora).slice(0, 20), texto: texto(k.texto), conf: !!k.conf };
    })),
    responsable: texto(o.responsable),
    armadoExtra: lista(o.armadoExtra).map(texto).filter((n) => n.trim()),
    durante: lista(o.durante).map((d) => ({ nombre: texto(objeto(d).nombre), tarea: texto(objeto(d).tarea) })),
    vehiculos: lista(o.vehiculos).map((v) => ({ vid: refCatalogo(objeto(v).vid), chofer: texto(objeto(v).chofer) })),
    plano: {
      ancho: numero(plano.ancho, 15, 2, 300),
      largo: numero(plano.largo, 20, 2, 300),
      fondo: fondoValido(plano.fondo),
      items: lista(plano.items).map((i) => {
        const k = objeto(i);
        const t = Object.hasOwn(TIPOS_PLANO, k.t) ? k.t : 'zona';
        return {
          id: idValido(k.id), t,
          x: numero(k.x, 0, -50, 350), y: numero(k.y, 0, -50, 350),
          w: numero(k.w, TIPOS_PLANO[t].w, 0.1, 300), h: numero(k.h, TIPOS_PLANO[t].h, 0.1, 300),
          label: texto(k.label), fase: FASES.includes(k.fase) ? k.fase : '',
        };
      }),
    },
    estructuras: lista(o.estructuras).map((e) => {
      const k = objeto(e);
      return {
        id: idValido(k.id), nombre: texto(k.nombre), tipo: k.tipo === 'grupo' ? 'grupo' : 'truss',
        largo: numero(k.largo, 0, 0, 200), aparejos: Math.round(numero(k.aparejos, 0, 0, 20)),
        fx: lista(k.fx).map((f) => {
          const z = objeto(f);
          const a = z.a === null || z.a === '' || z.a === undefined ? null : Math.round(numero(z.a, 1, 1, 512));
          return { id: idValido(z.id), lib: refCatalogo(z.lib), u: Math.round(numero(z.u, 1, 1, 8)), a };
        }),
      };
    }),
    equipos: lista(o.equipos).map((q) => {
      const k = objeto(q);
      return { id: idValido(k.id), g: CATEGORIAS.includes(k.g) ? k.g : 'Varios', n: texto(k.n), c: texto(k.c).slice(0, 30), cid: refCatalogo(k.cid) };
    }),
    checklist: o2('checklist', (v) => lista(v).map(texto)),
  };
}

/* ---------- fechas del cronograma ---------- */
const DIAS_SEMANA = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const dos = (n) => String(n).padStart(2, '0');

export function fechaDeDia(fechaEvento, dia) {
  const [a, m, d] = fechaEvento.split('-').map(Number);
  const f = new Date(Date.UTC(a, m - 1, d + dia));
  return `${f.getUTCFullYear()}-${dos(f.getUTCMonth() + 1)}-${dos(f.getUTCDate())}`;
}

export function etiquetaCorta(fecha) {
  const [a, m, d] = fecha.split('-').map(Number);
  return `${DIAS_SEMANA[new Date(Date.UTC(a, m - 1, d)).getUTCDay()]} ${dos(d)}/${dos(m)}`;
}

/* ---------- gente ---------- */
export function quienesArman(evento, hoja) {
  const vistos = new Set();
  const out = [];
  for (const n of [...(evento?.personal ?? []).map((p) => p.nombre), ...(hoja.armadoExtra ?? [])]) {
    const k = n.trim().toLowerCase();
    if (k && !vistos.has(k)) { vistos.add(k); out.push(n.trim()); }
  }
  return out;
}

/* ---------- lo que falta ---------- */
export function todasLasLuces(hoja) {
  const out = [];
  let n = 0;
  hoja.estructuras.forEach((e, ei) => e.fx.forEach((f, fi) => out.push({ f, e, ei, fi, n: ++n })));
  return out;
}

export function pendientes(hoja) {
  const p = [];
  if (!hoja.direccion) p.push('Dirección del lugar');
  if (!hoja.contacto) p.push('Contacto en el lugar');
  if (!hoja.responsable) p.push('Responsable en el lugar');
  hoja.cronograma.filter((c) => c.conf).forEach((c) => p.push(`Horario: ${c.texto || 'sin detalle'}`));
  const fx = todasLasLuces(hoja);
  const sin = fx.filter((x) => !x.f.a).length;
  if (sin) p.push(`${sin} de ${fx.length} luces sin address`);
  return p;
}

/* ---------- qué cambió entre dos versiones (para "Últimos cambios") ---------- */
export function diffHojas(a, b, catalogos) {
  const out = [];
  const v = (x) => (x === '' || x == null ? 'sin definir' : x);
  const L = new Map((catalogos?.luces ?? []).map((l) => [l.id, l]));
  const VH = new Map((catalogos?.vehiculos ?? []).map((x) => [x.id, x]));
  [['direccion', 'Dirección'], ['contacto', 'Contacto en el lugar'], ['responsable', 'Responsable']].forEach(([k, n]) => {
    if ((a[k] || '') !== (b[k] || '')) out.push(`${n}: ${v(a[k])} → ${v(b[k])}`);
  });
  const cr = (c) => [textoDia(c.dia), c.hora || (c.conf ? 'a confirmar' : 'sin hora')].join(' ');
  const ma = new Map(a.cronograma.map((c) => [c.texto, c]));
  const mb = new Map(b.cronograma.map((c) => [c.texto, c]));
  b.cronograma.forEach((c) => {
    const o = ma.get(c.texto);
    if (!o) out.push(`Horario nuevo: ${c.texto} (${cr(c)})`);
    else if (o.dia !== c.dia || (o.hora || '') !== (c.hora || '') || !!o.conf !== !!c.conf) out.push(`${c.texto}: ${cr(o)} → ${cr(c)}`);
  });
  a.cronograma.forEach((c) => { if (!mb.has(c.texto)) out.push(`Se quitó del cronograma: ${c.texto}`); });
  const conjuntos = (x, y, mas, menos) => {
    const X = new Set(x); const Y = new Set(y);
    y.forEach((i) => { if (!X.has(i)) out.push(mas + i); });
    x.forEach((i) => { if (!Y.has(i)) out.push(menos + i); });
  };
  conjuntos(a.armadoExtra, b.armadoExtra, 'Se suma al armado: ', 'Sale del armado: ');
  const du = (h) => h.durante.filter((d) => d.nombre).map((d) => d.nombre + (d.tarea ? ` (${d.tarea})` : ''));
  conjuntos(du(a), du(b), 'Durante el evento: ', 'Ya no está durante el evento: ');
  const vn = (h) => h.vehiculos.map((x) => (VH.get(x.vid)?.nombre ?? 'Vehículo') + (x.chofer ? `, maneja ${x.chofer}` : ''));
  conjuntos(vn(a), vn(b), 'Vehículo: ', 'Se quitó el vehículo: ');
  const eq = (h) => { const m = new Map(); h.equipos.forEach((x) => { if (x.n) m.set(x.n, String(x.c || '')); }); return m; };
  const ea = eq(a); const eb = eq(b);
  eb.forEach((c, n) => {
    if (!ea.has(n)) out.push(`Se agrega a la lista: ${n}${c ? ` x${c}` : ''}`);
    else if (ea.get(n) !== c) out.push(`${n}: ${ea.get(n) || '-'} → ${c || '-'}`);
  });
  ea.forEach((c, n) => { if (!eb.has(n)) out.push(`Se quita de la lista: ${n}`); });
  const lc = (h) => {
    const m = new Map();
    h.estructuras.forEach((e) => e.fx.forEach((f) => { const k = `${L.get(f.lib)?.nombre ?? 'Luz'} en ${e.nombre}`; m.set(k, (m.get(k) || 0) + 1); }));
    return m;
  };
  const la = lc(a); const lb = lc(b);
  lb.forEach((n, k) => { if ((la.get(k) || 0) !== n) out.push(`${k}: ${la.get(k) || 0} → ${n}`); });
  la.forEach((n, k) => { if (!lb.has(k)) out.push(`${k}: ${n} → 0`); });
  const ad = (h) => new Map(h.estructuras.flatMap((e) => e.fx.map((f, i) => [f.id, `${e.id}|${i}|${f.u}.${f.a}`])));
  const aa = ad(a);
  let na = 0;
  ad(b).forEach((x, k) => { if (aa.has(k) && aa.get(k) !== x) na++; });
  if (na) out.push(`Se cambió el orden o el address DMX de ${na} luces`);
  if (JSON.stringify(a.plano) !== JSON.stringify(b.plano)) out.push('Se modificó el plano');
  if (JSON.stringify(a.reglas) !== JSON.stringify(b.reglas)) out.push('Se actualizaron las reglas del día');
  if (JSON.stringify(a.checklist) !== JSON.stringify(b.checklist)) out.push('Se actualizó el checklist del armado');
  return out;
}
