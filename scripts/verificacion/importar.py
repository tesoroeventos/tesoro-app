# Recorrida de la carga de datos de las planillas. Necesita semilla.sh corriendo y datos/agenda-2026.json.
import sys
from playwright.sync_api import sync_playwright
B = 'http://localhost:3998'
ARCHIVO = 'datos/agenda-2026.json'
errores, ok = [], True
def check(nombre, cond):
    global ok
    print(('OK   ' if cond else 'FALLA'), nombre); ok &= bool(cond)

def pagina(b):
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errores.append(str(e)))
    return ctx, pg

def subir(pg):
    pg.goto(B + '/#/ajustes'); pg.wait_for_selector('h1')
    pg.click('text=Cargar datos de las planillas'); pg.wait_for_selector('input[type=file]', state='attached')
    pg.set_input_files('input[type=file]', ARCHIVO)
    pg.wait_for_selector('.carga-previa')

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx, pg = pagina(b)
    pg.goto(B + '/#/socio'); pg.fill('input[name=usuario]', 'matias'); pg.fill('input[name=clave]', 'clave-matias'); pg.click('button:text-is("Entrar")')
    pg.wait_for_selector('.pestanas')
    subir(pg)
    previa = pg.inner_text('.carga-previa')
    check('la previa dice 11 eventos', '11 eventos' in previa)
    check('avisa los nombres que faltan', 'Guille' in previa and 'Nombres que no están en la app' in previa)
    pg.screenshot(path='/home/claude/verif/i1-previa.png', full_page=True)
    pg.click('.carga-previa button:text-is("Cargar")'); pg.click('dialog button:text-is("Cargar")')
    pg.wait_for_function("document.querySelector('#aviso')?.textContent?.includes('Listo: 11 eventos cargados')", timeout=8000)
    check('avisa que cargó', True)
    pg.goto(B + '/#/'); pg.wait_for_selector('.evento')
    garfios = pg.locator('.evento:has-text("Los Garfios")')
    check('la agenda muestra Los Garfios', garfios.count() == 1)
    texto = garfios.inner_text() if garfios.count() else ''
    check('con Lucas y Nico', 'Lucas' in texto and 'Nico' in texto)
    todo = pg.inner_text('#app')
    check('el sábado 26/12', 'Sábado 26/12' in todo and todo.index('Sábado 26/12') < todo.index('Los Garfios'))
    subir(pg)
    check('subirlo de nuevo reemplaza 11', 'Se reemplazan 11 eventos' in pg.inner_text('.carga-previa'))
    ctx.close()
    ctx, pg = pagina(b)
    pg.goto(B + '/'); pg.wait_for_selector('.teclado')
    for t in '1234': pg.click(f'.teclado button:text-is("{t}")')
    pg.click('.teclado button:text-is("Entrar")'); pg.wait_for_selector('.nombres')
    pg.click('.nombre:has-text("Nico")'); pg.click('text=Ver la agenda'); pg.wait_for_selector('.evento')
    t = pg.inner_text('#app')
    check('el equipo ve los eventos', 'Los Garfios' in t)
    check('sin plata', '$' not in t)
    pg.screenshot(path='/home/claude/verif/i2-equipo.png', full_page=True)
    b.close()
print('errores de página:', errores)
sys.exit(0 if ok and not errores else 1)
