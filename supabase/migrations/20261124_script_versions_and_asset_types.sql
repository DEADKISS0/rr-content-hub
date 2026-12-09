-- Versionado consultable de guiones usando el contrato que ya comparten
-- origin/main y producción. Se conserva script_content en rr_hub_ideas para
-- los clientes que leen la revisión actual desde la idea.

create table if not exists public.rr_hub_script_versions (
  id uuid primary key default gen_random_uuid(),
  idea_id uuid not null references public.rr_hub_ideas(id) on delete cascade,
  version_number integer not null,
  script_content text not null,
  saved_by uuid references auth.users(id),
  actor_label text not null default 'RR ALIADOS',
  created_at timestamptz not null default now(),
  constraint rr_hub_script_versions_script_content_check
    check (length(btrim(script_content)) >= 1 and length(btrim(script_content)) <= 60000),
  constraint rr_hub_script_versions_version_number_check check (version_number > 0),
  constraint rr_hub_script_versions_idea_id_version_number_key unique (idea_id, version_number)
);

create index if not exists rr_hub_script_versions_idea_created_idx
  on public.rr_hub_script_versions (idea_id, created_at desc);

create or replace function public.rr_hub_save_script(
  p_idea_id uuid,
  p_script_content text,
  p_saved_by uuid default null,
  p_actor_label text default 'RR ALIADOS'
)
returns table (
  version_id uuid,
  version_number integer,
  saved_at timestamptz,
  actor_label text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_idea_id uuid;
  v_next integer;
  v_id uuid;
  v_saved_at timestamptz;
  v_actor text;
begin
  if p_script_content is null or length(btrim(p_script_content)) = 0 then
    raise exception 'script_content_empty' using errcode = '22023';
  end if;
  if length(p_script_content) > 60000 then
    raise exception 'script_content_too_long' using errcode = '22001';
  end if;

  -- El lock de la idea serializa max()+1 para dos guardados concurrentes.
  select ideas.id into v_idea_id
  from public.rr_hub_ideas as ideas
  where ideas.id = p_idea_id
  for update;
  if v_idea_id is null then
    raise exception 'idea_not_found' using errcode = 'P0002';
  end if;

  select coalesce(max(versions.version_number), 0) + 1
  into v_next
  from public.rr_hub_script_versions as versions
  where versions.idea_id = p_idea_id;

  v_actor := coalesce(nullif(btrim(p_actor_label), ''), 'RR ALIADOS');
  insert into public.rr_hub_script_versions as versions
    (idea_id, version_number, script_content, saved_by, actor_label)
  values (p_idea_id, v_next, p_script_content, p_saved_by, v_actor)
  returning versions.id, versions.created_at into v_id, v_saved_at;

  update public.rr_hub_ideas as ideas
  set script_content = p_script_content, updated_at = v_saved_at
  where ideas.id = p_idea_id;

  return query select v_id, v_next, v_saved_at, v_actor;
end;
$$;

revoke all on function public.rr_hub_save_script(uuid, text, uuid, text) from public;
grant execute on function public.rr_hub_save_script(uuid, text, uuid, text) to service_role;

-- Sin backfill: la decisión del usuario fue conservar los datos existentes
-- sin migrarlos. Las ideas nuevas registran su v1 desde /api/ideas y el
-- historial de las antiguas se crea con el primer guardado desde la ficha.
alter table public.rr_hub_script_versions enable row level security;

-- Solo service_role escribe y lee estas revisiones desde la API.

update storage.buckets
  set allowed_mime_types = array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/avif',
    'image/heic',
    'image/heif',
    'application/pdf',
    'text/plain',
    'text/markdown'
  ],
  updated_at = now()
where id = 'rr-content-assets';
