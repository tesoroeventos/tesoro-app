# Recorrida de "A devolver a socios". Necesita semilla.sh corriendo.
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
    pg.goto(B + '/#/finanzas'); pg.wait_for_selector('.resumen-mes')
    pg.click('button:text-is("Cargar gasto general")')
    pg.fill('dialog input[aria-label="Concepto del gasto general"]', 'Monotributo')
    pg.fill('dialog input[aria-label="Monto del gasto general"]', '62.400')
    pg.select_option('dialog select[aria-label="Lo pagó"]', label='Lucas, de su bolsillo')
    pg.click('dialog button:text-is("Cargar gasto")'); pg.wait_for_selector('.gastos-generales .gasto-fila')
    acceso = pg.locator('.acceso:has-text("A devolver a socios")')
    check('aparece A devolver a socios con el total', acceso.count() == 1 and '62.400' in acceso.inner_text())
    resumen = pg.inner_text('.resumen-mes')
    check('Le toca a nunca negativo', '-31.200' not in resumen)
    pg.screenshot(path=D + 'dv1-finanzas.png', full_page=True)
    acceso.click(); pg.wait_for_selector('h1:text-is("A devolver a socios")')
    check('Lucas con 62.400', '62.400' in pg.inner_text('.persona:has-text("Lucas")'))
    pg.click('.persona:has-text("Lucas")'); pg.wait_for_selector('button:text-is("Marcar devuelto")')
    check('el detalle dice qué pagó', 'Monotributo' in pg.inner_text('#app'))
    pg.click('button:text-is("Marcar devuelto")'); pg.click('dialog button:text-is("Marcar devuelto")')
    pg.wait_for_selector('h1:text-is("A devolver a socios")'); pg.wait_for_timeout(300)
    check('después de devolver no queda nada', 'No hay nada para devolver' in pg.inner_text('#app'))
    b.close()
print('errores de página:', errores)
sys.exit(0 if ok and not errores else 1)
