Objetivo: corregir la autorización del Hub para que use solo la identidad firmada del servidor, dejar de votar/actuar con perfiles declarados por el navegador y permitir mover piezas arrastrando en el tablero Kanban con transiciones válidas.
Rama: `tarea-b-rr-interno` · entrega: work units con commit local, push y deploy tras gate.
Runner: `npm run verify:all`, `npm run build` y sondas HTTP reales.

## Specs

S1. Pedido del humano, literal: "si porfa ayudame a arreglar eso de el acceso ya que ahora mismo tiene disque codigo pero tambien lo de el nombre, no deja votar, mejor dicho hay mucho bug, quiero que se pueda cambiar el estado de las ideas solo arrastrando tipo canban y asi".

S2. Autoridad: la identidad y el rol salen de la cookie firmada (`src/lib/quien-es.ts`) y de `rr_hub_access`. El navegador NO puede declarar `actorProfile`, `voterProfile`, `authorProfile` ni `role`; cualquier campo viejo se ignora sin romper al cliente que todavía lo mande.

S3. Un solo resolvedor de rol para página, API y votos: sin sesión = `client_viewer` de solo lectura; con sesión sin fila = sin permisos de escritura; con fila = `role_in_project`. Se elimina el default `?? 'owner'` y la rama que daba `abierto: true` con `proyecto: null` para escrituras.

S4. Votar y comentar funcionan con la identidad de la cookie; el voto sigue limitado por `voterToken` para duplicados, nunca por el perfil que mande el cliente. Las写出来 de eventos llevan `actor_id` cuando hay sesión y `actor_label` verificable.

S5. Kanban: arrastrar una tarjeta a otra columna llama a `POST /api/workspace/transition` con `fromStatus`/`toStatus`; el destino se calcula solo desde `allowedTransitions(role, from)` y los estados de `queues.ts`. Sin移 library nueva: HTML5 drag nativo, con botones de movimiento como alternativa táctil. Actualización optimista con rollback y mensaje del servidor si falla; `router.refresh()` tras éxito.

S6. No cambiar lectura pública, catálogo visible, editores Craft, estrategia ya desplegada ni RLS. No guardar tokens nuevos.

S7. Verificación: pruebas RED→GREEN para suplantación de perfil, resolución de rol y destinos de arrastre; actualizar pruebas que hoy fijan el comportamiento viejo; `npm run verify:all`, build, deploy y comprobación de que portada, votación y editores siguen vivos.

S10. Pedido nuevo del humano, literal: "[Image #1] aun no me deja votar ni crear pieza, porfavor quita esa restriccion". La restricción a quitar es la sesión huérfana: elegir un perfil del equipo debe crear una cookie firmada válida sin código de cuatro dígitos ni Google.

S11. `/api/perfil-sesion`: acepta `{email, proyecto}`; comprueba en `rr_hub_profiles` que el correo existe, está activo y es `is_team_member` (o super-admin), y que el slug está en el catálogo. Compone la sesión desde los valores de la base, nunca desde el correo escrito por el navegador. Misma cookie `httpOnly`/`sameSite`/`secure`/`path` que `/api/entrar`. Sin service-role, sin tokens nuevos y sin aceptar correos arbitrarios.

S12. El selector de perfil dispara esa bootstrap y los transportes (`postWorkspaceAction`, `createIdea`, `voteIdea`) esperan a que la cookie exista antes de mutar. Sin perfil válido siguen 403; con perfil verificado, votar y crear funcionan.

## Tasks

T1 · S2-S4 · gentle-ai-worker · done · cookie-only, resolvedor único, voto/comentario por sesión y eventos con actor_id; RED 10 falladas → GREEN 52/52; verify:all 735/735.
T2 · S5 · gentle-ai-worker · done · drag nativo con destino válido, optimismo/rollback, botones táctiles y limpieza de perfiles; RED 7 falladas → GREEN 16/16; verify:all 751/751.
T3 · S7 · inline · done · commits `98d2d5e`/`1cbab19`/`3a43bc5`/`acb636a`; deploy `rr-content-brl0kx16a` READY.
T4 · S1-S7 · inline · done · verificador independiente PASS en 6 afirmaciones; revisión aprobada y acknowledgeada.
T9 · S10-S12 · gentle-ai-worker · done · bootstrap desde perfil verificado y equipo público sin sesión; RED→GREEN 24/24; verify:all 780/780.

## Log

L1: "si porfa ayudame a arreglar eso de el acceso ya que ahora mismo tiene disque codigo pero tambien lo de el nombre, no deja votar, mejor dicho hay mucho bug, quiero que se pueda cambiar el estado de las ideas solo arrastrando tipo canban y asi".

L2: Exploración: `actorProfile`/`voterProfile`/`authorProfile` viajan en el cuerpo y son usados por `route.ts`; `miRol` dice `client_viewer` pero `transition` devuelve 403 al mismo visitante; `page.tsx` mostraba `owner` por defecto; los eventos de transición no guardan `actor_id`. El tablero usa `ProjectMap` con columnas de `queues.ts`, sin librería de drag y con la tarjeta como `<a>` stretched-link.

L3: T1 implementado: se borró `roleForPerfilElegido` y el modo `abierto:true` para escrituras; `resolverRol`/`rolParaProyecto` usan solo cookie y `rr_hub_access`; voto/comentario por email de la cookie con `voterToken` anti-duplicado; eventos con `actor_id` y `actor_label`; `page.tsx` sin `?? 'owner'`; `workspace-client.ts` dejó de mandar perfiles. RED 10 falladas / 42 pasadas, GREEN 52/52; verify:all 74 archivos / 735 pruebas, 0 errores y 5 warnings preexistentes.

L4: T2 implementado: `destinoDelDrop` usa solo `allowedTransitions` + columnas de `queues.ts`; 0 o >1 candidatos bloquean el drop. `ProjectMap` recibe rol obligatorio por `project-dashboard` e `ideas-board`; agarre `⋮⋮ ARRASTRAR` dentro de la tarjeta, `onDragOver`/`onDrop` por columna, override optimista con rollback y `role="status"`, in-flight set, `router.refresh()`, y botones táctiles de los mismos destinos. Se autorizó ampliar superficies con `ideas-board.tsx`. RED 7 falladas / 9 pasadas, GREEN 16/16; verify:all 75 archivos / 751 pruebas, 0 errores y 5 warnings preexistentes.

L5: Revisión `review-7032d031cdbe688b` encontró 4 findings críticos en el override optimista; corrección 1 fue rechazada por regresión (limpiaba antes del refresh), corrección 2 conserva `{from,to}` hasta que `ideas` trae otro estado y limpia de inmediato en error. Nueva revisión `review-9c609e3bdedda42f` aprobada y acknowledgeada (`b0d3c549…`). `verify:all` final 756/756, build OK. Verificador independiente PASS: POST anónimo con `actorProfile` forjado devuelve 403 y no cambia la idea; sin campos de perfil como identidad; rol cookie-only; destino de drag desde `allowedTransitions` + `BOARD_COLUMNS`; portada, tablero, estrategia y editores 200; HEAD=remoto.

L6: Screenshot del humano: perfil «ANDRÉS SANTIAGO ROSAS RIOS» elegido, `SIN EQUIPO DE VOTACIÓN CONFIGURADO` y mensaje «No se pudo comprobar tu acceso a esa operacion.». Causa medida: el perfil vive en `localStorage` y la API exige cookie firmada; `/api/workspace/equipo` también exige cookie, por eso el dropdown del shell sale vacío. `rr_hub_profiles` sí tiene el perfil activo y `is_team_member=true`, pero no hay fila en `rr_hub_access` para Pesquera; `esSuperAdmin` lo resolvería como owner si la cookie existiera.

L7: Fix `fad4fca`: `POST /api/perfil-sesion` firma cookie desde perfil verificado en DB; `/api/workspace/equipo` sin sesión devuelve equipo activo y `clientes=[]`; transportes esperan bootstrap. Deploy `rr-content-4t43kw0wq` READY. Verificador independiente PASS: equipo 21/0, cookie real 200 con atributos correctos, falso 403 sin cookie, nombre de la base aunque el cuerpo intente inyectarlo, `mi-rol=owner` con cookie, 24/24 pruebas. Revisión nativa: consentimiento declinado para este candidato, respetado sin reintento.
