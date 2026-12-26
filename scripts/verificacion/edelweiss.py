# Recorrida de eventos del salón Edelweiss. Necesita semilla.sh corriendo.
import sys
from playwright.sync_api import sync_playwright
B = 'http://localhost:3998'
D = '/home/claude/verif/'
errores, ok = [], True
def check(nombre, cond):
    global ok
    print(('OK   ' if cond else 'FALLA'), nombre); ok &= bool(cond)
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errores.append(str(e)))
    pg.goto(B + '/#/socio'); pg.fill('input[name=usuario]', 'matias'); pg.fill('input[name=clave]', 'clave-matias'); pg.click('button:text-is("Entrar")')
    pg.wait_for_selector('.pestanas')
    pg.goto(B + '/#/evento/nuevo'); pg.wait_for_selector('input[name=tipo]')
    pg.fill('input[name=fecha]', '2027-02-13'); pg.fill('input[name=tipo]', 'Cumple de 15 Sofía'); pg.fill('input[name=lugar]', 'Edelweiss')
    check('la casilla se tilda sola', pg.is_checked('input[name=edelweiss]'))
    check('se oculta el monto', not pg.locator('input[name=monto]').is_visible())
    pg.screenshot(path=D + 'ed1-formulario.png', full_page=True)
    pg.click('button:text-is("Guardar")'); pg.wait_for_selector('h1:text-is("Cumple de 15 Sofía")')
    check('el detalle dice que no es de Tesoro', 'no es de Tesoro' in pg.inner_text('#app'))
    pg.goto(B + '/#/'); pg.wait_for_selector('.evento')
    tarjeta = pg.locator('.evento.edelweiss:has-text("Cumple de 15 Sofía")')
    check('la tarjeta va con otro color y la etiqueta', tarjeta.count() == 1 and 'Edelweiss' in tarjeta.inner_text())
    check('sin monto en la tarjeta', 'Falta monto' not in tarjeta.inner_text())
    pg.screenshot(path=D + 'ed2-agenda.png', full_page=True)
    b.close()
print('errores de página:', errores)
sys.exit(0 if ok and not errores else 1)
