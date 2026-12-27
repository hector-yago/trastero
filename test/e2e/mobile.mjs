// E2E headless con viewport de iPhone y táctil. Uso: npm run build y npm run e2e.
// Usa el Edge/Chrome instalado (playwright-core). Capturas en e2e-out/ (ignorado por git).
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { chromium, devices } from 'playwright-core';
import { OLD_DOCS } from './old-docs.mjs';

const ROOT = join(process.cwd(), 'dist', 'trastero', 'browser');
const OUT = join(process.cwd(), 'e2e-out');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
if (!existsSync(ROOT)) throw new Error('Falta dist/: ejecuta npm run build antes.');
mkdirSync(OUT, { recursive: true });

const server = createServer((req, res) => {
  const p = normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^([/\\])+/, '') || 'index.html';
  const f = join(ROOT, p);
  if (!f.startsWith(ROOT) || !existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[extname(f)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
  res.end(readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const URL_ = `http://127.0.0.1:${server.address().port}/`;

let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'OK   ' : 'FALLA'} ${name}${detail ? ' — ' + detail : ''}`); };

const channel = existsSync('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe') ? 'msedge' : 'chrome';
const browser = await chromium.launch({ channel, headless: true });

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

// Datos guardados por una versión anterior: la app publicada los tiene que abrir sin perder nada.
for (const [version, dbVersion, doc] of OLD_DOCS) {
  const ctx = await browser.newContext({ ...devices['iPhone 14'] });
  const page = await ctx.newPage();
  await page.goto(URL_ + 'manifest.webmanifest');
  await page.evaluate(([doc, dbVersion]) => new Promise((resolve, reject) => {
    const req = indexedDB.open('trastero', dbVersion);
    req.onupgradeneeded = () => ['doc', 'backups', ...(dbVersion > 1 ? ['photos'] : [])].forEach((n) => req.result.createObjectStore(n));
    req.onsuccess = () => {
      const tx = req.result.transaction('doc', 'readwrite');
      tx.objectStore('doc').put(doc, 'main');
      tx.oncomplete = () => { req.result.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
  }), [doc, dbVersion]);
  await page.goto(URL_);
  await page.waitForSelector('g.box');
  await page.locator('nav a', { hasText: 'Bultos' }).tap();
  await page.waitForSelector('a.entry');
  check(`datos del esquema ${version} conservados`, (await page.locator('a.entry').count()) === 2);
  await ctx.close();
}

for (const scheme of ['light', 'dark']) {
  const ctx = await browser.newContext({ ...devices['iPhone 14'], colorScheme: scheme, serviceWorkers: 'allow' });
  const page = await ctx.newPage();
  const problems = [];
  // Sin hoja de compartir en el navegador de pruebas: los ficheros se descargan.
  await ctx.addInitScript(() => { Object.defineProperty(navigator, 'canShare', { value: undefined }); });
  page.on('console', (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(String(e)));
  const shot = (name) => page.screenshot({ path: join(OUT, `${name}-${scheme}.png`) });
  const tab = async (name) => { await page.locator('nav a', { hasText: name }).tap(); await page.waitForTimeout(200); };

  await page.goto(URL_);
  await page.waitForSelector('svg.plan');
  check(`[${scheme}] 4 pestañas`, (await page.locator('nav a').count()) === 4);

  async function newBox(name, preset, color, things) {
    await tab('Bultos');
    await page.locator('a.fab').tap();
    await page.getByLabel('Nombre', { exact: true }).fill(name);
    await page.getByRole('button', { name: preset }).tap();
    await page.getByRole('button', { name: color, exact: true }).tap();
    for (const thing of things) {
      await page.getByLabel('Qué hay dentro').fill(thing);
      await page.getByLabel('Qué hay dentro').press('Enter');
    }
  }

  await newBox('Adornos', 'Grande', 'Rojo', ['Adornos navidad', 'Luces del árbol']);
  await shot('ficha');
  await page.getByRole('button', { name: 'Colocar en el plano' }).tap();
  await page.waitForSelector('svg.plan');
  const box = await page.locator('svg.plan').boundingBox();
  await page.touchscreen.tap(box.x + box.width * 0.3, box.y + box.height * 0.25);
  await page.waitForSelector('g.box');
  check(`[${scheme}] colocar tocando el destino`, (await page.locator('g.box').count()) === 1);

  await newBox('Libros', 'Mediana', 'Azul', ['Novelas']);
  await page.getByRole('button', { name: 'Colocar en el plano' }).tap();
  await page.waitForSelector('svg.plan');
  await page.touchscreen.tap(box.x + box.width * 0.7, box.y + box.height * 0.25);
  await page.waitForFunction(() => document.querySelectorAll('g.box').length === 2);

  // Arrastre táctil real (eventos de puntero vía CDP): los libros encima de los adornos.
  await page.waitForTimeout(300);
  const from = await page.locator('g.box', { hasText: '2' }).boundingBox();
  const to = await page.locator('g.box', { hasText: '1' }).boundingBox();
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const a = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
  const b = { x: to.x + to.width / 2, y: to.y + to.height / 2 };
  await touch('touchStart', a.x, a.y);
  // A velocidad de dedo: con un arrastre instantáneo el navegador de pruebas descarta el toque siguiente.
  for (let i = 1; i <= 12; i++) {
    const k = Math.min(i / 8, 1);
    await touch('touchMove', a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k);
    await page.waitForTimeout(40);
  }
  await touch('touchEnd');
  await page.waitForSelector('[data-testid=selected]:has-text("Altura de la base: 45 cm")', { timeout: 3000 }).then(
    () => check(`[${scheme}] arrastrar y apilar`, true),
    () => check(`[${scheme}] arrastrar y apilar`, false),
  );
  await shot('plano');

  await tab('Buscar');
  await page.locator('input[type=search]').fill('adornos navidad');
  await page.waitForSelector('text=Encima tiene: #2', { timeout: 5000 });
  await shot('buscar');
  await page.getByRole('button', { name: 'Ver en el plano' }).tap();
  await page.waitForSelector('svg.plan .outline.found');
  check(`[${scheme}] buscar ilumina la caja`, (await page.locator('.outline.found').count()) === 1);
  await shot('plano-buscado');

  // Persistencia tras recargar.
  await page.reload();
  await page.waitForSelector('g.box');
  check(`[${scheme}] los datos sobreviven a recargar`, (await page.locator('g.box').count()) === 2);

  for (const name of ['Plano', 'Bultos', 'Buscar', 'Ajustes']) {
    await tab(name);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(`[${scheme}] ${name} sin desborde horizontal`, overflow <= 0, `exceso ${overflow}px`);
    const small = await page.evaluate(() =>
      [...document.querySelectorAll('button, a, select, textarea, input:not([type=checkbox])')]
        .map((e) => { const r = e.getBoundingClientRect(); return { t: e.outerHTML.slice(0, 80), w: r.width, h: r.height }; })
        .filter((x) => x.w > 0 && (x.h < 43.5 || x.w < 43.5)));
    check(`[${scheme}] ${name} con controles ≥ 44 px`, small.length === 0, JSON.stringify(small));
    await shot(name.toLowerCase() + '-pestana');
  }

  // Puerta, viga, luz, enchufe y una caja redonda.
  await tab('Plano');
  const add = (name) => page.locator('button.chip', { hasText: name }).tap();
  await add('Puerta');
  await page.getByRole('button', { name: 'Abre hacia dentro' }).tap();
  await page.getByRole('button', { name: 'Bisagras a la derecha' }).tap();
  check(`[${scheme}] la puerta guarda hacia dónde abre`, (await page.locator('[aria-pressed=true]', { hasText: 'Abre hacia dentro' }).count()) === 1);
  await shot('puerta');
  for (const name of ['Estantería', 'Viga o techo bajo', 'Luz', 'Enchufe']) {
    await add(name);
    await page.waitForTimeout(150);
  }
  check(`[${scheme}] viga, luz y enchufe en el plano`, (await page.locator('g.beam').count()) === 1 && (await page.locator('g.fixture').count()) === 2);
  await shot('elementos');
  await newBox('Alfombra', 'Pequeña', 'Verde', []);
  await page.getByRole('button', { name: 'Redonda' }).tap();
  await page.getByRole('button', { name: 'Colocar en el plano' }).tap();
  await page.waitForSelector('svg.plan');
  const plan = await page.locator('svg.plan').boundingBox();
  await page.touchscreen.tap(plan.x + plan.width * 0.5, plan.y + plan.height * 0.12);
  await page.waitForFunction(() => [...document.querySelectorAll('g.box rect')].some((r) => Number(r.getAttribute('rx')) > 10));
  check(`[${scheme}] caja redonda en el plano`, true);
  await shot('redonda');

  // Baldas: meter los libros en la estantería, con una foto.
  await tab('Bultos');
  await page.locator('a.entry', { hasText: 'Libros' }).tap();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Añadir foto' }).tap()]);
  await chooser.setFiles({ name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') });
  await page.waitForSelector('app-photo img');
  check(`[${scheme}] foto añadida`, true);
  await page.getByRole('button', { name: 'Colocar en el plano' }).tap();
  await page.locator('a.btn', { hasText: 'En Estantería' }).tap();
  await page.waitForSelector('svg.front [data-level]');
  await page.locator('svg.front [data-level]').nth(1).tap();
  await page.waitForSelector('svg.front g.box');
  check(`[${scheme}] bulto en una balda`, (await page.locator('[data-testid=selected]').innerText()).includes('balda 2'));
  await shot('frente');
  await page.locator('a.btn', { hasText: 'Al plano' }).tap();
  await page.waitForSelector('text=Estantería · 1');
  await page.getByRole('button', { name: 'Alzado de la pared de Abajo' }).tap();
  await page.waitForSelector('app-elevation g.box');
  await shot('alzado');
  await page.getByRole('button', { name: 'Planta' }).tap();

  // QR real: se fotografía la etiqueta que pinta la app y se le da a leer.
  await tab('Bultos');
  await page.locator('a.btn', { hasText: 'Etiquetas QR' }).tap();
  await page.waitForSelector('.sheet svg');
  const label = await page.locator('.sheet li svg').first().screenshot();
  await shot('etiquetas');
  const [sheet] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Guardar como imagen' }).tap()]);
  await sheet.saveAs(join(OUT, `hoja-${scheme}.png`));
  check(`[${scheme}] hoja de etiquetas como imagen`, true);
  await tab('Plano');
  await page.locator('a.btn', { hasText: 'Escanear QR' }).tap();
  const [photo] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Leer desde una foto' }).tap()]);
  await photo.setFiles({ name: 'etiqueta.png', mimeType: 'image/png', buffer: label });
  await page.waitForSelector('h1:has-text("Bulto 1")', { timeout: 5000 }).then(
    () => check(`[${scheme}] leer el QR abre el bulto`, true),
    () => check(`[${scheme}] leer el QR abre el bulto`, false),
  );

  // Fuera y devuelto.
  await page.getByRole('button', { name: 'Sacar el bulto entero' }).tap();
  await page.getByRole('button', { name: 'Guardar', exact: true }).tap();
  await page.locator('a.btn', { hasText: 'Cosas fuera (1)' }).tap();
  await shot('fuera');
  await page.getByRole('button', { name: 'Devuelto' }).tap();
  await page.waitForSelector('text=No hay nada fuera');
  check(`[${scheme}] sacar y devolver`, true);

  // ¿Dónde cabe?
  await tab('Plano');
  await page.locator('a.btn', { hasText: '¿Dónde cabe?' }).tap();
  await page.getByRole('button', { name: 'Buscar huecos' }).tap();
  await page.waitForSelector('li.card');
  check(`[${scheme}] propone huecos`, (await page.locator('li.card').count()) > 0);
  await shot('cabe');

  // Vista 3D: tiene que pintar algo y encender lo buscado.
  await tab('Plano');
  await page.locator('a.btn', { hasText: 'Vista 3D' }).tap();
  await page.waitForTimeout(1500);
  const before = await page.locator('canvas').screenshot();
  check(`[${scheme}] la vista 3D dibuja`, before.length > 6000 && (await page.locator('text=no puede mostrar').count()) === 0);
  await shot('3d');
  await page.locator('input[type=search]').fill('adornos');
  await page.waitForTimeout(500);
  check(`[${scheme}] la búsqueda cambia la vista 3D`, !before.equals(await page.locator('canvas').screenshot()));
  await shot('3d-busqueda');
  await page.locator('input[type=search]').fill('');

  // Editar en 3D: se busca la caja #1 tocando y se arrastra con el dedo.
  await page.getByRole('button', { name: 'Editar', exact: true }).tap();
  await page.locator('canvas').scrollIntoViewIfNeeded();
  const area = await page.locator('canvas').boundingBox();
  let spot = null;
  for (let fy = 0.75; fy > 0.12 && !spot; fy -= 0.07) {
    for (let fx = 0.2; fx < 0.8 && !spot; fx += 0.07) {
      const point = { x: area.x + area.width * fx, y: area.y + area.height * fy };
      await page.touchscreen.tap(point.x, point.y);
      await page.waitForTimeout(60);
      if (await page.locator('h2:has-text("#1 ")').count()) spot = point;
    }
  }
  check(`[${scheme}] tocar una caja en 3D la selecciona`, !!spot);
  if (spot) {
    const where = () => page.locator('section.card', { hasText: '#1 ' }).screenshot();
    const still = await page.locator('canvas').screenshot();
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await touch('touchStart', spot.x, spot.y);
    for (let i = 1; i <= 12; i++) {
      await touch('touchMove', spot.x + i * 8, spot.y + i * 3);
      await page.waitForTimeout(40);
    }
    await touch('touchEnd');
    await page.waitForSelector('text=Movido.', { timeout: 4000 }).then(
      () => check(`[${scheme}] arrastrar una caja en 3D la mueve`, true),
      () => check(`[${scheme}] arrastrar una caja en 3D la mueve`, false),
    );
    await page.waitForTimeout(300);
    check(`[${scheme}] la vista refleja el cambio`, !still.equals(await page.locator('canvas').screenshot()));
    await where();
    await shot('3d-editar');
  }

  // Caminar por dentro: teclado, botones táctiles y mirar arrastrando.
  await page.getByRole('button', { name: 'Caminar' }).tap();
  await page.waitForTimeout(500);
  const canvas = page.locator('canvas');
  const pad = await page.locator('.pad').boundingBox();
  const nav = await page.locator('nav').boundingBox();
  check(`[${scheme}] botones de caminar a la vista`, pad.y > 0 && pad.y + pad.height <= nav.y);
  const entered = await canvas.screenshot();
  await shot('3d-caminar');
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(500);
  await page.keyboard.up('KeyW');
  await page.waitForTimeout(200);
  const walked = await canvas.screenshot();
  check(`[${scheme}] avanzar con el teclado`, !entered.equals(walked));
  {
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const turn = page.getByRole('button', { name: 'Girar a la derecha' });
    const b = await turn.boundingBox();
    await touch('touchStart', b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(600);
    await touch('touchEnd');
    const turned = await canvas.screenshot();
    check(`[${scheme}] girar con los botones táctiles`, !walked.equals(turned));
    const c = await canvas.boundingBox();
    await touch('touchStart', c.x + c.width * 0.3, c.y + c.height * 0.5);
    for (let i = 1; i <= 10; i++) {
      await touch('touchMove', c.x + c.width * 0.3 + i * 12, c.y + c.height * 0.5 - i * 4);
      await page.waitForTimeout(30);
    }
    await touch('touchEnd');
    await page.waitForTimeout(300);
    check(`[${scheme}] mirar arrastrando`, !turned.equals(await canvas.screenshot()));
  }
  await shot('3d-caminar-girado');
  await page.getByRole('button', { name: 'Ver', exact: true }).tap();
  await page.waitForTimeout(300);
  await shot('3d-final');

  // Sin conexión, con el service worker ya instalado.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.waitForTimeout(1500);
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('nav a', { timeout: 10_000 }).then(
    () => check(`[${scheme}] arranca sin conexión`, true),
    () => check(`[${scheme}] arranca sin conexión`, false),
  );
  check(`[${scheme}] sin errores ni bloqueos de CSP`, problems.length === 0, problems.join(' | '));
  await ctx.close();
}

await browser.close();
server.close();
console.log(failed ? `${failed} comprobaciones fallidas` : 'Todo correcto');
process.exit(failed ? 1 : 0);
