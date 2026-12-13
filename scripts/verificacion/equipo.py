import json, urllib.request, sys
from playwright.sync_api import sync_playwright
B = 'http://localhost:3998'
def api(path, data=None, token=None, method=None):
    req = urllib.request.Request(B + '/api' + path, data=json.dumps(data).encode() if data is not None else None, method=method or ('POST' if data is not None else 'GET'))
    req.add_header('Content-Type', 'application/json')
    if token: req.add_header('Authorization', 'Bearer ' + token)
    with urllib.request.urlopen(req) as r:
        body = r.read()
        return json.loads(body) if body else None
errores = []
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, accept_downloads=True)
    pg = ctx.new_page()
    pg.on('console', lambda m: m.type == 'error' and errores.append(m.text))
    pg.on('pageerror', lambda e: errores.append(str(e)))
    pg.goto(B + '/'); pg.wait_for_selector('.teclado')
    pg.wait_for_timeout(600)
    pg.screenshot(path='/home/claude/verif/e1-pin.png')
    for t in '9999': pg.click(f'.teclado button:text-is("{t}")')
    pg.click('.teclado button:text-is("Entrar")'); pg.wait_for_selector('.error:not(:empty)')
    print('pin malo:', pg.inner_text('.error'))
    for t in '1234': pg.click(f'.teclado button:text-is("{t}")')
    pg.click('.teclado button:text-is("Entrar")'); pg.wait_for_selector('.nombres')
    pg.click('.nombre:has-text("Nico")'); pg.screenshot(path='/home/claude/verif/e2-nombre.png')
    pg.click('text=Ver la agenda'); pg.wait_for_selector('.evento')
    pg.wait_for_timeout(300); pg.screenshot(path='/home/claude/verif/e3-agenda.png', full_page=True)
    texto = pg.inner_text('#app')
    print('secciones:', [h for h in ['Mis eventos', 'Resto de la agenda'] if h in texto])
    print('montos visibles al equipo:', any(s in texto for s in ['900.000', '45.000', '30.000', 'Falta monto']))
    pg.click('.evento:has-text("Casamiento")'); pg.wait_for_selector('.detalle')
    pg.screenshot(path='/home/claude/verif/e4-detalle.png')
    with pg.expect_download() as d: pg.click('text=Bajar rider')
    print('descarga:', d.value.suggested_filename)
    print('equipo ve editar:', pg.locator('text=Editar evento').count())
    # cambio de PIN desde la API: la app vuelve al PIN
    ta = api('/ingreso/admin', {'usuario': 'matias', 'clave': 'clave-matias'})['token']
    api('/ajustes/pin', {'pin': '5678'}, ta, 'PUT')
    pg.goto(B + '/#/'); pg.wait_for_selector('.teclado', timeout=5000)
    print('después de cambiar PIN vuelve al teclado: ok')
    api('/ajustes/pin', {'pin': '1234'}, ta, 'PUT')
    b.close()
print('errores de consola:', errores)
