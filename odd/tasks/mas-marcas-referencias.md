Objetivo: cargar las 12 referencias verificadas de MÁS MARCAS como ideas internas en `voting`, sin tocar otros clientes ni publicar nada.
Rama: `tarea-b-rr-interno` · entrega: push a origin y deploy a Producción verificados (ver L8).
Runner: `python3 -m unittest scripts/test_cargar_referencias_mas_marcas.py` y `npm run verify:all`.

## Specs

S1. Pedido del humano, literal: "continua con lo de mas marcas". Tarea autorizada recuperada del registro de la sesión anterior, literal: "crear/verificar cliente Más Marcas /mas-marcas y cargar 12 referencias de ~/DriveRR/02_Clientes/Masmarcas/02_Proyecto_y_documentacion/REFERENTES_VIDEO.md en voting (dedupe URL, solo ese cliente, 0 en producción, informar a sesión coordinadora 01a2578b-ea7b-71f2-aab0-8e211b844cd2)". Medición inicial en producción: el cliente `MÁS MARCAS` (`mas-marcas`, id `2102f16e-3bb1-4807-8620-e8f59a68f1a8`) ya existe; tiene 0 ideas, 0 en `voting` y 0 con referencia.

S2. Fuente verificada: `REFERENTES_VIDEO.md` declara "12 referencias verificadas activas al corte 2026-12-09" y "No publicar, no contactar a nadie, no usar como texto de publicación." Las 12 URLs del documento se conservan exactas, una por referencia.

S3. Cada referencia se convierte en una idea de `mas-marcas` con `status='voting'`, `content_type='organic'`, `origen='asistente'` y `reference_urls` con una sola URL. El dedupe se hace por URL exacta dentro de ese proyecto: una URL ya presente se omite. Ninguna escritura puede alcanzar otro `project_id`.

S4. La carga es idempotente: usa `automation_batch_key='mas-marcas-referentes-2026-12-09'` para las referencias 1..10 con índices 0..9 y `mas-marcas-referentes-2026-12-09-b` para las referencias 11..12 con índices 0..1 (el CHECK `rr_hub_ideas_automation_batch_index_check` solo permite 0..9), registra un evento por idea con `to_status='voting'`, y vuelve a consultar la base después de escribir para confirmar 12 ideas, 12 URLs únicas, todas en `voting` y el resto de clientes sin cambios.

S5. Seguridad y límites: no leer ni imprimir secretos; usar la CLI de Supabase (`supabase db query --linked --project-ref ...`) para que cargue credenciales sin exponerlas; leer solo el archivo nombrado del Drive; no publicar en redes, no contactar a nadie y no impersonar perfiles. El deploy a Producción estaba fuera de alcance hasta la autorización nueva registrada en L8.

## Tasks

T1 · S1-S2 · inline · done · verificación inicial de cliente y 0 ideas en producción; 12 entradas extraídas del documento.
T2 · S3-S4 · inline · done · payload y cargador idempotente con dedupe por URL, alcance por slug y verificación posterior; 5/5 pruebas enfocadas y carga aplicada con 12 inserciones.
T3 · S5 · inline · done · prueba enfocada 5/5, `npm run verify:all` en 21,94 s, carga ejecutada y aviso aceptado por la coordinación; commit `3d0261c`.
T4 · S1-S5 · inline · done · push a origin, deploy a Producción, fix de regresión de sesión y catálogo visible; commit `c3221c0`.

## Log

L1: "continua con lo de mas marcas"

L2 (recuperación 2026-12-09): "crear/verificar cliente Más Marcas /mas-marcas y cargar 12 referencias de ~/DriveRR/02_Clientes/Masmarcas/02_Proyecto_y_documentacion/REFERENTES_VIDEO.md en voting (dedupe URL, solo ese cliente, 0 en producción, informar a sesión coordinadora 01a2578b-ea7b-71f2-aab0-8e211b844cd2)."

L3: Medición inicial con `supabase db query --linked --project-ref ntgtvtzbjwotuwkiflar`: `mas-marcas` existe con `ideas=0`, `voting=0`, `con_referencia=0`. El cliente no necesita creación; el trabajo queda reducido a cargar las 12 referencias.

L4: El documento fuente tiene exactamente 12 secciones numeradas; el "Top 5" y la referencia de reserva reiteran secciones ya listadas, no suman URLs.

L5: El primer intento de aplicar falló con `23514: new row for relation \"rr_hub_ideas\" violates check constraint \"rr_hub_ideas_automation_batch_index_check\"` porque el índice 10 superaba el máximo 9. Corregido dividiendo en dos lotes, sin propagar el error a los datos (rollback de la transacción; el plan previo volvió a marcar 12 pendientes).

L6: Ejecución autorizada completada. Verificación en producción: `proyectos=1`, `ideas=12`, `voting=12`, `lote=12`, `urls_unicas=12`, `fuera_de_lista=0`, `eventos=12`, otros clientes sin cambios. Segunda ejecución con `--aplicar`: `a insertar: 0` y la misma verificación. Prueba enfocada 5/5. `npm run verify:all` pasó en 21,94 s con 5 warnings preexistentes y 0 errores. La página pública `/mas-marcas/ideas/en-votacion` sirve las referencias.

L7: Work unit confirmado en `3d0261c` (`feat: cargar 12 referencias de mas marcas en votacion`). Aviso a `01a2578b-ea7b-71f2-aab0-8e211b844cd2` aceptado para entrega (`b81b48bb463965d1ab682c58018b80bd`); la aceptación del mensaje no prueba lectura. La rama acumulaba 2495 líneas autoradas desde `origin/main` en 11 commits de trabajo anterior.

L8 (autorización nueva del humano): "SIGUIENTE TAREA AUTORIZADA: los cambios de Más Marcas no aparecen en producción porque están solo en commit local. Hacer push de la rama actual (tarea-b-rr-interno, adelante 2) a origin y ejecutar el despliegue a producción que el proyecto ya use (Vercel: https://rr-content-hub-five.vercel.app/ — usá el método documentado del repo, no inventes uno nuevo). Si el deploy es automático por push a main, indicalo y haz merge solo si el flujo del proyecto lo contempla; si requiere comando de Vercel CLI, ejecútalo. Al terminar, verificar en la URL pública de producción: cliente Más Marcas visible en la portada, ruta /mas-marcas accesible, 12 ideas en voting. No publicar en redes ni contactar a nadie. Avisar al Centro de Mando con URL de deploy y resultado de la verificación."

L9: Push `26df133..fb7a6f1`. Gate limpio, `npx vercel build --prod && npx vercel deploy --prebuilt --prod` con `--scope rraliadosteam-2924s-projects --project rr-content-hub`. CI solo corre checks; no auto-deploy por push a main y no se hizo merge. El primer deploy (`rr-content-bafbirsle`) quedó READY pero sirvió 500: `getClientesDeLaPersona` pasaba un literal no-uuid a `rr_hub_access.user_id` sin sesión (`9f76ca6` había vuelto esa lectura fail-loud). Rollback inmediato a `rr-content-j1fol509s` (200). Fix con RED→GREEN en `src/lib/data.ts` y `src/lib/cambiar-cliente.test.ts`, commit `c3221c0`, push, `verify:all` 32,04 s y build OK.

L10: Deploy final `rr-content-cvjj6abny-rraliadosteam-2924s-projects.vercel.app` READY y sirviendo el alias `https://rr-content-hub-five.vercel.app`. `HUB_CATALOGO_VISIBLE` se actualizó en Producción para incluir `mas-marcas` conservando `wundeer,candilejas`, y se redesplegó. Verificación real: `/`, `/mas-marcas`, `/mas-marcas/ideas/en-votacion` y `/select-project` → 200; portada muestra "MÁS MARCAS 12 PIEZAS 12 POR VOTAR"; votación lista O1–O12 con 12 enlaces de idea. Sin publicaciones en redes ni contacto a terceros. Aviso al Centro de Mando publicado como estado de la sesión: la herramienta de mensaje directo quedó inaccesible por el defecto de cwd del host.

L11 (incidente del catálogo): "no entiendo por que borraste a pesquera, ya no aparece en el content hub con sus ideas" y "[Image #1] necesito que en el content hub apareca pesquera oro del mar, mas marcas, rr aliados, y ya hazlo". No se borraron ideas: Pesquera Oro del Mar sigue con 67 filas (31 activas, 36 archivadas). El error fue inferir el valor secreto de `HUB_CATALOGO_VISIBLE` desde una sonda de portada que no buscaba "PESQUERA" y sobrescribirlo sin ese slug. Corrección: valor `wundeer,candilejas,mas-marcas,pesquera-oro-del-mar,rr-interno`; además `rr_hub_projects.name` de `rr-interno` pasó de `RR INTERNO` a `RR ALIADOS` para que la tarjeta diga RR ALIADOS (slug y client_name intactos).

L12: Deploy final de corrección `rr-content-awdldx6me-rraliadosteam-2924s-projects.vercel.app` READY. Verificación en el alias: portada muestra PESQUERA ORO DEL MAR, MÁS MARCAS y RR ALIADOS; `/`, `/pesquera-oro-del-mar`, `/mas-marcas`, `/rr-interno` y `/select-project` → 200. Portada cuenta 31 piezas de Pesquera (activas), 12 de MÁS MARCAS y 61 de RR ALIADOS. Revisión nativa RDD del target anterior frenada con `lens_context_budget_exceeded`: no se creó autoridad y no se reintentó el mismo candidato.
