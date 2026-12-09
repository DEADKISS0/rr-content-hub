Objetivo: restaurar los accesos a RR Imagen y RR Motion dentro de la ficha de cada idea, desde la rama `cursor/editores-embebidos-3b99`, y entregar un listado honesto de lo que cambió.
Rama: `tarea-b-rr-interno` · entrega: work unit con commit local, push y deploy a Producción tras gate.
Runner: `npm test`, `npm run verify:all`, `npm run build` y sondas HTTP en `https://rr-content-hub-five.vercel.app`.

## Specs

S1. Pedido del humano, literal: "no se por que le quitaste lo de editor de fotos y editor de videos? reguresa eso, y vas a hacer un listado de lo que supuestamente arreglaste por que veo todo muy igual".

S2. Fuente canónica del feature: commit `8d99324` en `origin/cursor/editores-embebidos-3b99` (`feat: editar foto y video dentro de la ficha`, 2026-11-20). Nunca entró a `main` ni a `tarea-b-rr-interno`; no fue borrado por este trabajo. Restaurar la experiencia exacta de esa rama: botón `+ EDITAR ${stageLabel(stage)} AQUÍ`, subtitle `FOTO O VIDEO · SE EDITA EN ESTA FICHA`, vista `Editor de foto` / `Editor de video`, y carga de bytes de imagen desde `/api/archivo`.

S3. Superficies permitidas: `src/components/collaboration-enhanced.tsx`, nuevos `src/components/editor-embebido.tsx`, `src/lib/editor-embebido.ts`, `src/lib/editor-embebido.test.ts`, `src/app/api/archivo/route.ts`, y los tests que lean esas fuentes. No tocar datos, RLS, catálogo, ni el comportamiento de roles. Mantener los subapps Craft exactos y su CSP.

S4. Verificación: prueba enfocada RED antes del puerto, GREEN después; `npm run verify:all`; build; deploy con el método documentado; comprobar en Producción que una ficha con assets muestra `EDITAR AQUÍ` y `FOTO O VIDEO · SE EDITA EN ESTA FICHA`, que `/api/archivo?bytes=1` sirve la imagen correcta y rechaza otra carpeta, y que la CSP permite `blob:`. No existen rutas `/editar/foto` ni `/editar/video`: el editor es un modal dentro de la ficha.

S5. Entregar al final un listado de cambios observable por el usuario, separando datos, configuración, código y documentación, con lo que NO cambió.

## Tasks

T1 · S2-S4 · gentle-ai-worker · done · port desde `8d99324`; RED por módulo ausente y luego 3 fallos, GREEN 9/9; verify:all 641/641; CSP intacta.
T2 · S4 · inline · done · commit `97761b6` pusheado; deploy `rr-content-b99mez56g` READY en el alias público.
T3 · S1-S5 · inline · done · deploy corregido verificado y listado final entregado.

## Log

L1: "no se por que le quitaste lo de editor de fotos y editor de videos? reguresa eso, y vas a hacer un listado de lo que supuestamente arreglaste por que veo todo muy igual".

L2: Exploración: no existen `EDITAR FOTO/VIDEO` en el árbol actual ni en `main`; `git log -S` no encontró borrado. El feature vive solo en `origin/cursor/editores-embebidos-3b99@8d99324`, 1 commit adelante y 2 atrás de `main`. En producción actual solo aparece `+ CARGAR …` y `window.open` del asset.

L3: Writer observó RED (módulo `editor-embebido` ausente; después 3 pruebas fallidas por falta de entrada y de rama `bytes`) y GREEN 9/9. Spot check del parent: `npx vitest run src/lib/editor-embebido.test.ts` → 9/9. `npm run verify:all` → 69 archivos / 641 pruebas, 0 errores y 5 warnings preexistentes, 27,01 s; `npm run build` exit 0. `/api/archivo?bytes=1` conserva puerta por catálogo, prohibición de `..`, firma de imagen, tope de 25 MB y `no-store`/`nosniff`; `next.config.ts` ya permite `blob:` en `img-src`/`media-src`.

L4: Deploy `rr-content-b99mez56g-rraliadosteam-2924s-projects.vercel.app` READY y sirviendo `https://rr-content-hub-five.vercel.app`. Corrección de S4: no hay rutas `/editar/foto` ni `/editar/video` (404 confirmados); el editor vive dentro de la ficha. En la ficha pública de Wundeer O5 (`dc8895ef…`) aparecen 4 `EDITAR AQUÍ` y `FOTO O VIDEO · SE EDITA EN ESTA FICHA`, tanto en el deploy como en el alias. `/api/archivo?bytes=1` con un JPEG real devolvió 200 `image/jpeg` (48 838 B); con `path=mas-marcas/x/y.jpg` devolvió el error de archivo inexistente. CSP servida con `img-src … blob:` y `media-src … blob:`. Work unit de 818 líneas autoradas: queda registrado como slice único; la entrega posterior se decide cuando el humano pida publicar.

L5: Revisión nativa RDD `review-e9365b2e1b453c69` encontró 4 findings CRITICAL introducidos: R1 bytes por service-role sin identidad; R2/R3/R4 regresión al abrir historial (PDF/texto/enlaces/videos). Corrección acotada a 76 líneas en `ca1dbc9`, validada por el revisor y aprobada con receipt `gentle-ai.review-acknowledged/v1` (`6967beee…`). Advisories no bloqueantes quedaron como trabajo futuro: descarga completa antes del tope de 25 MB, acept del picker sin `video/*`, pruebas estructurales del endpoint y clamp de `rangoTrim`.

L6: Deploy final `rr-content-exrz5vxup-rraliadosteam-2924s-projects.vercel.app` READY en el alias. Verificación: ficha pública con 4 `EDITAR AQUÍ` y el subtitle; `/api/archivo?bytes=1` sin sesión responde 401 con `Entra con el código de tu cliente para editar aquí.`; portada mantiene Pesquera, MÁS MARCAS y RR ALIADOS; `.next` build y 11/11 pruebas enfocadas.

L7: Verificador independiente PASS en 5 de 6 puntos y PASS con dos advisories en el punto 3. Advisory A2, change-caused: una sesión válida de cualquier cliente podía pedir bytes de otra carpeta. Corrección en 21 líneas: después de `quienEs()`, comparar `sesion.proyecto` con `clienteDeLaRuta`; si difiere, 403 `Ese archivo es de otro cliente. Entra con su código.` RED 1 fallida / GREEN 12/12; `verify:all` y build OK. Advisory A1 (catálogo fail-open cuando la variable está vacía) no es observable en Producción y queda como trabajo separado.
