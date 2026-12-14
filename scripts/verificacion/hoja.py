# Recorrida de la hoja de ruta. Necesita semilla.sh corriendo.
# Partes: catálogos (Task 3), editor (Task 4), plano y luces (Task 5), equipo (Task 6), PDF (Task 7).
# Uso: python3 scripts/verificacion/hoja.py [catalogos editor plano equipo pdf]
import sys
from playwright.sync_api import sync_playwright
B = 'http://localhost:3998'
D = '/home/claude/verif/'
PARTES = sys.argv[1:] or ['catalogos', 'editor', 'plano', 'equipo', 'pdf']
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
