# Recorrida de Metas: crear de empresa con pasos y de personal con persona, tildar, avance a mano, nota, concluir, resumen.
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
    pg.click('button[aria-label="Menú"]'); pg.click('.menu-lista a:text-is("Metas")')
    pg.wait_for_selector('h1:has-text("Metas")')
    check('arranca vacía', 'Todavía no hay metas' in pg.inner_text('#app'))

    # Meta de empresa
    pg.click('button:text-is("Nueva meta")')
    pg.fill('dialog input[name=titulo]', 'Terminar la app de iluminación')
    pg.select_option('dialog select[name=responsableId]', label='Matias')
    pg.click('dialog button:text-is("Guardar")'); pg.wait_for_selector('h1:has-text("Terminar la app")')
    for t in ['Editor de escenas', 'Probar en un evento', 'Pasarle la app a Nico']:
        pg.fill('input[name=paso]', t); pg.click('button:text-is("Agregar paso")'); pg.wait_for_selector(f'text={t}')
    pg.click('label.paso:has-text("Editor de escenas") input'); pg.wait_for_selector('.avance-numero:text-is("33%")')
    check('el avance sale de los pasos', pg.inner_text('.avance-numero') == '33%')
    pg.fill('textarea[name=nota]', 'Editor listo, falta probarlo'); pg.click('button:text-is("Agregar nota")'); pg.wait_for_selector('text=Editor listo, falta probarlo')
    pg.screenshot(path=D + 'm2-meta-pasos.png', full_page=True)
    pg.click('button:text-is("Editar")'); pg.fill('dialog input[name=titulo]', 'Terminar la app de iluminación y probarla')
    pg.click('dialog button:text-is("Guardar")'); pg.wait_for_selector('h1:has-text("y probarla")')
    check('editar desde el detalle', 'Matias' in pg.inner_text('.meta-datos'))
    pg.click('a.volver')

    # Meta de personal, a mano
    pg.wait_for_selector('h1:has-text("Metas")')
    pg.click('button:text-is("Nueva meta")')
    pg.fill('dialog input[name=titulo]', 'Capacitar a Nico en consola')
    pg.select_option('dialog select[name=categoria]', 'Personal')
    pg.select_option('dialog select[name=personaId]', label='Nico')
    pg.fill('dialog input[name=fechaLimite]', '2020-05-01')
    pg.click('dialog button:text-is("Guardar")'); pg.wait_for_selector('h1:has-text("Capacitar a Nico")')
    check('muestra la persona', 'Nico' in pg.inner_text('.meta-datos'))
    pg.eval_on_selector('input[name=avance]', "e => { e.value = 60; e.dispatchEvent(new Event('change', { bubbles: true })); }"); pg.wait_for_selector('.avance-numero:text-is("60%")')
    check('avance a mano', pg.inner_text('.avance-numero') == '60%')
    pg.click('a.volver'); pg.wait_for_selector('h1:has-text("Metas")')
    t = pg.inner_text('#app')
    check('resumen del año', '47%' in pg.inner_text('.metas-resumen') and '0 de 2 concluidas' in pg.inner_text('.metas-resumen'))
    check('grupos Empresa y Personal', t.index('Empresa') < t.index('Terminar la app') < t.index('Personal') < t.index('Capacitar a Nico'))
    check('la vencida se marca', pg.locator('.meta-fila.vencida').count() == 1)
    pg.screenshot(path=D + 'm1-metas.png', full_page=True)

    # Concluir
    pg.click('text=Capacitar a Nico en consola'); pg.wait_for_selector('h1:has-text("Capacitar a Nico")')
    pg.click('button:text-is("Concluida")'); pg.click('dialog button:text-is("Marcar concluida")')
    pg.wait_for_selector('text=Concluida el')
    pg.click('a.volver'); pg.wait_for_selector('h1:has-text("Metas")')
    check('concluida abajo y cuenta 100%', '1 de 2 concluidas' in pg.inner_text('.metas-resumen') and '67%' in pg.inner_text('.metas-resumen'))
    check('grupo concluidas', 'Concluidas' in pg.inner_text('#app'))
    pg.screenshot(path=D + 'm3-metas-concluida.png', full_page=True)
    b.close()
print('errores de página:', errores)
check('sin errores de JavaScript', not errores)
raise SystemExit(0 if ok else 1)
