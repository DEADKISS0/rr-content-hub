Objetivo: crear el apartado RR IMAGEN / RR MOTION dentro del Content Hub, con entradas visibles y páginas dedicadas que usen el editor ya verificado.
Rama: `tarea-b-rr-interno` · entrega: work unit con commit local, push y deploy tras gate.
Runner: `npm test`, `npm run verify:all`, `npm run build` y sondas HTTP en `https://rr-content-hub-five.vercel.app`.

## Specs

S1. Pedido del humano, literal: "hpppp, neceito que regureses el apartado de poder editar fotos y videos al content hub, el rr image y rr motion".

S2. No existe nada que restaurar: no hay `public/editors`, ni rutas `/editar/foto` o `/editar/video`, ni commits con `rr-imagen`/`rr-motion` en este repo. La sección debe construirse reutilizando `src/components/editor-embebido.tsx` y `src/lib/editor-embebido.ts`, sin inventar otro editor ni bajar la CSP.

S3. La navegación del workspace debe mostrar dos entradas claras, **RR IMAGEN** y **RR MOTION**, en `src/components/workspace-shell.tsx`, apuntando a `/<slug>/editar/foto` y `/<slug>/editar/video`, con el prefijo de cliente ya usado por `enlace()` y sin romper las entradas actuales.

S4. Cada página dedicada debe permitir elegir un archivo local del tipo correcto, mostrar el editor existente en modo `foto` o `video`, y guardar por la ruta existente `/api/subir` con el mismo contrato de versión y proyecto que usa la ficha. Modos inválidos dan `notFound()`.

S5. Verificación: prueba enfocada RED→GREEN de rutas, etiquetas y modos; `npm run verify:all`; build; deploy; y comprobación pública de que `/<slug>/editar/foto` y `/<slug>/editar/video` responden 200 y muestran RR IMAGEN / RR MOTION.

## Tasks

T1 · S2-S4 · gentle-ai-worker · done · RED 11 fallidas / 2 pasadas, GREEN 13/13; verify:all 657/657; build OK.
T2 · S5 · inline · done · commit `791ab06` pusheado; revisión nativa aprobada; deploy `rr-content-8agw9uqo3` READY.
T3 · S1-S5 · inline · done · rutas, navegación y portada verificadas por verificador independiente, PASS.

## Log

L1: "hpppp, neceito que regureses el apartado de poder editar fotos y videos al content hub, el rr image y rr motion".

L2: Exploración: `public/editors` no existe en el árbol ni en la historia remota; `/editar/foto` y `/editar/video` no son rutas. El único editor que existió es el modal de `8d99324`, portado y verificado en `97761b6`/`f873787`. La CSP actual ya permite `blob:` en `img-src` y `media-src`.

L3: Implementación: grupo `EDICION` en `workspace-shell.tsx`, páginas `/<slug>/editar/foto` y `/<slug>/editar/video` con guard de modo y `?pieza=` por cliente, redirect desde `/editar/[modo]` con `quienEs()`, y componente `rr-editor-page.tsx` que usa `EditorEmbebido` y `uploadAsset`. Spot check del parent: 13/13 enfocadas. `npm run verify:all` 70 archivos / 657 pruebas, 0 errores y 5 warnings preexistentes, 29,64 s; `npm run build` exit 0.

L4: Revisión nativa `review-78a14766a8274956` aprobada y acknowledgeada (`gentle-ai.review-acknowledged/v1`, `6e66347f…`). Advisories no bloqueantes: mapa de títulos tipado como `Record<string,string>`, etiquetas duplicadas en tres sitios, pruebas de texto en vez de comportamiento, `guardar()` sin `try/catch/finally`, y riesgo de versión repetida tras respuesta perdida. Quedan como trabajo futuro.

L5: Deploy final `rr-content-8agw9uqo3-rraliadosteam-2924s-projects.vercel.app` READY en el alias. Verificador independiente PASS en 7 afirmaciones: rutas con 200 y etiquetas correctas en alias y deploy, navegación con las 8 entradas y hrefs con prefijo, redirect 307 sin sesión, prueba 13/13, HEAD local=remoto y portada con los tres clientes. Observación: modo inválido en ruta con slug muestra la UI 404 por boundary streaming pero responde HTTP 200; la ruta sin slug sí responde 404.
