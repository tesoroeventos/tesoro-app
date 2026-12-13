# El enlace "Soy socio" tiene que verse sin hacer scroll, pegado al teclado,
# aunque el navegador tape parte de la pantalla (Safari en iPhone).
from playwright.sync_api import sync_playwright
B = 'http://localhost:3998'
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 390, 'height': 844})
    pg.goto(B + '/'); pg.wait_for_selector('.teclado')
    teclado = pg.locator('.teclado').bounding_box()
    enlace = pg.locator('text=Soy socio, entrar con clave').bounding_box()
    distancia = enlace['y'] - (teclado['y'] + teclado['height'])
    print('distancia teclado-enlace:', round(distancia), 'px | fondo del enlace:', round(enlace['y'] + enlace['height']))
    # Safari en iPhone muestra ~664 px de alto útil con las barras: el enlace tiene que estar dentro.
    ok = distancia < 120 and enlace['y'] + enlace['height'] < 664
    print('RESULTADO:', 'OK' if ok else 'FALLA')
    b.close()
