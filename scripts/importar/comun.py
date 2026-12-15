"""Utilidades compartidas por los scripts que preparan paquetes de las planillas."""
import json
import re
import unicodedata

ALIAS = {'teso': 'Matias', 'mati': 'Matias', 'nicolas': 'Nico', 'facundo': 'Facu',
         'leandro': 'Lean', 'guile': 'Guille', 'guiile': 'Guille'}


def normalizar(nombre):
    s = unicodedata.normalize('NFD', str(nombre or ''))
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    return re.sub(r'\s+', ' ', s).strip().lower()


def nombre_app(n):
    """Nombre como lo conoce la app: aplica los alias y respeta lo demás tal cual."""
    limpio = re.sub(r'\s+', ' ', str(n or '')).strip()
    return ALIAS.get(normalizar(limpio), limpio)


def separar_personal(texto):
    """'Teso, Nico y Lean' -> ['Matias', 'Nico', 'Lean'], sin repetidos."""
    partes = re.split(r',|\s+y\s+', str(texto or ''), flags=re.I)
    vistos, salida = set(), []
    for p in partes:
        n = nombre_app(p)
        if n and normalizar(n) not in vistos:
            vistos.add(normalizar(n))
            salida.append(n)
    return salida


def texto(v):
    if v is None:
        return None
    s = str(v).strip()
    return s or None


def fecha(v):
    return v.strftime('%Y-%m-%d') if hasattr(v, 'strftime') else None


def guardar(paquete, salida):
    with open(salida, 'w', encoding='utf-8') as f:
        json.dump(paquete, f, ensure_ascii=False, indent=1)
