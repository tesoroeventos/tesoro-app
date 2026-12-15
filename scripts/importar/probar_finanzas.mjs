// Prueba un paquete de finanzas en una base en memoria: lo carga y compara cada mes con la previa.
// Uso: node scripts/importar/probar_finanzas.mjs datos/finanzas-2026.json
import { readFileSync } from 'node:fs';
import { abrirDb } from '../../src/db.js';
import { validarPaquete, previa, cargar } from '../../src/importar.js';
import { resumenMes } from '../../src/finanzas.js';

const paquete = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const v = validarPaquete(paquete);
if (v.error) { console.log('PAQUETE ROTO:', v.error); process.exit(1); }

const db = abrirDb(':memory:');
const persona = db.prepare('INSERT INTO personas (nombre, es_socio) VALUES (?, ?)');
for (const n of ['Nico', 'Lean', 'Facu', 'Augusto', 'Guille']) persona.run(n, 0);
for (const n of ['Matias', 'Lucas']) persona.run(n, 1);

const p = previa(db, paquete);
const r = cargar(db, paquete);
console.log(`Cargados ${r.eventos} eventos. Personas nuevas (de baja): ${r.personasCreadas.join(', ') || 'ninguna'}`);
const hoy = '2026-12-31';
const diferencias = [];
for (const m of p.porMes) {
  const s = resumenMes(db, m.mes, hoy);
  const comparar = [['facturado', m.facturado, s.facturado], ['cobrado', m.cobrado, s.cobrado], ['gastosGenerales', m.gastosGenerales, s.gastosGenerales], ['ganancia', m.ganancia, s.ganancia]];
  for (const [k, a, b] of comparar) if (a !== b) diferencias.push(`${m.mes} ${k}: previa ${a}, app ${b}`);
  // Lo que reparten los socios = ganancia + lo que alguno puso de su bolsillo (se le devuelve). Tolerancia: redondeo de $1 por evento.
  const devuelto = db.prepare("SELECT coalesce(sum(monto), 0) t FROM gastos_generales WHERE pagado_por IS NOT NULL AND substr(fecha, 1, 7) = ?").get(m.mes).t
    + db.prepare(`SELECT coalesce(sum(g.monto), 0) t FROM gastos g JOIN eventos e ON e.id = g.evento_id JOIN personas p ON p.id = g.persona_id
      WHERE p.es_socio = 1 AND g.estado = 'Aprobado' AND substr(e.fecha, 1, 7) = ?`).get(m.mes).t;
  const reparto = s.porSocio.reduce((t, x) => t + x.monto, 0);
  if (Math.abs(reparto - s.ganancia - devuelto) > s.eventos + 2) diferencias.push(`${m.mes} reparto: ${reparto} contra ganancia ${s.ganancia} + devuelto ${devuelto}`);
  console.log(`${m.mes}  ganancia ${s.ganancia}  ${s.porSocio.map((x) => `${x.nombre} ${x.monto}`).join('  ')}`);
}
// Lo pendiente de 2026 tiene que poder cobrarse y pagarse.
const deuda = db.prepare("SELECT count(*) n, coalesce(sum(a.monto), 0) t FROM asignaciones a JOIN personas p ON p.id = a.persona_id WHERE a.pagado_en IS NULL AND a.monto > 0 AND p.es_socio = 0").get();
console.log(`A pagar al personal: ${deuda.n} pagos por ${deuda.t}`);
console.log(diferencias.length ? `DIFERENCIAS:\n${diferencias.join('\n')}` : `OK en los ${p.porMes.length} meses`);
process.exit(diferencias.length ? 1 : 0);
