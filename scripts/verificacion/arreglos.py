# Verifica los arreglos de la revisión final: rider que falla al crear y mensaje sin señal estilo iPhone.
import json, urllib.request
from playwright.sync_api import sync_playwright
B = 'http://localhost:3998'
def contar_eventos():
    req = urllib.request.Request(B + '/api/ingreso/admin', data=json.dumps({'usuario': 'matias', 'clave': 'clave-matias'}).encode(), method='POST')
    req.add_header('Content-Type', 'application/json')
    t = json.load(urllib.request.urlopen(req))['token']
    r = urllib.request.Request(B + '/api/eventos?desde=2000-01-01'); r.add_header('Authorization', 'Bearer ' + t)
    return len(json.load(urllib.request.urlopen(r)))
ok = True
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 390, 'height': 844})
    pg.goto(B + '/#/socio'); pg.fill('input[name=usuario]', 'matias'); pg.fill('input[name=clave]', 'clave-matias'); pg.click('button:text-is("Entrar")')
    pg.wait_for_selector('.evento')
    # 1) el rider falla al crear: no debe quedar en "Nuevo evento" con riesgo de duplicar
    antes = contar_eventos()
    pg.route('**/api/eventos/*/rider', lambda route: route.abort())
    pg.goto(B + '/#/evento/nuevo'); pg.wait_for_selector('form')
    pg.fill('input[name=fecha]', '2027-02-05'); pg.fill('input[name=tipo]', 'Prueba rider')
    pg.set_input_files('input[type=file]', files=[{'name': 'r.pdf', 'mimeType': 'application/pdf', 'buffer': b'%PDF'}])
    pg.click('button:text-is("Guardar")'); pg.wait_for_timeout(1200)
    sigue_en_nuevo = pg.locator('h1:text-is("Nuevo evento")').count() > 0
    if sigue_en_nuevo:
        pg.click('button:text-is("Guardar")'); pg.wait_for_timeout(1200)
    creados = contar_eventos() - antes
    print('1) eventos creados con rider fallido:', creados, '| sigue en Nuevo evento:', sigue_en_nuevo)
    ok &= creados == 1 and not sigue_en_nuevo
    pg.unroute('**/api/eventos/*/rider')
    # 2) sin señal en Safari ("Load failed"): mensaje claro
    pg.goto(B + '/#/'); pg.wait_for_selector('.evento')
    pg.evaluate("() => { window.fetch = () => Promise.reject(new TypeError('Load failed')); }")
    pg.evaluate("location.hash = '#/evento/1'"); pg.wait_for_timeout(800)
    texto = pg.inner_text('#app')
    print('2) mensaje sin señal:', 'No hay conexión' in texto, '| crudo:', 'Load failed' in texto)
    ok &= 'No hay conexión' in texto and 'Load failed' not in texto
    b.close()
print('RESULTADO:', 'OK' if ok else 'FALLA')
