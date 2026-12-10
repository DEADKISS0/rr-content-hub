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

T1 · S3-S4 · gentle-ai-worker · pending · quitar la exclusión redundante y unificar la regla de drop.
T2 · S5 · inline · pending · gate, commit y preview desde esta rama.
T3 · S1-S5 · inline · pending · revisión humana; solo con OK merge a `main` y deploy.

## Log

L1: "no me deja cambair el estado arrantrtando por el canban"

L2: Diagnóstico con path:line: `src/components/project-map.tsx:222` filtra la columna propia; `:416` vuelve a filtrarla en `onDrop`; `src/lib/board-drag.ts:48` ya garantiza unicidad de destino. El cableado `dataTransfer` es correcto (`:536` / `:409`).
