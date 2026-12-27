// Genera los PNG de la PWA a partir de public/icon.svg con el Edge/Chrome instalado.
import { existsSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const svg = readFileSync('public/icon.svg', 'utf8');
const channel = existsSync('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe') ? 'msedge' : 'chrome';
const browser = await chromium.launch({ channel, headless: true });
const page = await browser.newPage();
for (const [file, size, scale] of [['icon-192', 192, 1], ['icon-512', 512, 1], ['apple-touch-icon', 180, 1], ['icon-maskable-512', 512, 0.8]]) {
  await page.setViewportSize({ width: size, height: size });
  const inner = Math.round(size * scale);
  await page.setContent(`<body style="margin:0;background:#5b5bd6;display:grid;place-items:center;height:100vh">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</body>`);
  await page.screenshot({ path: `public/${file}.png` });
}
await browser.close();
