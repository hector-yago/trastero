# Arquitectura

Origen: conversación inicial, 2026-12-27.

PWA Angular servida como ficheros estáticos (GitHub Pages), con rutas `#`.

```mermaid
flowchart LR
  P[Pantallas] --> S[Store] --> D[(IndexedDB)]
  P --> G[geometry · search]
  S --> B[backup · zip]
```

- **Documento** (`core/doc.ts`): medidas y puerta del trastero, muebles (con pilares y vigas), luces y enchufes, y bultos; se guarda entero. `core/validate.ts` sanea todo lo leído; `core/migrations.ts` lleva versiones anteriores a la actual (hoy, esquema 4).
- **Store** (`core/store.ts`): cada cambio se aplica a una copia, se guarda y solo entonces se muestra; permite deshacer. Copia automática diaria y antes de migrar o restaurar (últimas 7).
- **Geometría** (`core/geometry.ts`): cada bulto descansa sobre lo más alto que pisa de entre los muebles y los colocados antes que él. Lo que cuelga (vigas, techo bajo, `z` > 0) no apoya: solo limita la altura. Lo redondo ocupa su cuadrado envolvente.
- **Elementos** (`core/room.ts`): muebles nuevos en hueco libre, puerta (hoja y barrido), luces y enchufes.
- **Caminar** (`core/walk.ts`): posición, mirada y choques; sin WebGL, probado aparte.
- **Fotos:** reducidas en el dispositivo y guardadas aparte del documento (IndexedDB); van en la copia ZIP. Al arrancar se borran las que no usa ni el documento ni ninguna copia automática.
- **Huecos** (`core/fit.ts`): posiciones estables junto a paredes y cantos, sin tapar el paso de la puerta.
- **QR** (`core/qr.ts`, con `qrcode-generator` y `jsqr`): llevan solo el identificador del bulto. La cámara se usa solo en la pantalla de escaneo y las imágenes no salen del dispositivo.
- **3D** (`core/scene.ts` calcula las cajas; `core/render3d.ts` las dibuja con `three`): `core/edit3d.ts` traduce lo que hay bajo el dedo a cambios del documento; se descarga al entrar en la pantalla y solo redibuja cuando algo cambia.
- **Seguridad:** sin red de datos; CSP en `src/index.html`; las copias importadas se tratan como datos no fiables (ZIP estricto y saneado).
