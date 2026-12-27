// Genera src/tokens.css a partir de design-tokens.json (única fuente de los colores).
import { readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../', import.meta.url);
const tokens = JSON.parse(readFileSync(new URL('design-tokens.json', root), 'utf8'));
const vars = (o) => Object.entries(o).map(([k, v]) => `--${k}: ${v};`).join(' ');
const boxes = Object.entries(tokens.cajas).map(([k, [fill, ink]]) => `--box-${k}: ${fill}; --ink-${k}: ${ink};`).join(' ');
writeFileSync(new URL('src/tokens.css', root), `/* Generado por \`npm run tokens\` desde design-tokens.json: no editar a mano. */
:root { color-scheme: light; ${vars(tokens.color.claro)} ${boxes} }
:root[data-theme='dark'] { color-scheme: dark; ${vars(tokens.color.oscuro)} }
@media (prefers-color-scheme: dark) { :root:not([data-theme='light']) { color-scheme: dark; ${vars(tokens.color.oscuro)} } }
`);
console.log('src/tokens.css generado');
