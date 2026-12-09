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

## Tasks

T1 · S3-S5 · gentle-ai-worker · done · mapa estratégico por cliente y entrada ESTRATEGIA; RED por módulo ausente → GREEN 22/22; verify:all 674/674.
T2 · S4-S5 · gentle-ai-worker · done · migración aditiva, `VinculoDrive`, enlace real y Picker preseleccionado; RED 20 falladas → GREEN 23/23; verify:all 697/697.
T3 · S4-S6 · inline · done · migración aplicada por CLI porque `validar-sql.py` no tiene pglast y `aplicar-migracion.py` tiene token vencido; 2 columnas nullable verificadas y 7 proyectos sin cambios.
T4 · S6 · inline · in_progress · gate, commit, push y deploy.
T5 · S1-S6 · inline · pending · verificación pública y cierre del ODD.

## Log

L1: "Bien asi como esta me gusta, ahora sin dañar nada, vamos a hacer una planificacion para mejorar los flujos hacer el desarrollo mas funcional, al conectaarlo real con el drive, para todo el tema de la estrategia de contenido se ve a en driagramas por cliente, para uno tener los puntos de dotos, la cantidad de contenido todo, invesitga lo que necesites y planea y me cuentas".

L2: "dale, comienza".

L3: Investigación previa: `drive.file` + token en memoria; sin lectura desatendida; fallback demo marcado; `metrics` vacío y prohibido graficar como rendimiento; roadmap solo de Wundeer y hardcoded; no hay client↔Drive id persistido. Fase 0 usa solo datos reales de proceso; Fase 1 agrega solo dos columnas nullable y links/preselección.

L4: Fase 0 terminada: `estrategia-map.ts` agrega ideas y votos reales sin leer `metrics`; `/<slug>/estrategia` muestra fases, aristas, tipo, origen, votos, fechas, publicaciones y brechas con leyenda «PROCESO, NO RENDIMIENTO»; entrada ESTRATEGIA en la navegación. RED por módulo ausente, GREEN 22/22; verify:all 72 archivos / 674 pruebas, 0 errores y 5 warnings preexistentes.

L5: Fase 1 en código: `20261209_hub_drive_binding.sql` agrega dos columnas nullable sin backfill; `data.ts` expone `VinculoDrive`; material muestra enlace real o «SIN CARPETA ASIGNADA» y etiqueta demo; Picker preselecciona carpeta válida. RED 20 falladas / 2 pasadas, GREEN 23/23; verify:all 73 archivos / 697 pruebas, 0 errores y 5 warnings preexistentes.

L6: Migración aplicada en Producción con `supabase db query` porque las dos herramientas documentadas fallen por entorno (`pglast` ausente y token de Management API vencido). Verificación: `drive_folder_id` y `drive_shared_drive_id` existen, `data_type=text`, `is_nullable=YES`, `column_default=null`; `rr_hub_projects` sigue con 7 filas. No se cargaron ids reales: eso requiere decisión y links de Dirección.
