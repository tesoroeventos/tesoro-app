# El navegador de Samsung no comparte PDF (el menú no aparece): la app lo baja y avisa dónde quedó.
# Correr después de presupuestos.py (usa el presupuesto 00160).
from playwright.sync_api import sync_playwright
B = 'http://localhost:3998'
errores, ok = [], True
def check(nombre, cond):
    global ok
    print(('OK   ' if cond else 'FALLA'), nombre); ok &= bool(cond)
UA = 'Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36'
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, user_agent=UA, accept_downloads=True)
    # Como en Samsung: dice que puede compartir el PDF, pero el menú nunca aparece.
    ctx.add_init_script("window.__compartidos = 0; navigator.canShare = () => true; navigator.share = async () => { window.__compartidos++; };")
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errores.append(str(e)))
    pg.goto(B + '/#/socio'); pg.fill('input[name=usuario]', 'matias'); pg.fill('input[name=clave]', 'clave-matias'); pg.click('button:text-is("Entrar")')
    pg.wait_for_selector('.pestanas')
    pg.click('.pestana:has-text("Presupuestos")'); pg.click('text=00160'); pg.wait_for_selector('.vista-hojas')
    with pg.expect_download(timeout=30000) as d: pg.click('text=Compartir PDF')
    check('baja el PDF', d.value.suggested_filename.endswith('.pdf'))
    check('no intenta el menú de compartir', pg.evaluate('window.__compartidos') == 0)
    pg.wait_for_selector('#aviso:not([hidden])', timeout=5000)
    check('avisa que quedó en Descargas', 'Descargas' in pg.inner_text('body'))
    b.close()
print('errores de página:', errores)
raise SystemExit(0 if ok and not errores else 1)
