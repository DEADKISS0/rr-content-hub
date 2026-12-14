-- Namespace canvas-only state while keeping the same relational tree and revision.
alter table public.rr_hub_strategy_business add column if not exists canvas jsonb not null default '{}'::jsonb;
alter table public.rr_hub_strategy_segments add column if not exists volume text not null default '';
alter table public.rr_hub_strategy_segments add column if not exists priority boolean not null default false;

create or replace function public.rr_hub_read_strategy_canvas(p_project_id uuid,p_email text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_role text:=public.rr_hub_strategy_role_for(p_email,p_project_id); v_result jsonb;
begin
  if v_role is null or v_role='sin_rol' then return null; end if;
  v_result:=public.rr_hub_read_strategy_tree(p_project_id) || jsonb_build_object(
    'canvas',coalesce((select canvas from public.rr_hub_strategy_business where project_id=p_project_id),'{}'::jsonb),
    'segments',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'channel',channel,
      'approx_ticket',approx_ticket,'purchase_frequency',purchase_frequency,'volume',volume,'media',coalesce(array_to_string(content_channels,', '),''),'priority',priority) order by updated_at,id)
      from public.rr_hub_strategy_segments where project_id=p_project_id and archived_at is null),'[]'::jsonb),
    'pains',coalesce((select jsonb_agg(jsonb_build_object('id',id,'segment_id',segment_id,'title',title,
      'intensity',coalesce(intensity,''),'purchase_stage',coalesce(purchase_stage,''),'evidence',evidence) order by updated_at,id)
      from public.rr_hub_strategy_pains where project_id=p_project_id and archived_at is null),'[]'::jsonb),
    'ideas',coalesce((select jsonb_agg(jsonb_build_object('id',id,'pain_id',pain_id,'title',title,'state',state,
      'hook',hook,'format',format,'channel',channel) order by updated_at,id)
      from public.rr_hub_strategy_ideas where project_id=p_project_id and archived_at is null),'[]'::jsonb));
  if v_role in ('owner','creator','camera','model','editor','publisher','media_buyer') then
    v_result:=v_result||jsonb_build_object('tests',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'idea_id',t.idea_id,'platform',t.platform,
      'hypothesis',t.hypothesis,'tested_on',coalesce(t.tested_on::text,''),'learning',t.learning,'next_action',t.next_action) order by t.updated_at,t.id)
      from public.rr_hub_strategy_tests t join public.rr_hub_strategy_ideas i on (i.project_id,i.id)=(t.project_id,t.idea_id)
      where t.project_id=p_project_id and t.archived_at is null and i.archived_at is null),'[]'::jsonb));
  else
    v_result:=jsonb_set(v_result,'{canvas,layout}',coalesce((select jsonb_object_agg(l.key,l.value)
      from jsonb_each(v_result#>'{canvas,layout}') l where not exists(select 1 from public.rr_hub_strategy_tests t
      where t.project_id=p_project_id and t.id::text=l.key)),'{}'::jsonb),true);
  end if;
  -- Some nodes may have been archived on a compatible older preview.
  if v_result#>'{canvas,layout}' is not null then
    v_result:=jsonb_set(v_result,'{canvas,layout}',coalesce((select jsonb_object_agg(l.key,l.value)
      from jsonb_each(v_result#>'{canvas,layout}') l where l.key in ('brand','detal','mayorista')
      or exists(select 1 from jsonb_array_elements((v_result->'segments')||(v_result->'pains')||(v_result->'ideas')||coalesce(v_result->'tests','[]'::jsonb)) r
      where r->>'id'=l.key)),'{}'::jsonb),true);
  end if;
  return v_result;
end;
$$;

create or replace function public.rr_hub_save_strategy_canvas(p_project_id uuid,p_email text,p_expected integer,p_tree jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_role text:=public.rr_hub_strategy_role_for(p_email,p_project_id); v_saved jsonb; v_canvas jsonb; v_internal jsonb;
begin
  if p_tree?'tests' and (v_role is null or v_role not in ('owner','creator','camera','model','editor','publisher','media_buyer')) then
    return jsonb_build_object('status','denied');
  end if;
  v_saved:=public.rr_hub_save_strategy_tree(p_project_id,p_email,p_expected,p_tree);
  if v_saved->>'status' is distinct from 'saved' then return v_saved; end if;
  v_canvas:=coalesce(p_tree->'canvas','{}'::jsonb);
  if v_role='client_approver' then
    select jsonb_object_agg(l.key,l.value) into v_internal
      from public.rr_hub_strategy_business b, lateral jsonb_each(b.canvas->'layout') l
      join public.rr_hub_strategy_tests t on t.project_id=p_project_id and t.id::text=l.key
      where b.project_id=p_project_id;
    v_canvas:=jsonb_set(v_canvas,'{layout}',coalesce(v_canvas->'layout','{}'::jsonb)||coalesce(v_internal,'{}'::jsonb),true);
  end if;
  update public.rr_hub_strategy_business set canvas=v_canvas,
    name=coalesce(v_canvas#>>'{brand,name}',name),location=coalesce(v_canvas#>>'{brand,location}',location),
    value_proposition=coalesce(v_canvas#>>'{brand,value_proposition}',value_proposition)
    where project_id=p_project_id;
  update public.rr_hub_strategy_segments s set approx_ticket=coalesce(x.approx_ticket,s.approx_ticket),
    purchase_frequency=coalesce(x.purchase_frequency,s.purchase_frequency),volume=coalesce(x.volume,s.volume),
    content_channels=case when x.media is null then s.content_channels else coalesce(string_to_array(x.media,', '),'{}'::text[]) end,priority=coalesce(x.priority,s.priority)
    from jsonb_to_recordset(p_tree->'segments') x(id uuid,approx_ticket text,purchase_frequency text,volume text,media text,priority boolean)
    where s.project_id=p_project_id and s.id=x.id;
  update public.rr_hub_strategy_pains p set intensity=case when x.intensity is null then p.intensity else nullif(x.intensity,'') end,
    purchase_stage=case when x.purchase_stage is null then p.purchase_stage else nullif(x.purchase_stage,'') end,evidence=coalesce(x.evidence,p.evidence)
    from jsonb_to_recordset(p_tree->'pains') x(id uuid,intensity text,purchase_stage text,evidence text)
    where p.project_id=p_project_id and p.id=x.id;
  update public.rr_hub_strategy_ideas i set hook=coalesce(x.hook,i.hook),format=coalesce(x.format,i.format),channel=coalesce(x.channel,i.channel)
    from jsonb_to_recordset(p_tree->'ideas') x(id uuid,hook text,format text,channel text)
    where i.project_id=p_project_id and i.id=x.id;
  if p_tree?'tests' then
    insert into public.rr_hub_strategy_tests as t(project_id,id,idea_id,platform,hypothesis,tested_on,learning,next_action)
      select p_project_id,x.id,x.idea_id,x.platform,x.hypothesis,nullif(x.tested_on,'')::date,x.learning,x.next_action
      from jsonb_to_recordset(p_tree->'tests') x(id uuid,idea_id uuid,platform text,hypothesis text,tested_on text,learning text,next_action text)
      on conflict(project_id,id) do update set idea_id=excluded.idea_id,platform=excluded.platform,hypothesis=excluded.hypothesis,
      tested_on=coalesce(excluded.tested_on,case when t.result is not null then t.tested_on end),learning=excluded.learning,next_action=excluded.next_action,archived_at=null;
    update public.rr_hub_strategy_tests t set archived_at=now() where t.project_id=p_project_id and t.archived_at is null
      and not exists(select 1 from jsonb_array_elements(p_tree->'tests') x where x->>'id'=t.id::text);
  end if;
  return v_saved;
end;
$$;
revoke all on function public.rr_hub_read_strategy_canvas(uuid,text), public.rr_hub_save_strategy_canvas(uuid,text,integer,jsonb) from public, anon, authenticated;
grant execute on function public.rr_hub_read_strategy_canvas(uuid,text), public.rr_hub_save_strategy_canvas(uuid,text,integer,jsonb) to service_role;
