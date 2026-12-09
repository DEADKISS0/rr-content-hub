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

## Tasks

T1 · S2-S4 · gentle-ai-worker · done · cookie-only, resolvedor único, voto/comentario por sesión y eventos con actor_id; RED 10 falladas → GREEN 52/52; verify:all 735/735.
T2 · S5 · gentle-ai-worker · done · drag nativo con destino válido, optimismo/rollback, botones táctiles y limpieza de perfiles; RED 7 falladas → GREEN 16/16; verify:all 751/751.
T3 · S7 · inline · in_progress · gate, commit, push y deploy.
T4 · S1-S7 · inline · pending · verificación pública y cierre del ODD.

## Log

L1: "si porfa ayudame a arreglar eso de el acceso ya que ahora mismo tiene disque codigo pero tambien lo de el nombre, no deja votar, mejor dicho hay mucho bug, quiero que se pueda cambiar el estado de las ideas solo arrastrando tipo canban y asi".

L2: Exploración: `actorProfile`/`voterProfile`/`authorProfile` viajan en el cuerpo y son usados por `route.ts`; `miRol` dice `client_viewer` pero `transition` devuelve 403 al mismo visitante; `page.tsx` mostraba `owner` por defecto; los eventos de transición no guardan `actor_id`. El tablero usa `ProjectMap` con columnas de `queues.ts`, sin librería de drag y con la tarjeta como `<a>` stretched-link.

L3: T1 implementado: se borró `roleForPerfilElegido` y el modo `abierto:true` para escrituras; `resolverRol`/`rolParaProyecto` usan solo cookie y `rr_hub_access`; voto/comentario por email de la cookie con `voterToken` anti-duplicado; eventos con `actor_id` y `actor_label`; `page.tsx` sin `?? 'owner'`; `workspace-client.ts` dejó de mandar perfiles. RED 10 falladas / 42 pasadas, GREEN 52/52; verify:all 74 archivos / 735 pruebas, 0 errores y 5 warnings preexistentes.

L4: T2 implementado: `destinoDelDrop` usa solo `allowedTransitions` + columnas de `queues.ts`; 0 o >1 candidatos bloquean el drop. `ProjectMap` recibe rol obligatorio por `project-dashboard` e `ideas-board`; agarre `⋮⋮ ARRASTRAR` dentro de la tarjeta, `onDragOver`/`onDrop` por columna, override optimista con rollback y `role="status"`, in-flight set, `router.refresh()`, y botones táctiles de los mismos destinos. Se autorizó ampliar superficies con `ideas-board.tsx`. RED 7 falladas / 9 pasadas, GREEN 16/16; verify:all 75 archivos / 751 pruebas, 0 errores y 5 warnings preexistentes.
