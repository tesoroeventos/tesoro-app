"""Arma el paquete finanzas-2026 desde Control_Pagos_Tesoro_Eventos_2026.xlsx.

Uso: python3 scripts/importar/finanzas.py Control.xlsx datos/finanzas-2026.json [--comparacion datos/comparacion.md]
"""
import argparse
import re
import sys
from collections import defaultdict
from pathlib import Path

import openpyxl

sys.path.insert(0, str(Path(__file__).resolve().parent))
from comun import fecha, guardar, nombre_app, normalizar, texto  # noqa: E402

MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
# Gastos Extras de un evento que en realidad son del mes. Orden: el primero que aparece manda.
GENERALES = [(r'monotrib|monot\.', 'Impuestos'), (r'seguro', 'Seguros'), (r'cocher', 'Cochera'), (r'insumo', 'Equipamiento'), (r'cuota', 'Otros')]
# Si además nombra algo del evento, no se mueve: hay que separarlo a mano.
DEL_EVENTO = r'pantalla|alquiler|comida|cena'
CATEGORIAS = {'impuestos': 'Impuestos', 'seguros': 'Seguros', 'cochera': 'Cochera', 'equipamiento': 'Equipamiento',
              'mantenimiento': 'Mantenimiento', 'vehiculos': 'Vehículos', 'otros': 'Otros'}


def pesos(n):
    return '$ ' + f'{int(round(n)):,}'.replace(',', '.')


def entero(v):
    return int(round(v)) if isinstance(v, (int, float)) else 0


def categoria_general(descripcion):
    d = normalizar(descripcion)
    for patron, cat in GENERALES:
        if re.search(patron, d):
            return cat
    return None


def quien_pago(nota):
    n = normalizar(nota)
    if 'lucas' in n:
        return 'Lucas'
    if re.search(r'\bmati(as)?\b', n):
        return 'Matias'
    return None


def leer(xlsx):
    wb = openpyxl.load_workbook(xlsx, data_only=True)
    avisos = []
    eventos, por_nombre = [], {}
    generales = []
    for fila in wb['Eventos'].iter_rows(min_row=2, values_only=True):
        nombre = texto(fila[0])
        f = fecha(fila[1])
        if not nombre or not f:
            continue
        presupuesto = entero(fila[2]) if fila[2] is not None else None
        cobrado = normalizar(fila[3])
        cobros = []
        if cobrado in ('si', 'sí') and presupuesto:
            cobros.append({'fecha': f, 'monto': presupuesto, 'nota': 'De la planilla'})
        elif cobrado == 'parcial' and entero(fila[4]) > 0:
            cobros.append({'fecha': f, 'monto': entero(fila[4]), 'nota': 'De la planilla, parcial'})
        gastos = []
        extra, descripcion = entero(fila[7]), texto(fila[11]) or 'Gastos extras'
        if extra:
            cat = categoria_general(descripcion)
            if cat and re.search(DEL_EVENTO, normalizar(descripcion)):
                avisos.append(f'{nombre} ({f}): "{descripcion}" mezcla cosas del evento con gastos del mes. Queda entero en el evento ({pesos(extra)}).')
                cat = None
            if cat:
                generales.append({'fecha': f, 'concepto': descripcion, 'categoria': cat, 'monto': extra, 'pagadoPor': None,
                                  'nota': f'Estaba en el evento {nombre}'})
            else:
                gastos.append({'concepto': descripcion, 'monto': extra})
        ev = {'fecha': f, 'estado': 'Confirmado', 'tipo': nombre, 'monto': presupuesto, 'personal': [], 'cobros': cobros, 'gastos': gastos,
              '_costoPersonal': entero(fila[6])}
        eventos.append(ev)
        por_nombre.setdefault(normalizar(nombre), []).append(ev)

    sin_unir = defaultdict(list)
    repetidos = defaultdict(list)
    for fila in wb['Empleados_por_evento'].iter_rows(min_row=2, values_only=True):
        if not texto(fila[0]):
            continue
        candidatos = por_nombre.get(normalizar(fila[1]), [])
        monto = entero(fila[5])
        ev = candidatos[0] if candidatos else None
        if len(candidatos) > 1:
            # Mismo nombre en varios eventos: el último que ya había pasado a la fecha del renglón de personal.
            ref = fecha(fila[2]) or fecha(fila[7]) or '9999-12-31'
            antes = [c for c in candidatos if c['fecha'] <= ref]
            ev = max(antes, key=lambda c: c['fecha']) if antes else min(candidatos, key=lambda c: c['fecha'])
            repetidos[texto(fila[1])].append(f'{texto(fila[0])} {pesos(monto)} al del {ev["fecha"]}')
        if not ev:
            sin_unir[texto(fila[1])].append(f'{texto(fila[0])} {pesos(monto)}')
            continue
        pagado = normalizar(fila[6]) in ('si', 'sí')
        pago = fecha(fila[7])
        if pagado and (not pago or pago < ev['fecha']):
            pago = ev['fecha']
        ev['personal'].append({'nombre': nombre_app(fila[0]), 'monto': monto, 'pagadoEn': pago if pagado else None})
    for nombre, gente in repetidos.items():
        fechas = ', '.join(e['fecha'] for e in por_nombre[normalizar(nombre)])
        avisos.append(f'Hay varios eventos con el mismo nombre "{nombre}" ({fechas}). Los pagos se asignaron por fecha: {"; ".join(gente)}. Revisalo.')
    for nombre, gente in sin_unir.items():
        avisos.append(f'Pagos de "{nombre}" sin evento en la hoja Eventos: {", ".join(gente)}. No se cargan hasta saber de qué evento son.')
    for ev in eventos:
        cargado = sum(p['monto'] for p in ev['personal'])
        if cargado != ev['_costoPersonal']:
            avisos.append(f'{ev["tipo"]} ({ev["fecha"]}): el costo de personal dice {pesos(ev["_costoPersonal"])} y los pagos suman {pesos(cargado)}.')

    for fila in wb['Movimientos_extras'].iter_rows(min_row=2, values_only=True):
        f = fecha(fila[0])
        if not f or not texto(fila[1]):
            continue
        monto = entero(fila[2])
        cat_texto = texto(fila[3]) or 'Otros'
        cat = CATEGORIAS.get(normalizar(cat_texto), 'Otros')
        nota = texto(fila[4])
        if cat != cat_texto:
            nota = '; '.join(x for x in [nota, f'Categoría en la planilla: {cat_texto}'] if x)
        if monto < 1000:
            avisos.append(f'Movimientos extras {f}: "{texto(fila[1])}" dice {pesos(monto)}. ¿Está bien el monto?')
        generales.append({'fecha': f, 'concepto': texto(fila[1]), 'categoria': cat, 'monto': monto, 'pagadoPor': quien_pago(fila[4]), 'nota': nota})

    dashboard = {}
    ws = wb['Dashboard']
    for fila in ws.iter_rows(values_only=True):
        if fila[1] in MESES:
            dashboard[MESES.index(fila[1]) + 1] = {'eventos': fila[2], 'facturado': entero(fila[3]), 'gastos': entero(fila[4]),
                                                    'personal': entero(fila[5]), 'ganancia': entero(fila[6])}
    for ev in eventos:
        del ev['_costoPersonal']
    paquete = {'version': 1, 'origen': 'finanzas-2026', 'finanzasDesde': '2026-01-01', 'eventos': eventos, 'gastosGenerales': generales}
    return paquete, avisos, dashboard


def por_mes(paquete):
    meses = defaultdict(lambda: defaultdict(int))
    for e in paquete['eventos']:
        m = meses[int(e['fecha'][5:7])]
        m['eventos'] += 1
        m['facturado'] += e['monto'] or 0
        m['cobrado'] += sum(c['monto'] for c in e['cobros'])
        m['personal'] += sum(p['monto'] for p in e['personal'])
        m['gastos'] += sum(g['monto'] for g in e['gastos'])
    for g in paquete['gastosGenerales']:
        meses[int(g['fecha'][5:7])]['generales'] += g['monto']
    for m in meses.values():
        m['ganancia'] = m['facturado'] - m['personal'] - m['gastos'] - m['generales']
    return meses


def comparacion(paquete, dashboard, avisos):
    meses = por_mes(paquete)
    lineas = ['# Finanzas 2026: archivo preparado al lado del Dashboard', '',
              'Gastos del archivo = gastos de eventos + gastos generales (el Dashboard los suma juntos).', '',
              '| Mes | Eventos | Facturado | Gastos (archivo) | Gastos (Dashboard) | Personal (archivo) | Personal (Dashboard) | Ganancia (archivo) | Ganancia (Dashboard) |',
              '|---|---|---|---|---|---|---|---|---|']
    tot = defaultdict(int)
    for n in range(1, 13):
        a, d = meses.get(n, defaultdict(int)), dashboard.get(n, {})
        gastos = a['gastos'] + a['generales']
        fila = [MESES[n - 1], f"{a['eventos']} / {d.get('eventos', '-')}", pesos(a['facturado']) + ('' if a['facturado'] == d.get('facturado') else f" (D: {pesos(d.get('facturado', 0))})"),
                pesos(gastos), pesos(d.get('gastos', 0)), pesos(a['personal']), pesos(d.get('personal', 0)), pesos(a['ganancia']), pesos(d.get('ganancia', 0))]
        lineas.append('| ' + ' | '.join(fila) + ' |')
        for k, v in [('facturado', a['facturado']), ('gastos', gastos), ('gastosD', d.get('gastos', 0)), ('personal', a['personal']),
                     ('personalD', d.get('personal', 0)), ('ganancia', a['ganancia']), ('gananciaD', d.get('ganancia', 0)), ('cobrado', a['cobrado'])]:
            tot[k] += v
    lineas.append(f"| Total | {sum(m['eventos'] for m in meses.values())} | {pesos(tot['facturado'])} | {pesos(tot['gastos'])} | {pesos(tot['gastosD'])} | "
                  f"{pesos(tot['personal'])} | {pesos(tot['personalD'])} | {pesos(tot['ganancia'])} | {pesos(tot['gananciaD'])} |")
    falta = tot['facturado'] - tot['cobrado']
    lineas += ['', f"Cobrado en el archivo: {pesos(tot['cobrado'])}. Falta cobrar: {pesos(falta)}.", '', '## Avisos', '']
    lineas += [f'- {a}' for a in avisos] or ['- Ninguno']
    return '\n'.join(lineas) + '\n'


if __name__ == '__main__':
    a = argparse.ArgumentParser()
    a.add_argument('xlsx')
    a.add_argument('salida')
    a.add_argument('--comparacion')
    args = a.parse_args()
    paquete, avisos, dashboard = leer(args.xlsx)
    guardar(paquete, args.salida)
    if args.comparacion:
        Path(args.comparacion).write_text(comparacion(paquete, dashboard, avisos), encoding='utf-8')
    print(f"{len(paquete['eventos'])} eventos, {len(paquete['gastosGenerales'])} gastos generales")
    for x in avisos:
        print('AVISO', x)
