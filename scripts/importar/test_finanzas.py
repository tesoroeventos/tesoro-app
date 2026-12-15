"""Pruebas de finanzas.py. Uso: python3 -m unittest scripts/importar/test_finanzas.py"""
import sys
import tempfile
import unittest
from datetime import datetime
from pathlib import Path

import openpyxl

sys.path.insert(0, str(Path(__file__).resolve().parent))
import finanzas  # noqa: E402


def libro(eventos, empleados):
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = 'Eventos'
    ws.append(['Eventos', 'Fecha', 'Presupuesto', 'Cobrado', 'Cobrado $', 'Personal Req.', 'Costo Personal', 'Gastos Extras', 'Ganancia', 'Lucas', 'Mati', 'Descripción'])
    for e in eventos:
        ws.append(e)
    we = wb.create_sheet('Empleados_por_evento')
    we.append(['Nombre', 'Tipo de evento', 'Fecha', 'Pago Mensual', 'Pago por Evento', 'Total a pagar', 'Pagado', 'Fecha de pago'])
    for e in empleados:
        we.append(e)
    wm = wb.create_sheet('Movimientos_extras')
    wm.append(['Fecha', 'Concepto', 'Monto', 'Categoría', 'Notas'])
    wb.create_sheet('Dashboard')
    f = tempfile.NamedTemporaryFile(suffix='.xlsx', delete=False)
    wb.save(f.name)
    return f.name


class Duplicados(unittest.TestCase):
    def test_eventos_con_el_mismo_nombre_no_se_mezclan(self):
        x = libro(
            [['Deseo', datetime(2026, 12, 19), 400000, 'Sí', 400000, 1, 100000],
             ['Deseo', datetime(2026, 12, 24), 400000, 'No', 0, 1, 120000]],
            [['Nicolas', 'Deseo', datetime(2026, 12, 20), None, 100000, 100000, 'Sí', datetime(2026, 12, 20)],
             ['Augusto', 'Deseo', datetime(2026, 12, 26), None, 120000, 120000, 'No', None]])
        paquete, avisos, _ = finanzas.leer(x)
        por_fecha = {e['fecha']: [p['nombre'] for p in e['personal']] for e in paquete['eventos']}
        self.assertEqual(por_fecha, {'2026-12-19': ['Nico'], '2026-12-24': ['Augusto']})
        self.assertTrue(any('Deseo' in a and 'mismo nombre' in a for a in avisos), avisos)

    def test_cobro_parcial_con_nota_de_la_planilla(self):
        x = libro([['Ferro', datetime(2026, 3, 28), 300000, 'Parcial', 100000, 0, 0]], [])
        paquete, _, _ = finanzas.leer(x)
        self.assertTrue(paquete['eventos'][0]['cobros'][0]['nota'].startswith('De la planilla'))


if __name__ == '__main__':
    unittest.main()
