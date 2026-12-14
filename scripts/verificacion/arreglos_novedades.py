# Arreglos de la revisión de la etapa 2, con mala señal simulada.
import json, urllib.request
from playwright.sync_api import sync_playwright
B = 'http://localhost:3998'
ok = True
def check(nombre, cond):
    global ok
    print(('OK   ' if cond else 'FALLA'), nombre); ok &= bool(cond)
def token():
    req = urllib.request.Request(B + '/api/ingreso/admin', data=json.dumps({'usuario': 'matias', 'clave': 'clave-matias'}).encode(), method='POST')
    req.add_header('Content-Type', 'application/json'); return json.load(urllib.request.urlopen(req))['token']
def api(path, data=None, method='GET'):
    req = urllib.request.Request(B + '/api' + path, data=json.dumps(data).encode() if data is not None else None, method=method)
    req.add_header('Content-Type', 'application/json'); req.add_header('Authorization', 'Bearer ' + token())
    with urllib.request.urlopen(req) as r: b = r.read(); return json.loads(b) if b else None
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 390, 'height': 844})
    errores = []; pg.on('pageerror', lambda e: errores.append(str(e)))
    pg.goto(B + '/#/socio'); pg.fill('input[name=usuario]', 'matias'); pg.fill('input[name=clave]', 'clave-matias'); pg.click('button:text-is("Entrar")')
    pg.wait_for_selector('.pestanas')
    # 1) se cae la conexión al crear: el servidor la guardó, la app no debe decir "no se guardó"
    def cortar_respuesta(route):
        route.fetch(); route.abort()
    pg.route('**/api/novedades', lambda route: cortar_respuesta(route) if route.request.method == 'POST' else route.continue_())
    pg.goto(B + '/#/novedad/nueva'); pg.wait_for_selector('form'); pg.fill('input[name=que]', 'Prueba corte')
    pg.click('button:text-is("Guardar")'); pg.wait_for_selector('.error:not(:empty)')
    texto = pg.inner_text('.error'); print('   mensaje:', texto)
    check('no dice que no se guardó cuando sí se guardó', 'no se guardó' not in texto and 'Novedades' in texto)
    pg.unroute('**/api/novedades')
    # 2) "Marcar hecha" sin señal: el botón vuelve a quedar habilitado
    nid = [n['id'] for n in api('/novedades') if n['que'] == 'Prueba corte'][0]
    pg.goto(B + f'/#/novedad/{nid}'); pg.wait_for_selector('text=Marcar hecha')
    pg.route('**/api/novedades/*/hecha', lambda route: route.abort())
    errores.clear(); pg.click('text=Marcar hecha'); pg.wait_for_timeout(800)
    check('el botón se puede volver a tocar', pg.locator('button:has-text("Marcar hecha")').is_enabled())
    check('sin error de JavaScript', not errores)
    pg.unroute('**/api/novedades/*/hecha')
    # 3) la consulta de las pestañas se cuelga: la agenda igual aparece
    pg.route('**/api/novedades', lambda route: None)  # nunca responde
    pg.evaluate("() => { location.hash = '#/'; }"); pg.wait_for_timeout(2500)
    check('la agenda aparece aunque la consulta de novedades no responda', pg.locator('.evento').count() > 0)
    b.close()
print('RESULTADO:', 'OK' if ok else 'FALLA')
