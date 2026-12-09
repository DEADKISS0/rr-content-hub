Objetivo: dar al Hub un mapa estratégico por cliente con datos reales de proceso y dejar explícito el vínculo cliente↔carpeta de Drive, sin sincronía desatendida ni credenciales nuevas.
Rama: `tarea-b-rr-interno` · entrega: work units con commit local, push y deploy tras gate.
Runner: `npm test`, `npm run verify:all`, `npm run build` y sondas HTTP en `https://rr-content-hub-five.vercel.app`.

## Specs

S1. Pedido del humano, literal: "Bien asi como esta me gusta, ahora sin dañar nada, vamos a hacer una planificacion para mejorar los flujos hacer el desarrollo mas funcional, al conectaarlo real con el drive, para todo el tema de la estrategia de contenido se ve a en driagramas por cliente, para uno tener los puntos de dotos, la cantidad de contenido todo, invesitga lo que necesites y planea y me cuentas".

S2. Autorización para empezar, literal: "dale, comienza". Alcance aprobado: Fase 0 (mapa con datos existentes) y Fase 1 (vínculo cliente↔Drive). Quedan fuera Fase 2-4.

S3. Fase 0: pantalla `/<slug>/estrategia` con diagrama por cliente que derive de `rr_hub_ideas` y `graficas.ts`: total, por fase, por arista/categoría, orgánico vs pauta, origen, votos/cambios, `due_at` y publicadas. Debe decir en pantalla que mide PROCESO, no rendimiento. No inventar pilares, audiencia ni KPIs.

S4. Fase 1: migración nueva con columnas nullable `drive_folder_id` y `drive_shared_drive_id` en `rr_hub_projects`; enlaces reales por cliente y preselección del Picker cuando exista el id. Sin refresh token, sin service account, sin lectura desatendida y sin borrar nada de Drive.

S5. Seguridad: no tocar `flow.ts`, RLS, roles, catálogo visible, editores Craft ni credenciales. La demo sigue marcada `demo:true`. La UI no muestra carpetas demo como reales.

S6. Verificación: prueba fallida primero para el armador del mapa y para el binding; `npm run verify:all`; build; migración aplicada con verificación posterior; deploy; portada y rutas existentes sin regresión.

S7. Autorización para continuar con la siguiente fase, literal: "Dale continua". Alcance nuevo: Fase 2 (estrategia como dato humano), sin cargar ids de Drive ni generar estrategia automática.

S8. Fase 2: tabla nueva `rr_hub_strategy_pillars` por `project_id` con pilar, audiencia, etapa de embudo, cadencia, meta de volumen y notas; solo escritura desde Route Handler con guard de admin; sin backfill ni datos inventados.

S9. El mapa por cliente muestra los pilares cargados desde la base; si no hay filas dice "sin pilares cargados". Se mantiene la separación PROCESO vs RENDIMIENTO.

## Tasks

T1 · S3-S5 · gentle-ai-worker · done · mapa estratégico por cliente y entrada ESTRATEGIA; RED por módulo ausente → GREEN 22/22; verify:all 674/674.
T2 · S4-S5 · gentle-ai-worker · done · migración aditiva, `VinculoDrive`, enlace real y Picker preseleccionado; RED 20 falladas → GREEN 23/23; verify:all 697/697.
T3 · S4-S6 · inline · done · migración aplicada por CLI porque `validar-sql.py` no tiene pglast y `aplicar-migracion.py` tiene token vencido; 2 columnas nullable verificadas y 7 proyectos sin cambios.
T4 · S6 · inline · done · commits `8f200a9` y `d9316b1` pusheados; deploy `rr-content-ork79oirx` READY.
T5 · S1-S6 · inline · done · verificador independiente PASS en 6 puntos; migración verificada por el padre con `con_id=0, total=7`.
T6 · S7-S9 · gentle-ai-worker · done · tabla de pilares, helper, API admin, formulario, enlace admin y lectura en el mapa; RED→GREEN 36/36; verify:all 734/734.
T7 · S8-S9 · inline · done · migración aplicada con `supabase db query --file`; 0 pilares, índice único presente, 7 proyectos sin cambios.
T8 · S9 · inline · done · commit `a2a2ca7`, deploy `rr-content-jf42temw2` READY; verificador independiente PASS en 7 afirmaciones.

## Log

L1: "Bien asi como esta me gusta, ahora sin dañar nada, vamos a hacer una planificacion para mejorar los flujos hacer el desarrollo mas funcional, al conectaarlo real con el drive, para todo el tema de la estrategia de contenido se ve a en driagramas por cliente, para uno tener los puntos de dotos, la cantidad de contenido todo, invesitga lo que necesites y planea y me cuentas".

L2: "dale, comienza".

L3: Investigación previa: `drive.file` + token en memoria; sin lectura desatendida; fallback demo marcado; `metrics` vacío y prohibido graficar como rendimiento; roadmap solo de Wundeer y hardcoded; no hay client↔Drive id persistido. Fase 0 usa solo datos reales de proceso; Fase 1 agrega solo dos columnas nullable y links/preselección.

L4: Fase 0 terminada: `estrategia-map.ts` agrega ideas y votos reales sin leer `metrics`; `/<slug>/estrategia` muestra fases, aristas, tipo, origen, votos, fechas, publicaciones y brechas con leyenda «PROCESO, NO RENDIMIENTO»; entrada ESTRATEGIA en la navegación. RED por módulo ausente, GREEN 22/22; verify:all 72 archivos / 674 pruebas, 0 errores y 5 warnings preexistentes.

L5: Fase 1 en código: `20261209_hub_drive_binding.sql` agrega dos columnas nullable sin backfill; `data.ts` expone `VinculoDrive`; material muestra enlace real o «SIN CARPETA ASIGNADA» y etiqueta demo; Picker preselecciona carpeta válida. RED 20 falladas / 2 pasadas, GREEN 23/23; verify:all 73 archivos / 697 pruebas, 0 errores y 5 warnings preexistentes.

L6: Migración aplicada en Producción con `supabase db query` porque las dos herramientas documentadas fallan por entorno (`pglast` ausente y token de Management API vencido). Verificación: `drive_folder_id` y `drive_shared_drive_id` existen, `data_type=text`, `is_nullable=YES`, `column_default=null`; `rr_hub_projects` sigue con 7 filas. No se cargaron ids reales: eso requiere decisión y links de Dirección.

L7: Work unit `8f200a9` pusheado. Revisión nativa `review-f9d850535c7b683a` encontró R4-001: cliente con solo `drive_shared_drive_id` mostraba el enlace pero el Picker abría en raíz. Corrección acotada a 29 líneas en `d9316b1`: `carpetaPadreDelPicker` delega en `carpetaDelCliente`, con una sola regla de preferencia; RED 2 falladas / 23 pasadas, GREEN 25/25. Validación aprobada y acknowledgeada (`gentle-ai.review-acknowledged/v1`, `e2effa8e…`). Advisories no bloqueantes: tipo `CarpetaVinculada` también representa shared drive; guard de términos prohibidos más angosto que su test; pruebas de UI leen texto, no render.

L8: Deploy `rr-content-ork79oirx-rraliadosteam-2924s-projects.vercel.app` READY en el alias. Verificación pública: `/wundeer/estrategia` 200 en alias y deploy con MD5 idéntico y leyenda «PROCESO, NO RENDIMIENTO», sin KPIs inventados; menú con ESTRATEGIA, EDITAR FOTO y EDITAR VIDEO más las entradas anteriores; `/wundeer/material` muestra «SIN CARPETA ASIGNADA»; Craft editors siguen 200; 47/47 pruebas enfocadas; HEAD local=remoto. Verificador no pudo consultar Supabase desde su scratch; el padre cerró esa prueba con `con_id=0, total=7`.

L9: "Dale continua". Se habilita Fase 2. No hay links reales de Drive ni decisión de credenciales para Fase 3, así que no se cargan ids ni se genera estrategia automática.

L10: Fase 2 en código: `rr_hub_strategy_pillars` sin backfill ni políticas, helper validado, `getPilaresEstrategia`, API `POST /api/admin/estrategia` con `requireAdmin`, pantalla `/audit/admin/estrategia` enlazada desde `/audit/admin`, y mapa con «sin pilares cargados» cuando no hay filas. RED por módulo ausente → GREEN 36/36; verify:all 74 archivos / 734 pruebas, 0 errores y 5 warnings preexistentes.

L11: Migración de pilares aplicada con `supabase db query --file` porque pasar el SQL como argumento hizo que el CLI leyera los comentarios como flags. Verificación: `pilares=0`, `proyectos=7`, índices `rr_hub_strategy_pillars_pkey` y `rr_hub_strategy_pillars_project_pilar_idx`. No se cargaron pilares: Dirección debe escribirlos desde `/audit/admin/estrategia`.

L12: Deploy `rr-content-jf42temw2-rraliadosteam-2924s-projects.vercel.app` READY en el alias. Verificación independiente PASS: estrategia de Wundeer y Pesquera 200 con «PROCESO, NO RENDIMIENTO» y «sin pilares cargados», HTML alias=deploy, admin 404 anónimo, `requireAdmin` antes de DB, `project_id` resuelto por slug, migración sin INSERT/políticas/grants, 36/36 pruebas y HEAD=remoto. Revisión nativa `review-949d7f0225ada187` aprobada y acknowledgeada (`5527ec49…`). Advisories no bloqueantes: límite silencioso de 100 pilares, nombres de campo en errores, fallback anon que puede simular vacío, y no idempotencia ante reintento.
