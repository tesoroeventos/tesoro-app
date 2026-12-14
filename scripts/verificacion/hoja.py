# Recorrida de la hoja de ruta. Necesita semilla.sh corriendo.
# Partes: catálogos (Task 3), editor (Task 4), plano y luces (Task 5), equipo (Task 6), PDF (Task 7).
# Uso: python3 scripts/verificacion/hoja.py [catalogos editor plano equipo pdf]
import sys, json, re, subprocess, urllib.request
from playwright.sync_api import sync_playwright
B = 'http://localhost:3998'
D = '/home/claude/verif/'
PARTES = sys.argv[1:] or ['catalogos', 'editor', 'plano', 'equipo', 'pdf']
PARTES = [x for x in PARTES if x in globals() or True]
errores, ok = [], True
def check(nombre, cond):
    global ok
    print(('OK   ' if cond else 'FALLA'), nombre); ok &= bool(cond)

def pagina(b, **extra):
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, **extra)
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errores.append(str(e)))
    return ctx, pg

def socio(b, **extra):
    ctx, pg = pagina(b, **extra)
    pg.goto(B + '/#/socio'); pg.fill('input[name=usuario]', 'matias'); pg.fill('input[name=clave]', 'clave-matias'); pg.click('button:text-is("Entrar")')
    pg.wait_for_selector('.pestanas'); return ctx, pg

def api(ruta, cuerpo=None, metodo=None):
    tok = api.token if hasattr(api, 'token') else None
    if tok is None:
        r = urllib.request.Request(B + '/api/ingreso/admin', data=json.dumps({'usuario': 'matias', 'clave': 'clave-matias'}).encode(), headers={'Content-Type': 'application/json'})
        api.token = tok = json.loads(urllib.request.urlopen(r).read())['token']
    r = urllib.request.Request(B + '/api' + ruta, data=json.dumps(cuerpo).encode() if cuerpo is not None else None, method=metodo,
                               headers={'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tok})
    with urllib.request.urlopen(r) as res: return json.loads(res.read() or 'null')

ESTADO = {}
def evento_hoja():
    if 'ev' not in ESTADO:
        ps = {p['nombre']: p['id'] for p in api('/personas')}
        ESTADO['ev'] = api('/eventos', {'fecha': '2027-02-20', 'estado': 'Confirmado', 'tipo': 'Corporativo Tecmaco', 'cliente': 'Tecmaco', 'lugar': 'Carpa de 20 m',
            'servicio': 'Sonido, luces y pantalla', 'personal': [{'persona_id': ps['Nico']}, {'persona_id': ps['Augusto']}]})['id']
    return ESTADO['ev']

def esperar_guardado(pg):
    pg.wait_for_function("document.querySelector('.guardado-estado')?.textContent === 'Guardado'", timeout=8000)

def editor(b):
    ev = evento_hoja()
    ctx, pg = socio(b)
    pg.goto(B + f'/#/evento/{ev}'); pg.wait_for_selector('h1')
    pg.click('text=Armar hoja de ruta'); pg.wait_for_selector('.pestanas-hoja')
    pg.fill('input[aria-label="Dirección"]', 'Ruta 9 km 80, Campana'); esperar_guardado(pg)
    check('falta completar avisa el contacto', 'Contacto en el lugar' in pg.inner_text('.falta'))
    pg.click('.pestanas-hoja button:text-is("Horarios")')
    dia = pg.locator('select[aria-label="Día de Carga en depósito"]')
    dia.select_option('-2')
    check('la fecha del día se calcula', 'Jue 18/02' in dia.locator('option[value="-2"]').inner_text())
    pg.fill('input[aria-label="Hora de Carga en depósito"]', '09:00')
    pg.click('.pestanas-hoja button:text-is("Equipo")')
    check('quiénes arman trae el personal del evento', 'Nico' in pg.inner_text('.arman-vivo') and 'Augusto' in pg.inner_text('.arman-vivo'))
    pg.click('text=Agregar alguien de afuera'); pg.fill('input[aria-label="Nombre de afuera 1"]', 'Javier')
    pg.fill('input[aria-label="Responsable"]', 'Nico'); esperar_guardado(pg)
    pg.screenshot(path=D + 'h2-equipo.png', full_page=True)
    pg.reload(); pg.wait_for_selector('.pestanas-hoja')
    pg.click('.pestanas-hoja button:text-is("Equipo")')
    check('lo cargado queda guardado', pg.input_value('input[aria-label="Responsable"]') == 'Nico' and pg.input_value('input[aria-label="Nombre de afuera 1"]') == 'Javier')
    pg.click('.pestanas-hoja button:text-is("Horarios")')
    check('el día y la hora quedan', pg.input_value('select[aria-label="Día de Carga en depósito"]') == '-2' and pg.input_value('input[aria-label="Hora de Carga en depósito"]') == '09:00')
    pg.screenshot(path=D + 'h3-horarios.png', full_page=True)
    pg.click('button:text-is("Publicar")'); pg.wait_for_selector('#aviso:has-text("Publicada")')
    check('queda publicada', 'Publicada' in pg.inner_text('.estado-hoja'))

    # Sin señal: lo cargado queda en el celular y se manda al volver
    pg.click('.pestanas-hoja button:text-is("Datos")')
    ctx.set_offline(True)
    pg.fill('input[aria-label="Contacto en el lugar"]', 'Rosa 11 5555-0000')
    pg.wait_for_function("document.querySelector('.guardado-estado')?.textContent.startsWith('Sin señal')", timeout=8000)
    pg.close(); ctx.set_offline(False)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errores.append(str(e)))
    pg.goto(B + f'/#/evento/{ev}/hoja/editar'); pg.wait_for_selector('.pestanas-hoja'); esperar_guardado(pg)
    check('lo cargado sin señal vuelve', pg.input_value('input[aria-label="Contacto en el lugar"]') == 'Rosa 11 5555-0000')
    check('y llega al servidor', api(f'/eventos/{ev}/hoja')['borrador']['contacto'] == 'Rosa 11 5555-0000')
    check('con cambios sin publicar', 'sin publicar' in pg.inner_text('.estado-hoja'))

    # Dos socios a la vez
    ctx2, otro = socio(b)
    otro.goto(B + f'/#/evento/{ev}/hoja/editar'); otro.wait_for_selector('.pestanas-hoja')
    otro.fill('input[aria-label="Dirección"]', 'Ruta 9 km 81'); esperar_guardado(otro)
    pg.fill('input[aria-label="Contacto en el lugar"]', 'Rosa (encargada) 11 5555-0000')
    pg.wait_for_selector('#aviso:has-text("Otro socio cambió esta hoja")')
    pg.screenshot(path=D + 'h4-conflicto.png')
    check('conflicto en vivo: carga la versión del otro', pg.input_value('input[aria-label="Dirección"]') == 'Ruta 9 km 81')
    esperar_guardado(pg)
    h = api(f'/eventos/{ev}/hoja')['borrador']
    check('lo del otro no se pisa', h['direccion'] == 'Ruta 9 km 81')
    pg.fill('input[aria-label="Contacto en el lugar"]', 'Rosa (encargada) 11 5555-0000'); esperar_guardado(pg)
    otro.reload(); otro.wait_for_selector('.pestanas-hoja')
    check('el otro ve lo último', otro.input_value('input[aria-label="Contacto en el lugar"]') == 'Rosa (encargada) 11 5555-0000'
          and otro.input_value('input[aria-label="Dirección"]') == 'Ruta 9 km 81')
    ctx2.close(); ctx.close()

def asegurar_hoja():
    ev = evento_hoja()
    try: api(f'/eventos/{ev}/hoja')
    except Exception: api(f'/eventos/{ev}/hoja', {}, 'POST')
    if not any(l['nombre'] == 'Beam' for l in api('/catalogos/luces')):
        api('/catalogos/luces', {'nombre': 'Beam', 'sigla': 'B', 'color': '#7F77DD'})
    return ev

def plano(b):
    ev = asegurar_hoja()
    ctx, pg = socio(b)
    pg.goto(B + f'/#/evento/{ev}/hoja/editar'); pg.wait_for_selector('.pestanas-hoja')
    pg.click('.pestanas-hoja button:text-is("Plano")'); pg.wait_for_selector('#cajaPlano svg')
    pg.click('.paleta button:text-is("Tarima")'); pg.click('.paleta button:text-is("PA")')
    pg.fill('input[aria-label="Nombre en el plano"]', 'QSC <1> & "izq"')
    esperar_guardado(pg)
    antes = [i for i in api(f'/eventos/{ev}/hoja')['borrador']['plano']['items'] if i['t'] == 'pa'][0]['x']
    caja = pg.locator('#cajaPlano g[data-id]').nth(1).bounding_box()
    pg.mouse.move(caja['x'] + caja['width'] / 2, caja['y'] + caja['height'] / 2); pg.mouse.down()
    pg.mouse.move(caja['x'] + caja['width'] / 2 + 60, caja['y'] + caja['height'] / 2 + 10, steps=6); pg.mouse.up()
    esperar_guardado(pg)
    pa = [i for i in api(f'/eventos/{ev}/hoja')['borrador']['plano']['items'] if i['t'] == 'pa'][0]
    check('arrastrar mueve la PA', pa['x'] > antes)
    check('el nombre se ve tal cual en el plano', 'QSC <1> & "izq"' in pg.inner_text('#cajaPlano'))
    pg.screenshot(path=D + 'h5-plano.png', full_page=True)
    pg.click('.pestanas-hoja button:text-is("Luces")')
    pg.click('button:has-text("Agregar truss")')
    pg.fill('input[aria-label="Nombre de la estructura 1"]', 'Truss central')
    pg.select_option('select[aria-label="Tipo de luz para la estructura 1"]', label='Beam')
    pg.fill('input[aria-label="Cantidad para la estructura 1"]', '4'); pg.click('button:text-is("Agregar luces")')
    pg.click('button[aria-label="Luz 1"]'); pg.fill('dialog input[aria-label="Address"]', '17'); pg.click('dialog button:text-is("Siguiente luz")')
    pg.click('dialog button:text-is("Borrar luz")') if False else None
    pg.keyboard.press('Escape')
    esperar_guardado(pg)
    pg.click('text=Ver cómo sale la planta')
    pg.screenshot(path=D + 'h6-luces.png', full_page=True)
    pg.reload(); pg.wait_for_selector('.pestanas-hoja')
    pg.click('.pestanas-hoja button:text-is("Luces")')
    check('la luz 1 queda con su address', '1.017' in pg.inner_text('button[aria-label="Luz 1"]'))
    check('hay 4 luces', pg.locator('.luz').count() == 4)
    pg.click('.pestanas-hoja button:text-is("Datos")')
    check('falta completar cuenta las luces sin address', '3 de 4 luces sin address' in pg.inner_text('.falta'))
    ctx.close()

def entrar_equipo(b, nombre='Nico', **extra):
    ctx, pg = pagina(b, **extra)
    pg.goto(B + '/'); pg.wait_for_selector('.teclado')
    for t in '1234': pg.click(f'.teclado button:text-is("{t}")')
    pg.click('.teclado button:text-is("Entrar")'); pg.click(f'.nombre:has-text("{nombre}")'); pg.click('text=Ver la agenda')
    pg.wait_for_selector('.evento'); return ctx, pg

def equipo(b):
    ev = asegurar_hoja()
    if not any(q['nombre'] == 'PA QSC KC12' for q in api('/catalogos/equipos')):
        api('/catalogos/equipos', {'categoria': 'Sonido', 'nombre': 'PA QSC KC12'})
    ctx, pg = socio(b)
    pg.goto(B + f'/#/evento/{ev}/hoja/editar'); pg.wait_for_selector('.pestanas-hoja')
    pg.click('.pestanas-hoja button:text-is("Lista")')
    pg.click('text=Agregar del catálogo'); pg.click('dialog button:has-text("PA QSC KC12")'); pg.click('dialog button:text-is("Listo")')
    pg.fill('input[aria-label="Cantidad de PA QSC KC12"]', '2')
    pg.fill('input[aria-label="Renglón nuevo"]', 'Alargues'); pg.click('button:text-is("Agregar renglón")')
    esperar_guardado(pg)
    pg.screenshot(path=D + 'h7-lista.png', full_page=True)
    pg.click('.barra-hoja button'); pg.wait_for_selector('#aviso:has-text("Publicada")')
    pg.click('text=Vista del equipo'); pg.wait_for_selector('.lectura-hoja')
    check('el socio ve la vista del equipo', 'Ruta 9 km 8' in pg.inner_text('.lectura-hoja'))
    ctx.close()

    eq_ctx, eq = entrar_equipo(b)
    check('la agenda marca la hoja', eq.locator(f'a.evento[href="#/evento/{ev}"] .marca-hoja').count() == 1)
    eq.click(f'a.evento[href="#/evento/{ev}"]'); eq.click('text=Hoja de ruta'); eq.wait_for_selector('.lectura-hoja')
    t = eq.inner_text('.lectura-hoja')
    check('ve dirección, cronograma y armado', 'Ruta 9 km 8' in t and 'Jue 18/02' in t and 'Carga en depósito' in t and 'Javier' in t)
    check('ve plano, planta y qué llevar', eq.locator('.papel-plano svg').count() == 2 and 'PA QSC KC12' in t and 'Beam' in t)
    check('ve últimos cambios', 'Últimos cambios' in t)
    check('el equipo no ve plata', '$' not in eq.inner_text('body'))
    eq.screenshot(path=D + 'h8-equipo.png', full_page=True)
    # Sin señal: se ve la copia guardada
    eq_ctx.set_offline(True)
    eq.evaluate("location.hash = '#/'"); eq.wait_for_timeout(500)
    eq.evaluate(f"location.hash = '#/evento/{ev}/hoja'"); eq.wait_for_selector('.lectura-hoja')
    check('sin señal muestra la copia con aviso', 'Sin señal' in eq.inner_text('.lectura-hoja') and 'Ruta 9 km 8' in eq.inner_text('.lectura-hoja'))
    eq_ctx.set_offline(False)
    # Despublicada: deja de verse y se borra la copia
    api(f'/eventos/{ev}/hoja/despublicar', {}, 'POST')
    eq.evaluate("location.hash = '#/'"); eq.wait_for_selector('.evento')
    eq.evaluate(f"location.hash = '#/evento/{ev}/hoja'"); eq.wait_for_selector('text=Este evento no tiene hoja de ruta')
    eq_ctx.set_offline(True)
    eq.evaluate("location.hash = '#/'"); eq.wait_for_timeout(500)
    eq.evaluate(f"location.hash = '#/evento/{ev}/hoja'"); eq.wait_for_timeout(800)
    check('despublicada tampoco se ve sin señal', 'Ruta 9 km 8' not in eq.inner_text('body'))
    eq_ctx.set_offline(False)
    api(f'/eventos/{ev}/hoja/publicar', {}, 'POST')
    eq_ctx.close()

def pdf(b):
    ev = asegurar_hoja()
    api(f'/eventos/{ev}/hoja/publicar', {}, 'POST')
    eq_ctx, eq = entrar_equipo(b, accept_downloads=True)
    eq.goto(B + f'/#/evento/{ev}/hoja'); eq.wait_for_selector('.lectura-hoja')
    with eq.expect_download(timeout=60000) as d: eq.click('button:has-text("Bajar PDF")')
    dl = d.value
    ruta = '/tmp/verif/hoja.pdf'; dl.save_as(ruta)
    check('nombre del PDF', re.fullmatch(r'Hoja-de-ruta-[A-Za-z0-9-]+-\d\d-\d\d\.pdf', dl.suggested_filename) is not None)
    info = subprocess.run(['pdfinfo', ruta], capture_output=True, text=True).stdout
    paginas = int(re.search(r'Pages:\s+(\d+)', info).group(1))
    check('A4 y al menos 4 páginas', 'A4' in info and paginas >= 4)
    texto = subprocess.run(['pdftotext', '-layout', ruta, '-'], capture_output=True, text=True).stdout
    check('el PDF tiene dirección, armado y address', all(x in texto for x in ('Ruta 9 km 8', 'Javier', '1.017')))
    check('el PDF no tiene plata', '$' not in texto)
    subprocess.run(['pdftoppm', '-r', '70', '-png', ruta, D + 'h9-pdf'], check=True)
    eq_ctx.close()

def catalogos(b):
    ctx, pg = socio(b)
    pg.goto(B + '/#/ajustes'); pg.wait_for_selector('.persona')
    pg.click('text=Catálogos de la hoja de ruta'); pg.wait_for_selector('text=Tipos de luces')
    pg.fill('input[aria-label="Nombre del tipo nuevo"]', 'Beam'); pg.fill('input[aria-label="Sigla nueva"]', 'B')
    pg.click('button:text-is("Agregar tipo")'); pg.wait_for_selector('input[aria-label="Nombre de Beam"]')
    pg.fill('input[aria-label="Nombre del tipo nuevo"]', 'Nebula'); pg.fill('input[aria-label="Sigla nueva"]', 'N')
    pg.click('button:text-is("Agregar tipo")'); pg.wait_for_selector('input[aria-label="Nombre de Nebula"]')
    pg.select_option('select[aria-label="Categoría nueva"]', 'Soportes'); pg.fill('input[aria-label="Equipo nuevo"]', 'Pie de micrófono')
    pg.click('button:text-is("Agregar equipo")'); pg.wait_for_selector('input[aria-label="Nombre de Pie de micrófono"]')
    pg.select_option('select[aria-label="Categoría nueva"]', 'Sonido'); pg.fill('input[aria-label="Equipo nuevo"]', 'PA QSC KC12')
    pg.click('button:text-is("Agregar equipo")'); pg.wait_for_selector('input[aria-label="Nombre de PA QSC KC12"]')
    pg.fill('input[aria-label="Vehículo nuevo"]', 'Sprinter blanca'); pg.fill('input[aria-label="Patente nueva"]', 'ab123cd')
    pg.click('button:text-is("Agregar vehículo")'); pg.wait_for_selector('input[aria-label="Nombre de Sprinter blanca"]')
    n = pg.locator('input[aria-label="Notas de Sprinter blanca"]'); n.fill('Entra la pantalla'); n.press('Tab'); pg.wait_for_timeout(500)
    pg.screenshot(path=D + 'h1-catalogos.png', full_page=True)
    pg.reload(); pg.wait_for_selector('input[aria-label="Nombre de Beam"]')
    check('catálogos quedan guardados', pg.input_value('input[aria-label="Patente de Sprinter blanca"]') == 'AB123CD'
          and pg.input_value('input[aria-label="Notas de Sprinter blanca"]') == 'Entra la pantalla')
    pg.click('button[aria-label="Borrar Pie de micrófono"]'); pg.click('dialog button:text-is("Borrar")')
    pg.wait_for_timeout(500)
    check('borrar saca del catálogo', pg.locator('input[aria-label="Nombre de Pie de micrófono"]').count() == 0)
    pg.fill('input[aria-label="Equipo nuevo"]', 'Pie de micrófono'); pg.select_option('select[aria-label="Categoría nueva"]', 'Soportes')
    pg.click('button:text-is("Agregar equipo")'); pg.wait_for_selector('input[aria-label="Nombre de Pie de micrófono"]')
    ctx.close()

with sync_playwright() as p:
    b = p.chromium.launch()
    for parte in PARTES:
        print('==', parte)
        globals()[parte](b)
    b.close()
check('sin errores de JavaScript', not errores)
print('RESULTADO:', 'OK' if ok else 'FALLA', errores)
