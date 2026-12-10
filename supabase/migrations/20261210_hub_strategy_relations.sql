-- Fase a: modelo de estrategia por marca. Aditivo; no siembra ni migra datos reales.
-- Nunca expone tablas al navegador. Las rutas autenticadas llegan en fases b/c.
create table if not exists public.rr_hub_strategy_business (
  project_id uuid primary key references public.rr_hub_projects(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 160),
  business_type text not null default '',
  sales_channel text not null default 'ambos' check (sales_channel in ('detal','mayorista','ambos')),
  location text not null default '',
  value_proposition text not null default '',
  notes text not null default '',
  revision integer not null default 1 check (revision >= 1),
  updated_at timestamptz not null default now()
);

create table if not exists public.rr_hub_strategy_segments (
  project_id uuid not null references public.rr_hub_strategy_business(project_id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 160),
  channel text not null check (channel in ('detal','mayorista')),
  description text not null default '',
  age_range text not null default '',
  occupation text not null default '',
  location text not null default '',
  decision_power text not null default '',
  purchase_frequency text not null default '',
  approx_ticket text not null default '',
  content_channels text[] not null default '{}',
  revision integer not null default 1 check (revision >= 1),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  primary key (project_id, id)
);

create table if not exists public.rr_hub_strategy_pains (
  project_id uuid not null,
  id uuid not null default gen_random_uuid(),
  segment_id uuid not null,
  title text not null check (length(btrim(title)) between 1 and 160),
  description text not null default '',
  intensity text check (intensity in ('baja','media','alta')),
  frequency text not null default '',
  purchase_stage text check (purchase_stage in ('descubrimiento','consideracion','decision','recompra')),
  evidence text not null default '',
  revision integer not null default 1 check (revision >= 1),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  primary key (project_id, id),
  foreign key (project_id, segment_id) references public.rr_hub_strategy_segments(project_id, id)
);

create table if not exists public.rr_hub_strategy_ideas (
  project_id uuid not null,
  id uuid not null default gen_random_uuid(),
  pain_id uuid not null,
  title text not null check (length(btrim(title)) between 1 and 160),
  hook text not null default '',
  format text not null default '',
  channel text not null default '',
  cta text not null default '',
  state text not null default 'idea' check (state in
    ('idea','en_produccion','publicada','en_prueba','funciono','no_funciono','reintentar')),
  revision integer not null default 1 check (revision >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  primary key (project_id, id),
  foreign key (project_id, pain_id) references public.rr_hub_strategy_pains(project_id, id)
);

-- Las pruebas y cifras son internas de RR; no se incluyen en el contrato de cliente.
-- NULL = sin medir. Una métrica reportada como 0 se conserva como 0.
create table if not exists public.rr_hub_strategy_tests (
  project_id uuid not null,
  id uuid not null default gen_random_uuid(),
  idea_id uuid not null,
  hypothesis text not null default '',
  platform text not null default '',
  produced_on date,
  tested_on date,
  reach bigint check (reach >= 0),
  views bigint check (views >= 0),
  retention_pct numeric(5,2) check (retention_pct between 0 and 100),
  saves bigint check (saves >= 0),
  shares bigint check (shares >= 0),
  comments bigint check (comments >= 0),
  leads bigint check (leads >= 0),
  sales bigint check (sales >= 0),
  result text check (result in ('funciono','no_funciono','inconcluso')),
  learning text not null default '',
  next_action text not null default '',
  revision integer not null default 1 check (revision >= 1),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  primary key (project_id, id),
  foreign key (project_id, idea_id) references public.rr_hub_strategy_ideas(project_id, id),
  check (result is null or tested_on is not null)
);

-- Referencia al original del tablero, nunca un duplicado. La clave de proyecto
-- forma parte de ambos vínculos; una pieza ajena no puede entrar en el grafo.
create unique index if not exists rr_hub_ideas_project_id_id_strategy_idx on public.rr_hub_ideas(project_id, id);
create table if not exists public.rr_hub_strategy_piece_links (
  project_id uuid not null,
  strategy_idea_id uuid not null,
  piece_id uuid not null,
  primary key (project_id, strategy_idea_id),
  unique (project_id, piece_id),
  foreign key (project_id, strategy_idea_id) references public.rr_hub_strategy_ideas(project_id, id) on delete cascade,
  foreign key (project_id, piece_id) references public.rr_hub_ideas(project_id, id) on delete cascade
);

create index if not exists rr_strategy_pains_parent on public.rr_hub_strategy_pains(project_id, segment_id);
create index if not exists rr_strategy_ideas_parent on public.rr_hub_strategy_ideas(project_id, pain_id);
create index if not exists rr_strategy_tests_parent on public.rr_hub_strategy_tests(project_id, idea_id);

do $$
declare rel text;
begin
  foreach rel in array array['business','segments','pains','ideas','tests','piece_links'] loop
    execute format('alter table public.%I enable row level security', 'rr_hub_strategy_' || rel);
    execute format('revoke all on public.%I from public, anon, authenticated', 'rr_hub_strategy_' || rel);
    execute format('grant select, insert, update on public.%I to service_role', 'rr_hub_strategy_' || rel);
  end loop;
end;
$$;
