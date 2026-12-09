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
S7. Mejoras de interfaz: tablero/dashboard, ficha de idea, aprobaciones del cliente y móvil.
S8. "Conservar producción (recomendado)": el versionado de guion usa el contrato
    canónico que ya comparten `origin/main` y producción (`version_number`,
    `script_content`, RPC con `p_script_content`); la API lo adapta a la forma
    que consume la interfaz sin reemplazar ni destruir el esquema vigente y sin
    migrar los datos existentes: no se hace backfill de las 116 ideas con guion.

Fuera de alcance (decisión del usuario): auth/identidad — `actorProfile`/`voterProfile`,
auth de `/api/subir`, `/audit/*` anónimo, expiración de sesión, grants anon,
`ACCESS.md`.

## Tasks

- T1 (S1, commit 611b582): commitear migración + código + test; suite 63/609 verde.
- T2 (S2, commit 9f76ca6): `fallarSiHubo()` en `src/lib/data.ts` + test RED→GREEN (`src/lib/data-lectura.test.ts`, 3 tests). ~30 lecturas cableadas; conPortadas conserva su degradación deliberada. Suite 612 verde, typecheck limpio. Risk: item 3 — código compartido que ahora lanza en lectura fallida: páginas que antes veían tablero vacío ahora muestran el boundary de error.
- T3 (S3, commit d94b64d): `ipDePeticion()` (último hop de XFF, RED→GREEN 6 casos) + fallo solo en ramas de error y éxito limpia en `entrar`/`subir`/`ideas`.
- T4 (S4): DESCARTADA (L6): el hallazgo no se sostiene en el código real.
- T5 (S5, commit b8fa2e1): `eventoGanadoError`/`eventoPerdidoError` mirados, test RED→GREEN (`voto-traza.test.ts`). Suite 66/620 verde.
- T6 (S6, commits 02b6e10 + RPC): (a) getProject sin la consulta duplicada; (b) layout/en-votacion/dashboard en Promise.all (commit 02b6e10); (c) RPC `rr_hub_role_for(text, uuid)` reemplaza el cruce en memoria en `rolEnProyecto` y `getProject`, migración 20261208_hub_role_for_rpc.sql sin aplicar todavía — aplicar el SQL ANTES de desplegar el código. Delegada a worker con backstop de contexto; suite 67/629 verde.
- T7 (S7): mejorar tablero/dashboard, ficha de idea, aprobaciones y móvil.
- T8 (S8, commit 5ec5e8d): compatibilizar la rama con el versionado canónico
  de producción; test RED→GREEN, sin migración destructiva. Verificador
  independiente: PASS. Sin backfill de datos (L11).

## Log

- L11: precisión sobre L9: "Adapto la rama al RPC y columnas vigentes
  (`version_number`, `script_content`), mantengo el historial visible con un
  mapeo de salida y no destruyo ni migro datos." Producción tiene 116 ideas
  con guion, así que se retira el backfill de v1 de la migración; las ideas
  nuevas sí registran v1 desde `/api/ideas`.
- L10: T8 verificada: RED 3 fallos sobre `c91cc01`; GREEN focal 9/9,
  suite 68/631, typecheck y `npm run verify` limpios. La migración y el RPC
  ejecutaron contra el esquema real dentro de una transacción con ROLLBACK.
  Verificador independiente: PASS; riesgo conocido no bloqueante: la migración
  conserva el mismo nombre/versionado de una rama aún no publicada.
- L9: "Conservar producción (recomendado)" → mantener el contrato de
  `origin/main:e2e/schema/prod-local.sql`, que coincide exactamente con
  producción; adaptar la rama, no reemplazar el esquema.
- L8: durante la validación nativa desapareció el árbol de trabajo completo.
  Se recuperó desde `origin/tarea-b-rr-interno` (hasta `ad4e27c`), se recreó
  el correctivo como `c91cc01`, se restauraron los archivos sueltos y la
  suite quedó nuevamente verde (68 archivos / 631 tests, typecheck limpio).
- L6: T4 descartada con evidencia: el selector (`selector-cliente.tsx:105-127`) ignora `proyecto`/`rol` y navega por URL, que funciona sin cookie con lecturas abiertas; el test y el comentario fijan la decisión de Santiago 2026-10-04. Cambiarlo sería una regresión.
- L7: T5 inline (2 edits): RED 2/2 fallas → GREEN, suite 620, tsc y lint limpios. Commit b8fa2e1.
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
