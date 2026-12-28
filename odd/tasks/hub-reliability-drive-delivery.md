Feature: Hub reliability, active three-client catalog, and Drive delivery previews
Base: current repository branch `mejora/preview-integrada`; production alias remains `https://rr-content-hub-five.vercel.app`.
Delivery: separate reviewable slices and previews; no merge to `main` or Production without explicit human approval.

## Specs

S1. User request, verbatim: "el alias dejalo asi, osea por problemas con vercel tuve que borrar el anterior y solo dejar el .five, quiero que mejores todo esto, tambien añadiendo temas de que se pueda montar el link del drive de el contenido ya editado para que el cliente lo vea, y que se le cague en iframe, por otro lado , recordar que solo hay 3 clientes actuales"

S2. Confirmed active client decision: "C2LS, MÁS MARCAS y PESQUERA ORO DEL MAR". The catalog must not advertise or expose WUNDEER, CANDILEJAS or RR ALIADOS as current client choices. The `.five` alias must remain unchanged.

S3. Drive delivery requirement: the team must be able to attach a Google Drive link for already-edited content to a piece, and the client-facing read-only view must show that content in an iframe when the link is a supported Drive file; it must also provide an honest fallback link when Drive cannot embed or the file is not shared for viewing. Validate exact Drive hosts/paths, preserve idea ownership and role authorization, and never expose a Drive token.

S4. Reliability/security scope from the audit the user asked to improve: repair the dead material endpoints, align catalog guards across pages/APIs, align role labels and UI gates with `flow.ts`, preserve successful ficha data when one read fails, allow intentional clearing of editable text fields, and make archive/delete semantics match the UI and server. Keep writes server-authorized and preserve auditability.

S5. The current live behavior must remain read-only for anonymous visitors unless an existing supported session/role authorizes a write. No production data mutation is allowed during verification.

## Tasks

T1 · S2 · gentle-ai-worker · done · enforce the exact three-client catalog and direct-route/API guards; keep `.five` alias unchanged. Evidence: RED 14 failures, GREEN 14/14, `npm run verify:all` 814/814. Commit: `9ccaa0e`. Final regression-fix commit: `a3e2763` (catalog/homepage exposure).
T2 · S3 · gentle-ai-worker · done · add secure Drive link attachment and client-facing iframe/fallback preview using existing `rr_hub_assets.external_url` where possible. Evidence: RED missing module, GREEN 19/19, parent spot check passed, `git diff --check` passed. Commit: `060e395`.
T3 · S4 · gentle-ai-worker · done · restore material audit/delivery endpoints or remove dead calls in a coherent, tested slice. Evidence: focused 27/27, parent spot check passed, `git diff --check` passed, writer `verify:all` 860/860. Commit: `16ee68b`.
T4 · S4 · gentle-ai-worker · done · align role labels and client/editor/comment/script UI gates with canonical `flow.ts` permissions; include authorized audit-ficha resilience. Evidence: focused 48/48, parent spot check passed, `git diff --check` passed, writer `verify:all` 889/889. Commit: `f7b905e`. Final regression-fix commit: `a3e2763` (comment-role alignment).
T5 · S4 · gentle-ai-worker · done · make ficha reads resilient, fields clearable, and archive semantics consistent; covered by T4 implementation and tests. Commit: `f7b905e`.
T6 · S1-S5 · inline · done · run RED/GREEN checks, build, verify, previews, independent verification and report; only human approval permits merge/deploy. User explicitly authorized deployment to `.five`; branch `mejora/preview-integrada` was pushed at commit `c46e006`; Vercel deployed the verified commit, the production catalog override was corrected to the three active slugs, alias `rr-content-hub-five.vercel.app` was assigned, the home page was visually verified with exactly 3 clients, and direct `/wundeer` returned the project's 404 page. No Supabase/Drive data mutation occurred.

## Log

L1: "el alias dejalo asi, osea por problemas con vercel tuve que borrar el anterior y solo dejar el .five, quiero que mejores todo esto, tambien añadiendo temas de que se pueda montar el link del drive de el contenido ya editado para que el cliente lo vea, y que se le cague en iframe, por otro lado , recordar que solo hay 3 clientes actuales"

L2: Active clients confirmed through the decision UI: C2LS, MÁS MARCAS and PESQUERA ORO DEL MAR. Alias repair is explicitly out of scope.

L3: Read-only audit evidence: the `.five` deployment serves the main routes; the supplied `git-pingui-c...` preview currently returns `DEPLOYMENT_NOT_FOUND`; `/api/material/auditoria`, `/api/material/registrar` and `/api/material/entregar` return 404; metrics are process-only, C2LS has no roadmap loaded, and strategy is currently a non-persistent example map.

L4: Source evidence for Drive slice: `rr_hub_assets.external_url` already supports link-only asset rows; `getAssets` reads it; Drive CSP is already allowed; current Drive parser is too loose and `ReferenceEmbed` does not recognize Drive as a successful iframe source. The new slice must validate exact Drive URLs and preserve server-side authorization.

L5: T1 completed: default catalog is fail-closed to `c2ls`, `mas-marcas`, `pesquera-oro-del-mar`; explicit env override remains available for deployment configuration. Hidden project routes/APIs reject with existing contracts. The stale `HUB_CATALOGO_VISIBLE` Preview override still needs to be set or removed during preview setup.

L6: T2 completed: strict Drive/Docs/Sheets/Slides parser, `drive-link` write action gated by `PUEDE_EDITAR` and signed-session project ownership, `external_url` link-only rows, typed client helper, team form, and client/audit iframe with fallback. No Drive/Supabase mutation was run; pure route/parser tests cover the contract. `npm test -- src/lib/drive-enlace.test.ts` passed 19/19; `npm run verify:all` passed 833/833 according to the writer; parent spot check passed.

L7: T3 completed: dynamic material routes now authorize signed sessions and canonical editable roles, derive the active project from the session, validate bounded metadata/base64, use the existing private bucket and audit log, and avoid persisting tokens/raw bytes. Focused route tests passed 27/27; parent spot check and diff check passed; writer `verify:all` passed 860/860. No live Supabase/Drive mutation was run.

L8: Human authorized expanding T4 to `src/app/audit/[projectSlug]/ideas/[ideaId]/page.tsx` so its auxiliary reads could settle independently instead of rejecting the whole audit ficha.

L9: T4/T5 completed: canonical role labels/capabilities, material/script/file/Drive UI gates, main and audit ficha `Promise.allSettled` defaults, explicit empty-field clearing with title validation, and honest archive wording were implemented. Focused tests passed 48/48; parent spot check and diff check passed; writer `verify:all` passed 889/889. No live Supabase/Drive/production mutation was run.

L10: Commit boundaries recorded as evidence: T1 `9ccaa0e`, T2 `060e395`, T3 `16ee68b`, T4/T5 `f7b905e`. These four slices exceed the nominal ~400 authored-line budget because the authorized request spans catalog, Drive/material delivery, and role/ficha reliability; no requirement text changes.

L11: Independent verifier found prior S2/S4 blockers: visible hidden client names/routes and raw role keys on the homepage, comment authorization tied to team membership instead of canonical project roles, and the server `comment` branch rejecting non-team profiles unless `is_team_member`. Bounded fix removed hidden client exposure and used canonical role labels on the homepage, gated comment UI on the resolved canonical role/`PUEDE_COMENTAR`, and aligned the server `comment` action with active profiles plus allowed project roles while preserving signed-cookie identity and audit fields. Recheck passed regression 10/10 and route/security 12/12. Vercel preview remains blocked by `Not authorized`.

L12: After final regression-fix commit `a3e2763` and docs commit `ed1e55c`, `npm run verify:all` passed (83 files, 898 tests, typecheck, 0 lint errors with 5 pre-existing warnings) and `npm run build` passed; independent regression/route probes were 10/10 and 12/12.

L13: T6 completed: user explicitly authorized deployment to `.five`. Branch `mejora/preview-integrada` was pushed at commit `c46e006`; Vercel deployed the verified commit, the production catalog override was corrected to the three active slugs, alias `rr-content-hub-five.vercel.app` was assigned, the home page was visually verified with exactly 3 clients, and direct `/wundeer` returned the project's 404 page. No Supabase/Drive data mutation occurred.
