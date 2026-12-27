# trastero

- perfil: web-spa (PWA Angular, iPhone) · estándares: v0.3.0
- Tipo: nuevo · Contexto: **personal** · Propósito: saber qué hay en el trastero y dónde está.

## Comandos
- tests: `npm test -- --coverage` · `npm run test:data` · `npm run lint` · construir: `npm run build` · e2e: `npm run e2e`
- arrancar: `npm start` (puerto 8102) o `abrir-trastero.ps1` (My Tools)

## Decisiones vigentes (2026-12-27, conversación inicial)
- Datos solo en el dispositivo (IndexedDB, documento versionado); repo público con solo código.
- Planta y alzados en 2D; la vista 3D permite editar en modo «Editar» (cambiado en 0.5.0 a petición del usuario). Contenido = lista de cosas por bulto.
- Trastero nuevo vacío, para que sirva a cualquiera: muebles, pilares, vigas, puerta, luces y enchufes los añade cada uno (0.6.0, a petición del usuario). Caminar en 3D y bultos redondos, también.
- La altura de un bulto se calcula del apilado (`place.seq`), no se guarda (`src/app/core/geometry.ts`).
- El número del bulto se pinta siempre: el color nunca es la única pista.
- Fases: 1 plano y buscador · 2 baldas, alzados, fotos · 3 QR (se escanea dentro de la app), fuera y temporadas, «¿Dónde cabe?» · 4 vista 3D (todas hechas). Ver `docs/adr/0001-pwa-local-con-plano-2d.md`.

## Excepciones a los estándares
- Ninguna.
