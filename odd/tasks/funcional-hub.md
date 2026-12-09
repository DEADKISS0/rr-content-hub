# funcional-hub — Arreglos funcionales del hub (sin tocar auth)

El usuario aprobó auditar el hub y arrancar por lo funcional: "me preocuparía
primero por tema funcionalidades, mejoras de la interfaz, optimización de
flujos etc". La parte de autenticación/identidad (hallazgos 1–3 y 5 del
informe) queda SIN tocar por decisión del usuario, por ahora.

## Specs

S1. "Aterrizar script-versioning": la migración `20261124_script_versions_and_asset_types.sql`
    sin commitear viaja con el código que la consume (`workspace/[action]/route.ts:389`
    `rpc('rr_hub_save_script')`, `ideas/route.ts:230` `version_label:'v1'`).
    Debe quedar commiteada junta, con typecheck y suite en verde.
S2. "`data.ts` nunca mira `.error`": una lectura fallida se ve como tablero
    vacío. Cambio: las lecturas de datos detectan el error de PostgREST, lo
    loguean y fallan con señal (sin tragarse el error).
S3. Rate limit mal contado: la IP sale de la primera entrada de
    `x-forwarded-for` (controlable por el cliente) y se registran fallos en
    rutas que no fallan (`subir` antes de trabajar, `ideas` GET). Cambio: IP
    del hop confiable, fallo solo en ramas de fallo, éxito limpia contador.
S4. "`cambiar-cliente` silencioso": sin sesión devuelve `{success:true,
    rol:null}` y la UI cree que cambió. Cambio: avisar el fallo.
S5. Evento de transición tras voto sin chequear error
    (`workspace/[action]/route.ts:777-784`): la pieza se mueve y la auditoría
    pierde el porqué. Cambio: chequear el error como en `transition` (:369-377).
S6. Rendimiento de flujos: medir latencia de ficha, RPC de rol en vez de leer
    tablas completas por request, N+1.
S7. Mejoras de interfaz: a definir con el usuario sobre el resultado de 1–6.

Fuera de alcance (decisión del usuario): auth/identidad — `actorProfile`/`voterProfile`,
auth de `/api/subir`, `/audit/*` anónimo, expiración de sesión, grants anon,
`ACCESS.md`.

## Tasks

- T1 (S1, commit 611b582): commitear migración + código + test; suite 63/609 verde.
- T2 (S2, commit 9f76ca6): `fallarSiHubo()` en `src/lib/data.ts` + test RED→GREEN (`src/lib/data-lectura.test.ts`, 3 tests). ~30 lecturas cableadas; conPortadas conserva su degradación deliberada. Suite 612 verde, typecheck limpio. Risk: item 3 — código compartido que ahora lanza en lectura fallida: páginas que antes veían tablero vacío ahora muestran el boundary de error.
- T3 (S3): rate limit por hop confiable y conteo correcto + tests.
- T4 (S4): `cambiar-cliente` informa fallo + test.
- T5 (S5): chequear error del evento de transición tras voto + test.
- T6 (S6): medir y optimizar latencia de ficha/rol.
- T7 (S7): definición de mejoras de UI con el usuario.

## Log

- L4: T2 inline (el runtime rechazó la delegación por costo): RED primero
  (3 fallas), luego helper + ~30 sitios, GREEN 612/612, typecheck limpio,
  lint limpio. Commit 9f76ca6.

- L1: "Hola, dime como ves el content hub, su codigo, todo" → auditoría
  completa (solo lectura), informe con 16 hallazgos.
- L2: "si dale, igual lo de el tema de la autenticacion lo dejaria asi por el
  momento, me preocuparia primero por tema funcionalidaes mejoras de la
  interfas optimizacion de flujos etc" → orden 1→2→3 (funcionales,
  rendimiento, UI); auth queda como está.
- L3: T1 aterrizada: commit 611b582 en `tarea-b-rr-interno`, typecheck limpio,
  suite 63 archivos / 609 tests verde antes del commit.
- L5: Slice boundary: ~1377 líneas en 4 commits desde origin/main; la entrega
  se define al publicar (chained PRs si corresponde).
