# trastero

PWA para iPhone que dice qué hay en el trastero y dónde está. Sin nube ni servidor: los datos viven en el dispositivo.

## Qué hace
- Plano del trastero con medidas editables. Empieza vacío: se añaden estanterías, armarios, mesas, pilares, vigas o techos bajos, luces y enchufes.
- Puerta que se arrastra a cualquier pared, con sentido de apertura y bisagras.
- Bultos numerados, rectangulares o redondos, con medidas, color, etiquetas y lista de contenido; se colocan arrastrando o tocando el destino y se apilan.
- Frente de estantería y armario con sus huecos y baldas editables, alzado de cada pared y fotos por bulto.
- Buscador que ilumina en el plano el bulto y dice cuáles tiene encima.
- Etiquetas QR (se imprimen y se leen desde la app), cosas fuera con fecha, avisos de temporada y «¿Dónde cabe?».
- Vista 3D giratoria, con lo buscado encendido un modo «Editar» para mover, añadir y eliminar cosas y un modo «Caminar» para recorrer el trastero.
- Copia de seguridad ZIP, copias automáticas y tema claro/oscuro. Funciona sin conexión.


## Requisitos
Node 22.

## Instalación y uso
`npm ci`, `npm start` y abrir `http://localhost:8102/`. En el iPhone: [docs/instalar-iphone.md](docs/instalar-iphone.md). Guía: [docs/manual-usuario.md](docs/manual-usuario.md).

## Comandos
| Comando | Qué hace |
|---|---|
| `npm start` | Servidor de desarrollo (sin service worker) |
| `npm test -- --coverage` | Tests y cobertura |
| `npm run test:data` · `npm run lint` | Versión, contrastes y caché · análisis estático |
| `npm run build` | Producción en `dist/trastero/browser` |
| `npm run e2e` | E2E con iPhone emulado (tras `build`, con Edge o Chrome) |
| `npm run tokens` · `npm run version:sync` | Regenera `src/tokens.css` · copia la versión a la app |

## Estructura
`src/app/core` (modelo, geometría, búsqueda, guardado, copia) · `src/app/pages` (pantallas) · `src/i18n/es.json` (textos) · `design-tokens.json` (colores).

## Documentación
[Arquitectura](docs/arquitectura.md) · [ADR](docs/adr/0001-pwa-local-con-plano-2d.md)
