import test from 'node:test';
import assert from 'node:assert/strict';
import { hojaVacia } from '../public/hoja/comun.js';
import { svgPlano, svgPlantaTodo } from '../public/hoja/dibujo.js';

test('los textos se escapan en el plano y en la planta', () => {
  const h = { ...hojaVacia(), plano: { ancho: 10, largo: 10, fondo: null, items: [{ id: 'a', t: 'zona', x: 1, y: 1, w: 3, h: 1, label: '<script>x</script> & "y"', fase: '' }] },
    estructuras: [{ id: 'e', nombre: 'Truss <b>', tipo: 'grupo', largo: 0, aparejos: 0, fx: [{ id: 'f', lib: 1, u: 1, a: 1 }] }] };
  const cat = { luces: [{ id: 1, nombre: 'Beam', sigla: '<', color: 'red;" onload="x' }] };
  const s = svgPlano(h) + svgPlantaTodo(h, cat);
  assert.ok(!s.includes('<script>')); assert.ok(s.includes('&lt;script&gt;')); assert.ok(!s.includes('onload'));
  assert.ok(!s.includes('<b>'));
});

test('la planta numera las luces y muestra el address', () => {
  const h = { ...hojaVacia(), estructuras: [{ id: 'e', nombre: 'Truss central', tipo: 'truss', largo: 6, aparejos: 2, fx: [{ id: 'f1', lib: 1, u: 1, a: 17 }, { id: 'f2', lib: 1, u: 2, a: null }] }] };
  const s = svgPlantaTodo(h, { luces: [{ id: 1, nombre: 'Beam', sigla: 'B', color: '#7F77DD' }] });
  assert.ok(s.includes('1.017'));
  assert.ok(s.includes('Truss central'));
  assert.ok(s.startsWith('<svg'));
});

test('una luz de un tipo que no está en el catálogo se dibuja igual', () => {
  const h = { ...hojaVacia(), estructuras: [{ id: 'e', nombre: 'Piso', tipo: 'grupo', largo: 0, aparejos: 0, fx: [{ id: 'f1', lib: 99, u: 1, a: 1 }] }] };
  assert.ok(svgPlantaTodo(h, { luces: [] }).includes('?'));
});
