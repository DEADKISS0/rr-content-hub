Objetivo: hacer que arrastrar una tarjeta en el Kanban mueva el estado siempre que el movimiento sea válido, sin inventar transiciones ni debilitar la validación del servidor.
Rama: `mejora/kanban-drag-fix`, creada desde `1447a08`. No mergear ni desplegar a `main` sin aprobación.
Runner: `npm run verify:all`, build y preview desde esta rama.

## Specs

S1. Pedido del humano, literal: "no me deja cambair el estado arrantrtando por el canban".

S2. Causa medida: `ProjectMap` filtra la columna de origen en `destinosValidos` y en `onDrop`, aunque `destinoDelDrop` ya devuelve `null` cuando hay 0 o >1 candidatos. Eso elimina 7 movimientos válidos dentro de la misma columna y deja tarjetas sin agarre ni botones. Además, el resaltado y `onDragOver` no aplicaban la exclusión, así que el drop podía aceptarse visualmente y luego fallar en silencio.

S3. Corrección mínima: usar una sola regla para agarre, resaltado, `onDragOver`, `onDrop` y botones táctiles: `destinoDelDrop(role, from, column.statuses)`. Quitar la exclusión de columna de origen. Ninguna transición nueva; `flow.ts` y la API siguen siendo la autoridad.

S4. No tocar `flow.ts`, `queues.ts`, autorización, votos, editores Craft ni esquema. La API vuelve a leer el estado real y devuelve 409 si cambió.

S5. Verificación: pruebas RED→GREEN para movimientos intra-columna de un solo candidato y para que la ambigüedad siga devolviendo `null`; `verify:all`, build, preview y prueba real de arrastre en el navegador.

## Tasks

T1 · S3-S4 · gentle-ai-worker · done · regla única `destinoDelDrop`; RED 2 fallos → GREEN 27/27; verify 786/786.
T2 · S5 · inline · done · commit `b9f63a4`; preview `rr-content-fgc1hp3cz` READY, `/wundeer` 200; native review aprobado.
T3 · S1-S5 · inline · done · preview integrada `rr-content-hvi2gjvxv`; drop real verificado con fetch interceptado y sin mutar datos; queda OK humano para `main`.

## Log

L1: "no me deja cambair el estado arrantrtando por el canban"

L2: Diagnóstico con path:line: `src/components/project-map.tsx:222` filtra la columna propia; `:416` vuelve a filtrarla en `onDrop`; `src/lib/board-drag.ts:48` ya garantiza unicidad de destino. El cableado `dataTransfer` es correcto (`:536` / `:409`).

L3: Fix aplicado en `b9f63a4`. Se quitaron ambas exclusiones; agarre, resaltado, `onDragOver`, `onDrop` y botones usan solo `destinoDelDrop`. Pruebas 27/27, verify 786/786, tsc y build OK; 5 warnings preexistentes. Native review `review-aa20c4fb07250e85` approved y acknowledgement consumido. Advertencia no bloqueante R3-001: las pruebas son de texto/helper y no prueban el gesto real.

L4: Segundo reporte del humano: "no funciona lo de canban". Causa real medida en navegador: en la preview aislada del fix, elegir perfil no refrescaba la página y el tablero seguía con `client_viewer`, sin agarre; con recarga manual aparecía 1 agarre y el drop llamaba a `/api/workspace/transition` con `pending_approval → needs_changes`. Se integró el refresh de `mejora/cambio-cliente-perfiles` con el fix en `mejora/preview-integrada` (`def741b`, `995da12`). Preview `rr-content-hvi2gjvxv` READY: tras elegir perfil aparece el agarre sin recargar; `dragstart`/`dragover`/`drop` simulados con `fetch` interceptado generaron exactamente una llamada a `/api/workspace/transition`, sin mutar datos.
