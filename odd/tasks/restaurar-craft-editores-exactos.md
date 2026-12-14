Objetivo: reemplazar el editor canvas que armé por error con la versión histórica exacta de RR Imagen y RR Motion: subapps Rust/WASM hechas en Craft, indexadas en el Hub con redirects y CSP propia.
Rama: `tarea-b-rr-interno` · entrega: work unit con commit local, push y deploy tras gate.
Runner: `npm run verify:all`, `npm run build`, `npx vitest run` enfocado y sondas HTTP en `https://rr-content-hub-five.vercel.app`.

## Specs

S1. Pedido del humano, literal: "necesito que revises en versiones pasadas de el contenhub, y entenderas que el rr motion y rr image, son unas herramientas que creamos en craft anithing e indexamos ahi, porfa regresa eso".

S2. Fuente canónica: rama local `feat/exact-craft-editors` del repo `/home/deadkiss/rr-encargos/2026-11-09_hub-D/repo`, commit `76a9baa` (`fix(security): allow production WebAssembly editors`), con el roundtrip de `ed2bfed`. No inventar otro editor: copiar exactamente `public/editors/rr-imagen/**` y `public/editors/rr-motion/**` (index.html, JS/WASM, favicons, fuentes, licencias).

S3. Restaurar el comportamiento histórico: `/<slug>/editar/foto` → `/editors/rr-imagen/index.html`; `/<slug>/editar/video` → `/editors/rr-motion/index.html`; menú `Estudio` con `EDITAR FOTO` y `EDITAR VIDEO`; botones de Drive y puente `rr-editor-ready`/`rr-editor-save-result` desde `src/lib/editor-bridge.ts` y `src/components/material-panel.tsx`.

S4. Restaurar la CSP histórica según decisión B1: `wasm-unsafe-eval` global en `script-src`, sin `unsafe-eval`, sin `editorSecurityHeaders` inventado y sin reglas por ruta. No bajar `X-Frame-Options` ni `frame-ancestors`.

S5. Retirar la implementación canvas que yo agregué por error: `src/components/rr-editor-page.tsx`, `src/app/[projectSlug]/editar/[modo]/page.tsx`, `src/app/editar/[modo]/page.tsx` y `src/lib/rr-imagen-motion.test.ts`, más la entrada `RR IMAGEN`/`RR MOTION` del menú que la reemplazó.

S6. Verificación: pruebas históricas RED→GREEN, `npm run verify:all`, build, deploy y comprobación pública de que los dos `index.html` sirven 200, su WASM sirve `application/wasm`, los redirects funcionan y los títulos son `RR Imagen` / `RR Motion`.

## Tasks

T1 · S2-S5 · gentle-ai-worker · done · port exacto desde `76a9baa`: 42 blobs verificados, redirects, Estudio, bridge, Material A2 y CSP B1; RED 3 falladas → GREEN 8/8; verify:all 652/652.
T2 · S6 · inline · done · commit `deeaeed` pusheado; deploy `rr-content-3zlh9pemk` READY.
T3 · S1-S6 · inline · done · verificador independiente PASS en 7 afirmaciones; revisión nativa frenada por `lens_context_budget_exceeded` sin crear autoridad.

## Log

L1: "necesito que revises en versiones pasadas de el contenhub, y entenderas que el rr motion y rr image, son unas herramientas que creamos en craft anithing e indexamos ahi, porfa regresa eso".

L2: Corrección de diagnose: la implementación anterior (`791ab06`) era un editor canvas propio, no las herramientas Craft. La versión real está en la rama local `feat/exact-craft-editors`, no en GitHub; el commit final útil es `76a9baa` (CSP WASM), sobre `ed2bfed` (roundtrip de guardado).

L3: El humano eligió A2 (Material/Drive completo y usable), e2e históricos sí, y delegó la CSP; elegí B1 por ser exacta y no debilitar seguridad. Port terminado: 42 archivos / 82.637.438 bytes byte-idénticos a `76a9baa`, títulos `RR Imagen`/`RR Motion`, redirects por slug, menú Estudio con `EDITAR FOTO`/`EDITAR VIDEO`, bridge y Material completos. Se borraron los 4 archivos del canvas y las etiquetas que lo anunciaban. RED 3/3 → GREEN 8/8; `npm test` 652/652; `npm run build` OK; `verify:all` 0 errores con 5 warnings preexistentes.

L4: Deploy `rr-content-3zlh9pemk-rraliadosteam-2924s-projects.vercel.app` READY en el alias. Verificación independiente PASS: 42 blobs coinciden con `76a9baa`, HTML 200 con títulos correctos, WASM `application/wasm` (32,9 MB y 48,8 MB), redirects streamed `NEXT_REDIRECT;...;307;` hacia los dos index, menú con las dos etiquetas, CSP con `wasm-unsafe-eval` y sin `'unsafe-eval'`, 8/8 pruebas y HEAD local=remoto. Revisión nativa `review-523409490358041b` no creó autoridad por `lens_context_budget_exceeded`; no se reintentó el mismo target. No se ejecutó Playwright ni el arranque real del WASM en navegador.
