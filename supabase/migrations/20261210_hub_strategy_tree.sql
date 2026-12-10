-- Phase 1 tree RPC. Source of truth stays the relational strategy schema.
alter table public.rr_hub_strategy_ideas drop constraint if exists rr_hub_strategy_ideas_state_check;
alter table public.rr_hub_strategy_ideas add constraint rr_hub_strategy_ideas_state_check
  check (state in ('idea','en_produccion','producida','publicada','en_prueba','funciono','no_funciono','reintentar'));

create table if not exists public.rr_hub_strategy_tree_events (
  project_id uuid not null references public.rr_hub_strategy_business(project_id) on delete cascade,
  revision integer not null,
  actor_profile_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (project_id, revision)
);
alter table public.rr_hub_strategy_tree_events enable row level security;
revoke all on public.rr_hub_strategy_tree_events from public, anon, authenticated;

create or replace function public.rr_hub_read_strategy_tree(p_project_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'revision',coalesce((select revision from public.rr_hub_strategy_business where project_id=p_project_id),0),
    'segments',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'channel',channel) order by updated_at,id)
      from public.rr_hub_strategy_segments where project_id=p_project_id and archived_at is null),'[]'::jsonb),
    'pains',coalesce((select jsonb_agg(jsonb_build_object('id',id,'segment_id',segment_id,'title',title) order by updated_at,id)
      from public.rr_hub_strategy_pains where project_id=p_project_id and archived_at is null),'[]'::jsonb),
    'ideas',coalesce((select jsonb_agg(jsonb_build_object('id',id,'pain_id',pain_id,'title',title,'state',state) order by updated_at,id)
      from public.rr_hub_strategy_ideas where project_id=p_project_id and archived_at is null),'[]'::jsonb)
  );
$$;

create or replace function public.rr_hub_save_strategy_tree(p_project_id uuid,p_email text,p_expected integer,p_tree jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actual integer;
  v_actor uuid;
  v_role text;
  v_name text;
begin
  v_role:=public.rr_hub_role_for(p_email,p_project_id);
  select id into v_actor from public.rr_hub_profiles where lower(email)=lower(p_email) and is_active limit 1;
  if v_actor is null or v_role is null or v_role not in ('owner','creator','camera','model','editor','publisher','media_buyer','client_approver') then
    return jsonb_build_object('status','denied');
  end if;
  if p_expected is null or p_expected < 0
     or jsonb_typeof(p_tree->'segments') is distinct from 'array'
     or jsonb_typeof(p_tree->'pains') is distinct from 'array'
     or jsonb_typeof(p_tree->'ideas') is distinct from 'array' then
    return jsonb_build_object('status','invalid');
  end if;
  if jsonb_array_length(p_tree->'segments')>100 or jsonb_array_length(p_tree->'pains')>300 or jsonb_array_length(p_tree->'ideas')>500 then
    return jsonb_build_object('status','invalid');
  end if;
  -- A live child always has a live parent in the same submitted snapshot.
  if exists(select 1 from jsonb_array_elements(p_tree->'pains') p where not exists(
     select 1 from jsonb_array_elements(p_tree->'segments') s where s->>'id'=p->>'segment_id'))
     or exists(select 1 from jsonb_array_elements(p_tree->'ideas') i where not exists(
     select 1 from jsonb_array_elements(p_tree->'pains') p where p->>'id'=i->>'pain_id')) then
    return jsonb_build_object('status','invalid');
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_project_id::text,211210));
  select revision into v_actual from public.rr_hub_strategy_business where project_id=p_project_id for update;
  if coalesce(v_actual,0)<>p_expected then return jsonb_build_object('status','conflict'); end if;
  if v_actual is null then
    select name into v_name from public.rr_hub_projects where id=p_project_id;
    insert into public.rr_hub_strategy_business(project_id,name) values(p_project_id,v_name);
  else
    update public.rr_hub_strategy_business set revision=revision+1,updated_at=now() where project_id=p_project_id;
  end if;
  insert into public.rr_hub_strategy_segments as t (project_id,id,name,channel)
    select p_project_id,x.id,x.name,x.channel from jsonb_to_recordset(p_tree->'segments') x(id uuid,name text,channel text)
    on conflict(project_id,id) do update set name=excluded.name,channel=excluded.channel,archived_at=null
    where (t.name,t.channel,t.archived_at) is distinct from (excluded.name,excluded.channel,null::timestamptz);
  insert into public.rr_hub_strategy_pains as t (project_id,id,segment_id,title)
    select p_project_id,x.id,x.segment_id,x.title from jsonb_to_recordset(p_tree->'pains') x(id uuid,segment_id uuid,title text)
    on conflict(project_id,id) do update set segment_id=excluded.segment_id,title=excluded.title,archived_at=null
    where (t.segment_id,t.title,t.archived_at) is distinct from (excluded.segment_id,excluded.title,null::timestamptz);
  insert into public.rr_hub_strategy_ideas as t (project_id,id,pain_id,title,state)
    select p_project_id,x.id,x.pain_id,x.title,x.state from jsonb_to_recordset(p_tree->'ideas') x(id uuid,pain_id uuid,title text,state text)
    on conflict(project_id,id) do update set pain_id=excluded.pain_id,title=excluded.title,state=excluded.state,archived_at=null
    where (t.pain_id,t.title,t.state,t.archived_at) is distinct from (excluded.pain_id,excluded.title,excluded.state,null::timestamptz);
  update public.rr_hub_strategy_ideas t set archived_at=now() where project_id=p_project_id and archived_at is null
    and not exists(select 1 from jsonb_array_elements(p_tree->'ideas') x where x->>'id'=t.id::text);
  update public.rr_hub_strategy_pains t set archived_at=now() where project_id=p_project_id and archived_at is null
    and not exists(select 1 from jsonb_array_elements(p_tree->'pains') x where x->>'id'=t.id::text);
  update public.rr_hub_strategy_segments t set archived_at=now() where project_id=p_project_id and archived_at is null
    and not exists(select 1 from jsonb_array_elements(p_tree->'segments') x where x->>'id'=t.id::text);
  insert into public.rr_hub_strategy_tree_events(project_id,revision,actor_profile_id) values(p_project_id,p_expected+1,v_actor);
  return jsonb_build_object('status','saved','revision',p_expected+1);
end;
$$;
revoke all on function public.rr_hub_read_strategy_tree(uuid), public.rr_hub_save_strategy_tree(uuid,text,integer,jsonb) from public, anon, authenticated;
grant execute on function public.rr_hub_read_strategy_tree(uuid), public.rr_hub_save_strategy_tree(uuid,text,integer,jsonb) to service_role;
