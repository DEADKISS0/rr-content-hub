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

T1 · S3-S4 · gentle-ai-worker · done · encabezado dinámico y próximo paso derivado del flujo; RED→GREEN 9/9; verify:all 789/789.
T2 · S5 · inline · done · commit `f5cb6bf` en `mejora/flujos-simples`; preview `rr-content-jw29i0xd7` READY; revisión no debida (`under_budget`).
T3 · S2-S5 · inline · blocked · espera revisión humana del preview; solo con OK pasar a `main` y desplegar Producción.

## Log

L1: "mejorar flujos keeep simple"

L2: "que todas las mejoras, los cambios que le metamos, yo lo pueda visualizar como en otra rama, saber que todo funciona, saber que no se ha dañado nada como tal y ahí sí se deploya al main".

L3: Base estable: `1447a08` en `tarea-b-rr-interno`, con votos/crear/Kanban/editores verificados. La rama de trabajo es `mejora/flujos-simples`; `main` y Producción quedan intactos hasta aprobación.

L4: Preview verificado en navegador: con perfil real elegido, `/wundeer/ideas` muestra encabezados `01 / 05` … `05 / 05` y 36 bloques `PRÓXIMO PASO`; `mi-rol` devuelve `owner` vía sesión. Rutas base 200, portada con clientes visibles, `/api/workspace/equipo` 200 y `/api/perfil-sesion` 403 para perfil falso. Revisión nativa `under_budget`, sin review debida.
