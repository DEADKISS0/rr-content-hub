Objetivo: que un perfil válido pueda cambiar entre todos los clientes visibles del Hub sin mensaje de “sin acceso”, con un rol honesto según la base.
Rama: `mejora/cambio-cliente-perfiles`, creada desde `1447a08`. No mergear ni desplegar a `main` sin aprobación.
Runner: `npm run verify:all`, build y preview desde esta rama.

## Specs

S1. Pedido del humano, literal: "[Image #1] verifica que siempre puedda cambiar entre los clientes sin problema desde cualquier perfil".

S2. Reproducido: con perfil «ANDRÉS SANTIAGO ROSAS RIOS» y sesión firmada, `/api/cambiar-cliente` responde 403 “No tienes acceso a ese cliente” porque exige fila en `rr_hub_access` para el destino. Sin embargo `project-guard.ts` ya resuelve `owner` para super-admin y `client_viewer` para visitante, entonces la API y la pantalla se contradicen.

S3. Regla nueva: todo perfil activo `is_team_member` con sesión válida puede cambiar a cualquier cliente del catálogo. El rol se resuelve así: fila real en `rr_hub_access` → ese rol; super-admin → `owner`; sin fila y no super-admin → `client_viewer` (navegación sí, escritura no). Nunca inventar `owner` para cualquiera.

S4. No cambiar RLS, `flow.ts`, catálogo visible, votos, editores Craft ni la emisión de sesión por perfil. Mantener los atributos de cookie y el no-op de volver al mismo cliente.

S5. Verificación: pruebas RED→GREEN para super-admin sin fila, miembro sin fila y miembro con fila; `verify:all`, build, preview y comprobación de cambio entre clientes desde perfil real.

## Tasks

T1 · S3-S4 · gentle-ai-worker · done · resolvedor real, visibilidad por catálogo y refresh al elegir perfil; 73/73 pruebas enfocadas.
T2 · S5 · inline · done · commits `c34b349`/`dbf29ca`/`9f25911`; preview `rr-content-n9tv46gtj` READY; revisión nativa escalada y detenida.
T3 · S1-S5 · inline · blocked · espera revisión humana del preview; solo con OK merge a `main` y deploy.

## Log

L1: "[Image #1] verifica que siempre puedda cambiar entre los clientes sin problema desde cualquier perfil"

L2: Causa medida: `src/app/api/cambiar-cliente/route.ts:149` devuelve 403 si no hay fila de acceso al destino, mientras `src/lib/project-guard.ts` ya trata a `esSuperAdmin(email)` como `owner` y al resto sin fila como `client_viewer`.

L3: Fix en branches: `cambiar-cliente` resuelve fila real/super-admin/viewer; `getClientesDeLaPersona` abre todo el catálogo con rol honesto; `clienteEsVisible` volvió a filtrar por catálogo; `SelectorPerfil` espera la cookie y hace `router.refresh()`. Preview final `rr-content-n9tv46gtj`, con catálogo Preview alineado al de Producción. Verificado en navegador: Wundeer → C2LS → MÁS MARCAS sin cartel de sin acceso; verificación HTTP encadenada wundeer→c2ls→mas-marcas→pesquera todas 200 owner. Revisión nativa `review-43983d3931136f73` escalada por una objeción de active-team en `clienteEsVisible`; no se usó repair sin autorización. Verificador independiente PASS en 6 afirmaciones.
