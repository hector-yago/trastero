# Arquitectura

Origen: conversación inicial, 2026-12-27.

PWA Angular servida como ficheros estáticos (GitHub Pages), con rutas `#`.

```mermaid
flowchart LR
  P[Pantallas] --> S[Store] --> D[(IndexedDB)]
  P --> G[geometry · search]
  S --> B[backup · zip]
```

- **Documento** (`core/doc.ts`): medidas del trastero, muebles y bultos; se guarda entero. `core/validate.ts` sanea todo lo leído; `core/migrations.ts` lleva versiones anteriores a la actual (hoy, esquema 1).
- **Store** (`core/store.ts`): cada cambio se aplica a una copia, se guarda y solo entonces se muestra; permite deshacer. Copia automática diaria y antes de migrar o restaurar (últimas 7).
- **Geometría** (`core/geometry.ts`): cada bulto descansa sobre lo más alto que pisa de entre los muebles y los colocados antes que él.
- **Seguridad:** sin red de datos; CSP en `src/index.html`; las copias importadas se tratan como datos no fiables (ZIP estricto y saneado).
