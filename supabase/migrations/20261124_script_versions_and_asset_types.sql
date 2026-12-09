-- Versionado consultable de guiones sin reemplazar el historial existente.
-- Se conserva script_content como compatibilidad con clientes actuales.

create table if not exists public.rr_hub_script_versions (
  id uuid primary key default gen_random_uuid(),
  idea_id uuid not null references public.rr_hub_ideas(id) on delete cascade,
  content text not null,
  version_label text not null,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  check (length(content) <= 60000)
);

create index if not exists rr_hub_script_versions_idea_created_idx
  on public.rr_hub_script_versions (idea_id, created_at desc);

create or replace function public.rr_hub_save_script(
  p_idea_id uuid,
  p_content text,
  p_created_by uuid default null
)
returns table (id uuid, version_label text, created_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next integer;
  v_id uuid;
  v_created_at timestamptz;
begin
  if p_content is null or length(btrim(p_content)) = 0 then
    raise exception 'script_content_empty';
  end if;
  if length(p_content) > 60000 then
    raise exception 'script_content_too_long';
  end if;

  perform id from public.rr_hub_ideas where rr_hub_ideas.id = p_idea_id for update;
  if not found then
    raise exception 'idea_not_found';
  end if;

  select coalesce(max(
    case
      when version_label ~ '^v[0-9]+$'
      then substring(version_label from 2)::integer
      else 0
    end
  ), 0) + 1
  into v_next
  from public.rr_hub_script_versions
  where idea_id = p_idea_id;

  insert into public.rr_hub_script_versions (idea_id, content, version_label, created_by)
  values (p_idea_id, p_content, 'v' || v_next, p_created_by)
  returning rr_hub_script_versions.id, rr_hub_script_versions.created_at
  into v_id, v_created_at;

  update public.rr_hub_ideas
  set script_content = p_content, updated_at = v_created_at
  where id = p_idea_id;

  return query select v_id, 'v' || v_next, v_created_at;
end;
$$;

revoke all on function public.rr_hub_save_script(uuid, text, uuid) from public;
grant execute on function public.rr_hub_save_script(uuid, text, uuid) to service_role;

-- One initial snapshot per idea makes the backfill safe to run more than once.
create unique index if not exists rr_hub_script_versions_idea_initial_idx
  on public.rr_hub_script_versions (idea_id, version_label)
  where version_label = 'v1';

insert into public.rr_hub_script_versions (idea_id, content, version_label, created_at)
select id, btrim(script_content), 'v1', updated_at
from public.rr_hub_ideas
where btrim(coalesce(script_content, '')) <> ''
on conflict (idea_id, version_label) where version_label = 'v1'
do nothing;

alter table public.rr_hub_script_versions enable row level security;

-- Solo el rol de servicio escribe y lee estas revisiones desde la API.
-- Si existen políticas públicas previas, no se amplía acceso desde esta migración.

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
