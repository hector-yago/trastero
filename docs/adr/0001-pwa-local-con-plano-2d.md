# ADR 0001: PWA local con plano 2D

Fecha: 2026-12-27 · Estado: aceptada

## Contexto
Hay que organizar un trastero desde el iPhone, sin tienda de aplicaciones ni servidor.

## Decisión
PWA Angular con datos solo en el dispositivo. Se coloca sobre una planta 2D en SVG; las alturas se verán en alzados y una vista 3D de consulta.

## Consecuencias
- Si el iPhone se pierde o se borra la app, solo quedan las copias ZIP exportadas.
- Colocar en 3D queda descartado: es impreciso con el dedo y bastante más complejo.
- Los QR (fase 3) se escanearán dentro de la app: la cámara del iPhone abriría Safari, que no comparte datos con la app instalada.

## Cambio posterior (2026-12-27, 0.5.0)
La vista 3D deja de ser solo de consulta: añade un modo «Editar» para mover muebles y cajas, añadirlas y eliminarlas. El plano 2D sigue siendo la forma precisa de colocar. Sin cambios de datos ni dependencias.

## Cambio posterior (2026-12-27, 0.6.0)
A petición del usuario, para que la use también otra gente: el trastero nuevo empieza vacío (antes traía estantería y armario), se añaden pilares, vigas, mesas, luces y enchufes, la puerta se edita en el plano, hay bultos redondos y la vista 3D permite caminar. Esquema 4. Alternativa descartada: plantillas de trastero al empezar (más pantallas para lo mismo). Límite asumido: los choques y el apilado tratan lo redondo como su cuadrado envolvente.
