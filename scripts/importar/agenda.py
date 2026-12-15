"""Arma el paquete agenda-2026 desde la planilla de agenda.

Uso: python3 scripts/importar/agenda.py Agenda.xlsx datos/agenda-2026.json --desde 2026-12-19 --hasta 2026-12-31
"""
import argparse
import sys
from pathlib import Path

import openpyxl

sys.path.insert(0, str(Path(__file__).resolve().parent))
from comun import fecha, guardar, separar_personal, texto  # noqa: E402

HOJA = '📅 Agenda 2026'
ESTADOS = {'✓ confirmado': 'Confirmado', '✕ cancelado': 'Cancelado', '⟳ pendiente': 'Pendiente'}


def leer(xlsx, desde, hasta):
    ws = openpyxl.load_workbook(xlsx, data_only=True)[HOJA]
    eventos = []
    for fila in ws.iter_rows(min_row=3, values_only=True):
        f = fecha(fila[0])
        if not f or not (desde <= f <= hasta):
            continue
        tipo = texto(fila[3])
        if not tipo or tipo.upper().startswith('TESO NO ESTA'):
            continue
        estado = texto(fila[2])
        eventos.append({
            'fecha': f,
            'estado': ESTADOS.get(estado.lower(), 'Tentativo') if estado else 'Tentativo',
            'tipo': tipo,
            'cliente': texto(fila[4]),
            'lugar': texto(fila[5]),
            'servicio': texto(fila[6]),
            'vehiculo': texto(fila[8]),
            'observaciones': texto(fila[9]),
            'personal': [{'nombre': n} for n in separar_personal(fila[7])],
            'cobros': [],
            'gastos': [],
        })
    return {'version': 1, 'origen': 'agenda-2026', 'eventos': eventos, 'gastosGenerales': []}


if __name__ == '__main__':
    a = argparse.ArgumentParser()
    a.add_argument('xlsx')
    a.add_argument('salida')
    a.add_argument('--desde', required=True)
    a.add_argument('--hasta', required=True)
    args = a.parse_args()
    paquete = leer(args.xlsx, args.desde, args.hasta)
    guardar(paquete, args.salida)
    estados = {}
    for e in paquete['eventos']:
        estados[e['estado']] = estados.get(e['estado'], 0) + 1
    print(f"{len(paquete['eventos'])} eventos: {estados}")
