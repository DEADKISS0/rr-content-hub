Objetivo: borrar las 61 ideas de RR ALIADOS que ya viven en el Drive, sin tocar otros clientes, y entregar un informe priorizado de navegación y permisos del Hub.
Rama: `tarea-b-rr-interno` · entrega: cambio de datos en Producción con respaldo previo + informe; sin PR ni deploy por este documento.
Runner: `supabase db query --linked --project-ref ntgtvtzbjwotuwkiflar` y sondas HTTP públicas; no leer secretos.

## Specs

S1. Pedido del humano, literal: "Que mejoras le ves al content hub, ahy tiene muchos bugs, y sientoq ue es dificil de navegar y a que el que no lo caonozca se le hara dificil de navegar, tambien el tema de los permisos y eso esta muy bugeado, revisa muy bien eso, y quítale las ideas que tiene rr aliados como tal, ya que no hemos subido".

S2. Aclaración del humano, literal: "Es que esas ideas son las que estan de fotos, entonces ya estan en el drive borralas de ahi". Confirmado: son las 61 ideas del proyecto `rr-interno` (RR ALIADOS), no las de Pesquera ni MÁS MARCAS.

S3. Antes de borrar se guarda un respaldo local de las 61 ideas y de las siete tablas hijas con FK cascade (`rr_hub_assets`, `rr_hub_categoria_migra`, `rr_hub_comments`, `rr_hub_events`, `rr_hub_reference_captures`, `rr_hub_script_versions`, `rr_hub_votes`). El respaldo queda fuera del repo, en `/tmp`.

S4. El borrado se limita a `project_id = (select id from rr_hub_projects where slug='rr-interno')`. Después de borrar se verifica: 0 ideas en `rr-interno`, 0 filas huérfanas en las tablas hijas, y conteos idénticos en todos los demás clientes.

S5. El informe separa defects probados de sospechas, cita `path:line`, y distingue arreglos rápidos de cambios estructurales. No se implementa ningún cambio de código sin autorización nueva.

## Tasks

T1 · S1-S5 · inline · done · exploración de navegación, permisos y dependencias de borrado.
T2 · S3 · inline · done · respaldo en `/tmp/rr-interno-backup-20261208-224837.json`: 61 ideas, 64 assets y 0 filas en las otras cinco tablas hijas.
T3 · S2-S4 · inline · done · 61 ideas borradas; `rr-interno=0`, otros clientes idénticos, 0 huérfanos; respaldo conservado.
T4 · S1-S5 · inline · done · informe entregado en la tabla `hub-mejoras` con 14 hallazgos y orden recomendado.

## Log

L1: "Que mejoras le ves al content hub, ahy tiene muchos bugs, y sientoq ue es dificil de navegar y a que el que no lo caonozca se le hara dificil de navegar, tambien el tema de los permisos y eso esta muy bugeado, revisa muy bien eso, y quítale las ideas que tiene rr aliados como tal, ya que no hemos subido".

L2 (respuesta a la pregunta de alcance): "Es que esas ideas son las que estan de fotos, entonces ya estan en el drive borralas de ahi".

L3: Medición previa: `rr-interno` = 61 ideas; las siete tablas hijas tienen FK con `ON DELETE CASCADE` hacia `rr_hub_ideas`. Resto de clientes: Candilejas 16, MÁS MARCAS 12, Pesquera 67 (31 activas), Wundeer 41, BOGA 0, Satiro 0.

L4: Respaldo tomado antes de cualquier borrado: `/tmp/rr-interno-backup-20261208-224837.json`, con el proyecto, 61 ideas y 64 assets; las otras cinco tablas hijas están vacías para esas ideas.

L5: Borrado ejecutado: `61` filas eliminadas en `rr_hub_ideas`. Verificación posterior: `boga=0`, `candilejas=16`, `mas-marcas=12`, `pesquera-oro-del-mar=67`, `rr-interno=0`, `satiro=0`, `wundeer=41`; 0 huérfanos en eventos, comentarios, assets y votos. Portada pública: RR ALIADOS pasó a 0 piezas y los demás conteos quedaron iguales; `/rr-interno` sigue 200.

L6: Informe entregado en la tabla `hub-mejoras` (14 hallazgos, 13 probados y 1 sospecha). Orden recomendado: U1/U2/U3/U4/T1 como arreglos rápidos; U5 como fuente única de rol; P5 y P6 requieren decisión de producto; P1/P2/P3/P4 son cambios estructurales con prueba fallida primero. No se implementó código: S5.

L7: Verificador independiente `gentle-ai-verify` PASS en las seis afirmaciones del borrado: `rr-interno=0`, conteos del resto idénticos, 0 huérfanos en las siete tablas con FK, portada con RR ALIADOS 0 y sin el `61`, `/rr-interno` 200, y respaldo con 61 ideas / 64 assets. No propuso tests de regresión: fue una mutación única de datos, sin cambio de código que fijar.
