# Recorrida de Presupuestos: ajustes, presupuesto con pantalla, PDF, confirmar creando evento, duplicar.
import re, subprocess
from playwright.sync_api import sync_playwright
B = 'http://localhost:3998'
D = '/home/claude/verif/'
errores, ok = [], True
def check(nombre, cond):
    global ok
    print(('OK   ' if cond else 'FALLA'), nombre); ok &= bool(cond)
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, accept_downloads=True)
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errores.append(str(e)))
    pg.goto(B + '/#/socio'); pg.fill('input[name=usuario]', 'matias'); pg.fill('input[name=clave]', 'clave-matias'); pg.click('button:text-is("Entrar")')
    pg.wait_for_selector('.pestanas')
    check('socio ve 4 pestañas', pg.locator('.pestana').count() == 4)
    pg.click('.pestana:has-text("Presupuestos")'); pg.wait_for_selector('text=Nuevo presupuesto')
    pg.screenshot(path=D + 'p0-lista-vacia.png')

    # Ajustes
    pg.click('a[aria-label="Ajustes de presupuestos"]'); pg.wait_for_selector('input[name=proximoNumero]')
    check('próximo número arranca en 160', pg.input_value('input[name=proximoNumero]') == '160')
    pg.fill('input[name=matias]', '11 5555-1234'); pg.fill('input[name=lucas]', '11 5555-5678'); pg.fill('input[name=instagram]', 'tesoroeventos')
    pg.fill('textarea[name=vigencia]', 'Este presupuesto vale por 15 días desde la fecha de emisión.')
    pg.fill('textarea[name=reserva]', 'La fecha queda reservada con una seña del 30 %.')
    pg.fill('textarea[name=cancelacion]', 'Si el evento se cancela, la seña no se devuelve.')
    pg.fill('textarea[name=formasPago]', 'Efectivo o transferencia. El saldo se paga antes de empezar el armado.')
    pg.fill('textarea[name=items]', 'Resolución: 1920 x 1080 (16:9)\nFormato de video: MP4 (H.264), hasta 60 cuadros por segundo\nImágenes: JPG o PNG en la misma resolución\nEntrega: por WhatsApp o Google Drive, hasta 48 h antes del evento\nTraer una copia en pendrive el día del evento')
    pg.screenshot(path=D + 'p1-ajustes.png', full_page=True)
    pg.click('button:text-is("Guardar")'); pg.wait_for_selector('text=Nuevo presupuesto')

    # Nuevo presupuesto con pantalla
    pg.click('text=Nuevo presupuesto'); pg.wait_for_selector('input[name=tipo]')
    pg.fill('input[name=tipo]', 'Cumpleaños de 50'); pg.fill('input[name=cliente]', 'Familia Gómez')
    pg.fill('input[name=lugar]', 'Quinta La Esperanza, Escobar'); pg.fill('input[name=fecha_evento]', '2027-02-06')
    filas = pg.locator('.servicio-fila')
    filas.nth(0).locator('input').nth(0).fill('Sonido e iluminación'); filas.nth(0).locator('input').nth(1).fill('650.000')
    pg.click('text=Agregar servicio')
    filas.nth(1).locator('input').nth(0).fill('Pantalla LED 3x2'); filas.nth(1).locator('input').nth(1).fill('300000')
    pg.click('text=Agregar servicio')
    filas.nth(2).locator('input').nth(0).fill('DJ con equipo propio'); filas.nth(2).locator('input').nth(1).fill('180000')
    pg.fill('input[name=descuento]', '30.000')
    check('total en vivo', pg.inner_text('.total-vivo strong') == '$ 1.100.000')
    check('avisa que va la lámina', 'lleva la lámina' in pg.inner_text('#app'))
    pg.screenshot(path=D + 'p2-form.png', full_page=True)
    pg.click('button:text-is("Guardar")'); pg.wait_for_selector('.vista-hojas'); pg.wait_for_timeout(500)
    check('número 00160', 'Presupuesto 00160' in pg.inner_text('h1'))
    check('trae la lámina', pg.locator('.vista-hojas .hoja').count() == 2)
    check('sin advertencias de datos faltantes', pg.locator('.advertencia').count() == 0)
    pg.screenshot(path=D + 'p3-documento.png', full_page=True)

    # PDF
    with pg.expect_download(timeout=30000) as d: pg.click('text=Compartir PDF')
    dl = d.value
    ruta = '/tmp/verif/presupuesto.pdf'; dl.save_as(ruta)
    check('nombre del PDF', dl.suggested_filename == 'Presupuesto-00160-Familia-Gomez.pdf')
    check('el archivo es un PDF', open(ruta, 'rb').read(4) == b'%PDF')
    subprocess.run(['pdftoppm', '-r', '80', '-png', ruta, D + 'p4-pdf'], check=True)
    paginas = subprocess.run(['pdfinfo', ruta], capture_output=True, text=True).stdout
    check('PDF de 2 hojas A4', re.search(r'Pages:\s+2\b', paginas) and 'A4' in paginas)

    # Confirmar creando evento
    pg.click('button:text-is("Confirmar")'); pg.wait_for_selector('.opciones-evento')
    check('propone crear evento nuevo', pg.locator('input[name=evento-destino][value=""]').is_checked())
    pg.screenshot(path=D + 'p5-confirmar.png')
    pg.click('dialog button:text-is("Confirmar")'); pg.wait_for_selector('.estado.pre-Confirmado')
    check('queda Confirmado', 'Confirmado' in pg.inner_text('.detalle'))
    pg.click('text=Ver el evento'); pg.wait_for_selector('.datos')
    check('evento con el monto', '$ 1.100.000' in pg.inner_text('.datos') and 'Cumpleaños de 50' in pg.inner_text('h1'))
    pg.click('text=Editar evento'); pg.wait_for_selector('form')
    check('monto de solo lectura en el evento', pg.locator('input[name=monto]').count() == 0 and 'Lo pone el presupuesto 00160' in pg.inner_text('form'))
    pg.click('button:text-is("Guardar")'); pg.wait_for_selector('.datos')
    check('guardar el evento no toca el monto', '$ 1.100.000' in pg.inner_text('.datos'))
    pg.click('.pestana:has-text("Agenda")'); pg.wait_for_selector('.evento')
    check('aparece en la agenda', 'Cumpleaños de 50' in pg.inner_text('#app'))

    # Duplicar
    pg.click('.pestana:has-text("Presupuestos")'); pg.wait_for_selector('.presu')
    pg.screenshot(path=D + 'p6-lista.png')
    pg.click('.presu'); pg.wait_for_selector('text=Duplicar'); pg.click('text=Duplicar')
    pg.wait_for_selector('text=Editar 00161')
    check('la copia trae los servicios', pg.locator('.servicio-fila').count() == 3)
    pg.click('button:text-is("Guardar")'); pg.wait_for_selector('.vista-hojas')
    check('la copia queda Presupuestado', 'Presupuestado' in pg.inner_text('.detalle'))

    # El equipo sigue con dos pestañas y no entra a presupuestos
    eq = b.new_context(viewport={'width': 390, 'height': 844}).new_page()
    eq.on('pageerror', lambda e: errores.append(str(e)))
    eq.goto(B + '/'); eq.wait_for_selector('.teclado')
    for t in '1234': eq.click(f'.teclado button:text-is("{t}")')
    eq.click('.teclado button:text-is("Entrar")'); eq.click('.nombre:has-text("Nico")'); eq.click('text=Ver la agenda')
    eq.wait_for_selector('.pestanas')
    check('equipo ve 2 pestañas', eq.locator('.pestana').count() == 2)
    eq.goto(B + '/#/presupuestos'); eq.wait_for_selector('.evento')
    check('equipo no ve presupuestos', 'Presupuesto' not in eq.inner_text('#app') and '1.100.000' not in eq.inner_text('#app'))
    b.close()
check('sin errores de JavaScript', not errores)
print('RESULTADO:', 'OK' if ok else 'FALLA', errores)
