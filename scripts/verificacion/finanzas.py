import datetime
# Recorrida de Finanzas: pagos del personal, gasto del equipo, cobros, ganancia por socio y pago de deudas.
# Necesita semilla.sh corriendo. Crea un evento ya pasado (12/12/2026) con Nico, Lean, Matias y Lucas.
import json, urllib.request
from playwright.sync_api import sync_playwright
B = 'http://localhost:3998'
D = '/home/claude/verif/'
errores, ok = [], True
def check(nombre, cond):
    global ok
    print(('OK   ' if cond else 'FALLA'), nombre); ok &= bool(cond)
def api(ruta, cuerpo=None, token=None, metodo=None):
    req = urllib.request.Request(B + '/api' + ruta, data=json.dumps(cuerpo).encode() if cuerpo is not None else None,
        headers={'Content-Type': 'application/json', **({'Authorization': 'Bearer ' + token} if token else {})}, method=metodo)
    with urllib.request.urlopen(req) as r: return json.loads(r.read() or 'null')
TA = api('/ingreso/admin', {'usuario': 'matias', 'clave': 'clave-matias'})['token']
personas = {p['nombre']: p['id'] for p in api('/personas', token=TA)}
# El evento es de hace dos días: el equipo solo ve las últimas dos semanas.
HACE_2 = (datetime.date.today() - datetime.timedelta(days=2)).isoformat()
EV = api('/eventos', {'fecha': HACE_2, 'estado': 'Confirmado', 'tipo': 'Casamiento Pérez', 'lugar': 'Salón Los Pinos', 'monto': 1000000,
    'personal': [{'persona_id': personas[n]} for n in ('Nico', 'Lean', 'Matias', 'Lucas')]}, token=TA)['id']

def entrar_socio(b):
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2).new_page()
    pg.on('pageerror', lambda e: errores.append(str(e)))
    pg.goto(B + '/#/socio'); pg.fill('input[name=usuario]', 'matias'); pg.fill('input[name=clave]', 'clave-matias'); pg.click('button:text-is("Entrar")')
    pg.wait_for_selector('.pestanas'); return pg

with sync_playwright() as p:
    b = p.chromium.launch()
    soc = entrar_socio(b)
    soc.wait_for_timeout(500)
    check('burbuja de Finanzas', soc.locator('.pestana:has-text("Finanzas") .burbuja').inner_text() == '1')
    soc.click('.pestana:has-text("Finanzas")'); soc.wait_for_selector('.resumen-mes')
    check('acceso Para cargar pagos con 1', soc.locator('.acceso:has-text("Para cargar pagos") .acceso-numero').inner_text() == '1')
    soc.click('text=Para cargar pagos'); soc.wait_for_selector('input[aria-label="Monto de Nico"]')
    check('socios no aparecen para cargar', soc.locator('input[aria-label="Monto de Matias"]').count() == 0)
    soc.fill('input[aria-label="Monto de Nico"]', '80000'); soc.fill('input[aria-label="Monto de Lean"]', '60.000')
    soc.screenshot(path=D + 'f1-para-cargar.png', full_page=True)
    soc.click('button:text-is("Guardar")'); soc.wait_for_selector('text=No hay pagos para cargar')

    # Nico carga un gasto de combustible con foto
    eq = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2).new_page()
    eq.on('pageerror', lambda e: errores.append(str(e)))
    eq.goto(B + '/'); eq.wait_for_selector('.teclado')
    for t in '1234': eq.click(f'.teclado button:text-is("{t}")')
    eq.click('.teclado button:text-is("Entrar")'); eq.click('.nombre:has-text("Nico")'); eq.click('text=Ver la agenda')
    eq.wait_for_selector('.evento')
    eq.click('text=Ver los eventos de las últimas dos semanas'); eq.wait_for_selector('text=Casamiento Pérez')
    eq.click('.evento:has-text("Casamiento Pérez")'); eq.wait_for_selector('text=Mis gastos')
    eq.click('text=Cargar un gasto'); eq.select_option('select[aria-label="Concepto"]', 'Combustible')
    eq.fill('input[aria-label="Monto del gasto"]', '25.000'); eq.set_input_files('dialog input[type=file]', '/tmp/foto.jpg')
    eq.screenshot(path=D + 'f2-gasto-equipo.png')
    eq.click('dialog button:text-is("Cargar gasto")'); eq.wait_for_selector('.gasto-fila')
    texto = eq.inner_text('#app')
    check('Nico ve su gasto para aprobar', 'Combustible' in texto and 'Para aprobar' in texto and '$ 25.000' in texto)
    check('Nico no ve otros montos', not any(x in texto for x in ('1.000.000', '80.000', '60.000')))
    eq.screenshot(path=D + 'f3-mis-gastos.png', full_page=True)

    # El socio aprueba, carga su propio gasto y los cobros
    soc.click('.pestana:has-text("Finanzas")'); soc.wait_for_selector('.resumen-mes')
    check('acceso Gastos para aprobar con 1', soc.locator('.acceso:has-text("Gastos para aprobar") .acceso-numero').inner_text() == '1')
    soc.click('text=Gastos para aprobar'); soc.wait_for_selector('.gasto-fila')
    soc.click('button:text-is("Ver ticket")'); soc.wait_for_selector('dialog img')
    check('el socio ve el ticket', soc.locator('dialog img').evaluate('i => i.naturalWidth') == 400)
    soc.click('dialog button:text-is("Cerrar")')
    soc.click('button:text-is("Aprobar")'); soc.wait_for_selector('text=No hay gastos esperando')
    soc.goto(B + f'/#/finanzas/evento/{EV}'); soc.wait_for_selector('.cuenta')
    soc.click('button:text-is("Cargar gasto")'); soc.select_option('select[aria-label="A nombre de"]', label='Matias (lo puso de su bolsillo)')
    soc.select_option('select[aria-label="Concepto"]', 'Comida'); soc.fill('input[aria-label="Monto del gasto"]', '20000')
    soc.click('dialog button:text-is("Cargar gasto")'); soc.wait_for_timeout(600)
    soc.fill('input[aria-label="Fecha del cobro"]', '2026-11-20'); soc.fill('input[aria-label="Monto cobrado"]', '300000'); soc.fill('input[aria-label="Nota del cobro"]', 'Seña')
    soc.click('button:text-is("Agregar cobro")'); soc.wait_for_selector('.estado.cobro-Parcial')
    soc.fill('input[aria-label="Monto cobrado"]', '700.000'); soc.fill('input[aria-label="Nota del cobro"]', 'Saldo')
    soc.click('button:text-is("Agregar cobro")'); soc.wait_for_selector('.estado.cobro-Cobrado')
    cuenta = soc.inner_text('.cuenta')
    # 1.000.000 − 140.000 − 45.000 = 815.000; a cada socio 407.500. Los 20.000 que puso Matias van en "A devolver a socios".
    check('ganancia 815.000', '$ 815.000' in cuenta)
    check('Matias y Lucas 407.500', 'Le toca a Matias\n$ 407.500' in cuenta.replace('\t', '\n') and 'Le toca a Lucas\n$ 407.500' in cuenta.replace('\t', '\n'))
    soc.screenshot(path=D + 'f4-evento.png', full_page=True)

    # Resumen del mes
    soc.click('.pestana:has-text("Finanzas")'); soc.wait_for_selector('.resumen-mes')
    check('resumen con la ganancia', soc.inner_text('.resumen-ganancia') == '$ 815.000')
    check('cobrado 1.000.000', '$ 1.000.000' in soc.inner_text('.datos-mes'))
    soc.screenshot(path=D + 'f5-resumen.png', full_page=True)

    # Pagar todo a Nico (80.000 + 25.000)
    soc.click('.acceso:has-text("A pagar al personal")'); soc.wait_for_selector('.persona:has-text("Nico")')
    check('a Nico se le deben 105.000', '$ 105.000' in soc.inner_text('.persona:has-text("Nico")'))
    check('a los socios no figura deuda', soc.locator('.persona:has-text("Matias")').count() == 0)
    soc.click('.persona:has-text("Nico")'); soc.wait_for_selector('text=Pagar todo')
    soc.screenshot(path=D + 'f6-deuda.png', full_page=True)
    soc.click('button:text-is("Pagar todo")'); soc.click('dialog button:text-is("Marcar pagado")')
    soc.wait_for_selector('.persona:has-text("Lean")')
    check('Nico desaparece de la lista', soc.locator('.persona:has-text("Nico")').count() == 0)

    # Detalle del evento en la agenda: el formulario ya no tiene montos por persona
    soc.goto(B + f'/#/evento/{EV}/editar'); soc.wait_for_selector('form')
    check('formulario sin montos por persona', soc.locator('input[aria-label^="Monto de"]').count() == 0)
    soc.goto(B + '/#/ajustes'); soc.wait_for_selector('.persona')
    check('ajustes sin tarifa', 'Tarifa' not in soc.inner_text('#app'))
    eq.reload(); eq.wait_for_selector('text=Mis gastos'); eq.wait_for_timeout(300)
    check('Nico ve su gasto aprobado', 'Aprobado' in eq.inner_text('#app'))

    # Gasto general del mes: baja la ganancia
    soc.goto(B + '/#/finanzas'); soc.wait_for_selector('.resumen-mes')
    antes = soc.inner_text('.resumen-ganancia')
    soc.click('button:text-is("Cargar gasto general")')
    soc.fill('dialog input[aria-label="Concepto del gasto general"]', 'Monotributo')
    soc.select_option('dialog select[aria-label="Categoría"]', 'Impuestos')
    soc.fill('dialog input[aria-label="Monto del gasto general"]', '100.000')
    soc.select_option('dialog select[aria-label="Lo pagó"]', label='Lucas, de su bolsillo')
    soc.click('dialog button:text-is("Cargar gasto")'); soc.wait_for_selector('.gastos-generales .gasto-fila')
    despues = soc.inner_text('.resumen-ganancia')
    num = lambda t: int(t.replace('$', '').replace('.', '').replace('-', '').strip()) * (-1 if '-' in t else 1)
    check('el gasto general baja la ganancia en 100.000', num(antes) - num(despues) == 100000)
    check('aparece en la lista con quién lo pagó', 'Lo pagó Lucas' in soc.inner_text('.gastos-generales'))
    soc.screenshot(path=D + 'f8-gastos-generales.png', full_page=True)
    b.close()
check('sin errores de JavaScript', not errores)
print('RESULTADO:', 'OK' if ok else 'FALLA', errores)
