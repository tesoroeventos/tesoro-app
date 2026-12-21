# Recorrida de presupuestos de varios días y condiciones para la municipalidad. Necesita semilla.sh corriendo.
import sys
from playwright.sync_api import sync_playwright
B = 'http://localhost:3998'
D = '/home/claude/verif/'
errores, ok = [], True
def check(nombre, cond):
    global ok
    print(('OK   ' if cond else 'FALLA'), nombre); ok &= bool(cond)

def contexto(b):
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errores.append(str(e)))
    return ctx, pg

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx, pg = contexto(b)
    pg.goto(B + '/#/socio'); pg.fill('input[name=usuario]', 'matias'); pg.fill('input[name=clave]', 'clave-matias'); pg.click('button:text-is("Entrar")')
    pg.wait_for_selector('.pestanas')
    pg.goto(B + '/#/presupuesto/nuevo'); pg.wait_for_selector('input[name=tipo]')
    pg.fill('input[name=tipo]', 'Festival del Río'); pg.fill('input[name=cliente]', 'Club Náutico'); pg.fill('input[name=lugar]', 'Costanera')
    pg.fill('input[name=fecha_evento]', '2027-01-09')
    pg.click('button:text-is("Agregar día")'); pg.locator('input.dia-fecha').nth(1).fill('2027-01-10')
    pg.click('button:text-is("Agregar día")'); pg.locator('input.dia-fecha').nth(2).fill('2027-01-11')
    filas = pg.locator('.servicio-fila')
    filas.nth(0).locator('input').nth(0).fill('Sonido'); filas.nth(0).locator('input').nth(1).fill('900.000')
    pg.screenshot(path=D + 'pd1-formulario.png', full_page=True)
    pg.click('button:text-is("Guardar")'); pg.wait_for_selector('.vista-hojas'); pg.wait_for_timeout(400)
    cinta = pg.inner_text('.dp-cinta')
    check('la cinta tiene los tres días', all(x in cinta for x in ['09/01', '10/01', '11/01']) and ' y ' in cinta)
    pg.screenshot(path=D + 'pd2-documento.png', full_page=True)
    pg.click('button:text-is("Confirmar")'); pg.wait_for_selector('.opciones-evento')
    pg.click('dialog button:text-is("Confirmar")'); pg.wait_for_selector('.estado.pre-Confirmado')
    pg.goto(B + '/#/presupuestos'); pg.wait_for_selector('.presu')
    check('la lista muestra +2', '+2' in pg.inner_text('.presu:has-text("Club Náutico")'))
    pg.goto(B + '/#/'); pg.wait_for_selector('.evento')
    dias = pg.locator('.evento:has-text("Festival del Río")')
    check('tres días en la agenda', dias.count() == 3)
    check('el del 10 dice Día 2 de 3', 'Día 2 de 3' in dias.nth(1).inner_text())
    # Condiciones de la muni
    pg.goto(B + '/#/presupuestos/ajustes'); pg.wait_for_selector('textarea[name=formasPagoMuni]')
    pg.fill('textarea[name=formasPagoMuni]', 'Pago a 30 días de presentada la factura.')
    pg.click('button:text-is("Guardar")'); pg.wait_for_selector('text=Nuevo presupuesto')
    pg.goto(B + '/#/presupuesto/nuevo'); pg.wait_for_selector('input[name=tipo]')
    pg.fill('input[name=tipo]', 'Fiesta de la Primavera'); pg.fill('input[name=cliente]', 'Municipalidad de Zárate')
    check('elige las condiciones de la muni sola', pg.input_value('select[name=condiciones]') == 'municipalidad')
    filas.nth(0).locator('input').nth(0).fill('Sonido'); filas.nth(0).locator('input').nth(1).fill('500.000')
    pg.click('button:text-is("Guardar")'); pg.wait_for_selector('.vista-hojas'); pg.wait_for_timeout(400)
    hoja = pg.inner_text('.dp-condiciones')
    check('el PDF lleva las condiciones de la muni', 'Pago a 30 días' in hoja)
    pg.screenshot(path=D + 'pd3-muni.png', full_page=True)
    ctx.close()
    ctx, pg = contexto(b)
    pg.goto(B + '/'); pg.wait_for_selector('.teclado')
    for t in '1234': pg.click(f'.teclado button:text-is("{t}")')
    pg.click('.teclado button:text-is("Entrar")'); pg.wait_for_selector('.nombres')
    pg.click('.nombre:has-text("Nico")'); pg.click('text=Ver la agenda'); pg.wait_for_selector('.evento')
    t = pg.inner_text('#app')
    check('el equipo ve Día 2 de 3', 'Día 2 de 3' in t)
    check('sin plata', '$' not in t)
    b.close()
print('errores de página:', errores)
sys.exit(0 if ok and not errores else 1)
