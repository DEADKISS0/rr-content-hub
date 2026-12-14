-- Fase 2 (S8) — los pilares de estrategia de un cliente, guardados donde se leen.
--
-- QUÉ PASA HOY (MEDIDO 2026-12-09): la pantalla `/<slug>/estrategia` mide el
-- PROCESO —fases, aristas, tipo, origen, votos, fechas— con los datos reales del
-- banco, y no dice nada de estrategia porque no hay dónde escribirla. El plan
-- estratégico de cada cliente vive en la cabeza de quien lo pensó y en el Drive,
-- así que la pantalla no puede enseñarlo sin inventarlo, y el hub ya decidió que
-- no inventa estrategia.
--
-- QUÉ AGREGA: una tabla, por proyecto, con lo que una persona escribe a mano.
--
--   pilar         el eje de contenido ("Confianza", "FIT", "Estilo de vida").
--   audiencia     a quién le habla ese eje.
--   funnel_stage  en qué tramo del embudo entra (arriba, medio, fondo…).
--   cadence       cada cuánto se publica de ese eje.
--   target_count  cuántas piezas por ciclo. Cero es un valor válido: dice
--                 "ninguna", que es distinto de "no se definió" (null).
--   notas         el contexto que no cabe en una palabra.
--
-- LOS CAMPOS SON TEXTO LIBRE, y es deliberado. Un `check` con una lista cerrada
-- de etapas de embudo o de cadencias obligaría a que cada cliente use el
-- vocabulario de quien escribió la migración; la estrategia de un cliente no es
-- un catálogo del hub. Lo único acotado es el nombre del pilar, que no se repite
-- dentro del mismo cliente: el índice único de abajo.
--
-- LO QUE NO HACE, Y ES DELIBERADO:
--
--   * No inserta nada. Cargar pilares sería inventar la estrategia de los cuatro
--     clientes: no hay de dónde sacarlos sin que Dirección los escriba.
--   * No hay backfill, ni `update`, ni `delete`. Esta migración no toca una sola
--     fila existente.
--   * No crea políticas. La tabla queda con RLS activo y sin ninguna política,
--     así que `anon` y `authenticated` no leen ni escriben: la única puerta es
--     `service_role`, como el resto del namespace `rr_hub_*`, y el único camino
--     de escritura es `POST /api/admin/estrategia`, que exige admin.
--   * No hay trigger de `updated_at`. Hoy solo se inserta (no hay endpoint de
--     edición ni de borrado); cuando exista, le toca el mismo
--     `public.rr_hub_touch_updated_at()` que usa `rr_hub_ideas`, no una copia.
--
-- `if not exists` en todo: aplicarla dos veces no rompe nada y no cambia filas.
create table if not exists public.rr_hub_strategy_pillars (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.rr_hub_projects(id) on delete cascade,
  pilar text not null,
  audiencia text,
  funnel_stage text,
  cadence text,
  target_count integer,
  notas text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Un pilar no se repite dentro de un cliente. Sin esto, dos altas simultáneas
-- del mismo nombre dejan dos filas idénticas y el mapa las pinta dos veces.
create unique index if not exists rr_hub_strategy_pillars_project_pilar_idx
  on public.rr_hub_strategy_pillars (project_id, pilar);

alter table public.rr_hub_strategy_pillars enable row level security;

comment on table public.rr_hub_strategy_pillars is
  'Pilares de estrategia por cliente, escritos por una persona desde /audit/admin/estrategia. Sin datos iniciales ni valores derivados: vacio significa que nadie los escribio todavia.';

comment on column public.rr_hub_strategy_pillars.target_count is
  'Meta de piezas por ciclo. NULL = no definida, 0 = ninguna. Nunca se rellena sola.';
