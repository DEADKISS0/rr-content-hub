Objetivo: mejorar los flujos del Hub con cambios mínimos y visibles, sin rediseñar el motor de estados ni tocar lo que ya funciona.
Rama: `mejora/flujos-simples`, creada desde `1447a08` (base estable verificada). No mergear ni desplegar a `main` sin aprobación explícita del humano.
Runner: `npm run verify:all`, `npm run build` y preview de Vercel desde esta rama.

## Specs

S1. Elección del humano, literal: "mejorar flujos keeep simple".

S2. Regla de proceso del humano, literal: "que todas las mejoras, los cambios que le metamos, yo lo pueda visualizar como en otra rama, saber que todo funciona, saber que no se ha dañado nada como tal y ahí sí se deploya al main".

S3. No cambiar el motor de 15 estados, `flow.ts`, `queues.ts`, la autorización por cookie ni el Kanban drag verificado. Solo mejoras de lectura del flujo en pantalla.

S4. Mejoras mínimas autorizadas: (a) el encabezado de columnas del tablero debe mostrar el número real de columnas, no un `/04` fijo con 5 columnas; (b) cada tarjeta debe mostrar un único «PRÓXIMO PASO» derivado de `allowedTransitions(role, status)` y del estado real, sin inventar textos ni estados; (c) mantener el botón/arrastre existente y no duplicar acciones.

S5. Verificación: pruebas RED→GREEN de las dos mejoras, `verify:all`, build, deploy de preview desde esta rama y comprobación de que portada, votos, crear idea, editores Craft y API siguen igual que en la base.

## Tasks

T1 · S3-S4 · gentle-ai-worker · pending · encabezado dinámico y próximo paso derivado del flujo, con pruebas.
T2 · S5 · inline · pending · gate, commit local y deploy de preview desde `mejora/flujos-simples`.
T3 · S2-S5 · inline · pending · revisión humana del preview; solo con OK pasar a `main` y desplegar Producción.

## Log

L1: "mejorar flujos keeep simple"

L2: "que todas las mejoras, los cambios que le metamos, yo lo pueda visualizar como en otra rama, saber que todo funciona, saber que no se ha dañado nada como tal y ahí sí se deploya al main".

L3: Base estable: `1447a08` en `tarea-b-rr-interno`, con votos/crear/Kanban/editores verificados. La rama de trabajo es `mejora/flujos-simples`; `main` y Producción quedan intactos hasta aprobación.
