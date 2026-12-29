# Recorrida de consultas del bot. Necesita semilla.sh corriendo con CLAVE_BOT=clave-bot-prueba.
import sys, json, urllib.request
from playwright.sync_api import sync_playwright
B = 'http://localhost:3998'
D = '/home/claude/verif/'
errores, ok = [], True
def check(nombre, cond):
    global ok
    print(('OK   ' if cond else 'FALLA'), nombre); ok &= bool(cond)
req = urllib.request.Request(B + '/api/consultas', method='POST', headers={'Content-Type': 'application/json', 'X-Clave-Bot': 'clave-bot-prueba'},
    data=json.dumps({'fecha': '2027-02-13', 'numero': '+54 9 3489 123456', 'mensaje': 'Hola, ¿tienen libre el sábado 13 para un cumple de 15?', 'disponibilidad': 'disponible',
      'historial': [{'rol': 'cliente', 'texto': 'Hola, ¿tienen libre el sábado 13 para un cumple de 15?'}]}).encode())
urllib.request.urlopen(req)
for rol, txt in [('bot', 'El sábado 13 está disponible. ¿Dónde sería?'), ('cliente', 'En Campana, somos 150')]:
    urllib.request.urlopen(urllib.request.Request(B + '/api/consultas/mensajes', method='POST', headers={'Content-Type': 'application/json', 'X-Clave-Bot': 'clave-bot-prueba'},
        data=json.dumps({'numero': '+5493489123456', 'rol': rol, 'texto': txt}).encode()))
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errores.append(str(e)))
    pg.goto(B + '/#/socio'); pg.fill('input[name=usuario]', 'matias'); pg.fill('input[name=clave]', 'clave-matias'); pg.click('button:text-is("Entrar")')
    pg.wait_for_selector('.pestanas')
    check('la agenda avisa la consulta', pg.locator('.aviso-consultas:has-text("1 consulta de WhatsApp sin atender")').count() == 1)
    pg.click('.aviso-consultas'); pg.wait_for_selector('.consulta')
    t = pg.inner_text('.consulta')
    check('muestra fecha, disponibilidad y mensaje', 'Sábado 13/02' in t and 'disponible' in t and 'cumple de 15' in t)
    check('el número abre WhatsApp', pg.get_attribute('.consulta a', 'href') == 'https://wa.me/5493489123456')
    check('la charla arranca cerrada', not pg.is_visible('text=En Campana, somos 150'))
    pg.click('summary:has-text("Ver conversación (3 mensajes)")')
    t = pg.inner_text('.conversacion')
    check('la charla muestra quién dijo qué, en orden', t.index('Cliente') < t.index('Bot') < t.index('En Campana, somos 150'))
    pg.screenshot(path=D + 'cq1-consultas.png', full_page=True)
    pg.click('button:text-is("Atendida")'); pg.wait_for_selector('text=No hay consultas sin atender')
    check('atendida pasa abajo', 'Ya atendidas' in pg.inner_text('#app') and pg.locator('.consulta.atendida').count() == 1)
    check('sin texto roto', 'object HTML' not in pg.inner_text('#app'))
    pg.goto(B + '/#/ajustes'); pg.wait_for_selector('text=Avisos en este celular')
    pg.screenshot(path=D + 'cq2-ajustes.png', full_page=True)
    check('la tarjeta de avisos aparece', 'Avisos en este celular' in pg.inner_text('#app'))
    b.close()
    # El equipo no ve el acceso
    b = p.chromium.launch()
    pg = b.new_context(viewport={'width': 390, 'height': 844}).new_page(); pg.on('pageerror', lambda e: errores.append(str(e)))
    pg.goto(B + '/'); pg.wait_for_selector('.teclado')
    for t in '1234': pg.click(f'.teclado button:text-is("{t}")')
    pg.click('.teclado button:text-is("Entrar")'); pg.wait_for_selector('.nombres')
    pg.click('.nombre:has-text("Nico")'); pg.click('text=Ver la agenda'); pg.wait_for_selector('.agenda')
    check('el equipo no ve consultas', 'consulta' not in pg.inner_text('#app').lower())
    b.close()
print('errores de página:', errores)
sys.exit(0 if ok and not errores else 1)
