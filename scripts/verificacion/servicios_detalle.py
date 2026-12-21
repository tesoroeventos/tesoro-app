# Recorrida de servicios con detalle. Necesita semilla.sh corriendo.
import sys
from playwright.sync_api import sync_playwright
B = 'http://localhost:3998'
D = '/home/claude/verif/'
errores, ok = [], True
def check(nombre, cond):
    global ok
    print(('OK   ' if cond else 'FALLA'), nombre); ok &= bool(cond)
RENGLONES = [('Sonido e iluminación', '3000000'), ('Sistema Line Array 4 x lado + Subs', ''), ('Cabezales moviles', ''), ('Par leds', ''),
             ('Consolas de sonido e iluminacion', ''), ('Operacion tecnica de sonido e iluminacion', '')]
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errores.append(str(e)))
    pg.goto(B + '/#/socio'); pg.fill('input[name=usuario]', 'matias'); pg.fill('input[name=clave]', 'clave-matias'); pg.click('button:text-is("Entrar")')
    pg.wait_for_selector('.pestanas')
    # Primero: el primer renglón sin precio da el error del diseño
    pg.goto(B + '/#/presupuesto/nuevo'); pg.wait_for_selector('input[name=tipo]')
    pg.fill('input[name=tipo]', 'Prueba'); pg.locator('.servicio-fila').nth(0).locator('input').nth(0).fill('Par leds')
    pg.click('button:text-is("Guardar")'); pg.wait_for_timeout(300)
    check('el primer renglón sin precio pide el precio del título', 'el primer renglón es el título del servicio' in pg.inner_text('.error'))
    pg.goto(B + '/#/presupuestos'); pg.wait_for_selector('text=Nuevo presupuesto')
    pg.goto(B + '/#/presupuesto/nuevo'); pg.wait_for_selector('input[name=tipo]')
    pg.fill('input[name=tipo]', 'Fiesta de la Primavera'); pg.fill('input[name=cliente]', 'Club Náutico'); pg.fill('input[name=fecha_evento]', '2027-03-21')
    filas = pg.locator('.servicio-fila')
    check('sin título no se ofrece agregar detalle', not pg.locator('button:text-is("Agregar detalle")').is_visible())
    for i, (d, m) in enumerate(RENGLONES):
        if i: pg.click('button:text-is("Agregar detalle")')
        filas.nth(i).locator('input').nth(0).fill(d)
        if m: filas.nth(i).locator('input').nth(1).fill(m)
    check('el detalle nuevo no muestra precio', not filas.nth(1).locator('input').nth(1).is_visible())
    check('cinco renglones corridos como detalle', pg.locator('.servicio-fila.detalle').count() == 5)
    check('total en vivo', pg.inner_text('.total-vivo strong') == '$ 3.000.000')
    pg.screenshot(path=D + 'sd1-formulario.png', full_page=True)
    pg.click('button:text-is("Guardar")'); pg.wait_for_selector('.vista-hojas'); pg.wait_for_timeout(400)
    check('un servicio en el PDF', pg.locator('.dp-servicio').count() == 1)
    check('con cinco renglones de detalle', pg.locator('.dp-detalle').count() == 5)
    check('total del PDF', '$ 3.000.000' in pg.inner_text('.dp-hoja'))
    pg.screenshot(path=D + 'sd2-documento.png', full_page=True)
    pg.click('text=Editar'); pg.wait_for_selector('.servicio-fila')
    check('al editar vuelven los 6 renglones', pg.locator('.servicio-fila').count() == 6 and pg.locator('.servicio-fila.detalle').count() == 5)
    pg.click('button:text-is("Guardar")'); pg.wait_for_selector('.vista-hojas'); pg.wait_for_timeout(400)
    check('guardar sin cambios no pierde ni duplica el detalle', pg.locator('.dp-detalle').count() == 5)
    # Quitar un título se lleva su detalle
    pg.click('text=Editar'); pg.wait_for_selector('.servicio-fila')
    pg.click('text=Agregar servicio'); filas.nth(6).locator('input').nth(0).fill('Pantalla'); filas.nth(6).locator('input').nth(1).fill('500000')
    pg.click('button:text-is("Agregar detalle")'); filas.nth(7).locator('input').nth(0).fill('Pantalla 3x2')
    filas.nth(6).locator('button.quitar').click()
    check('quitar un título se lleva su detalle', pg.locator('.servicio-fila').count() == 6 and pg.inner_text('.total-vivo strong') == '$ 3.000.000')
    b.close()
print('errores de página:', errores)
sys.exit(0 if ok and not errores else 1)
