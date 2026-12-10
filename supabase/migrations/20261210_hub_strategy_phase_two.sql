-- Phase 2 is additive and keeps Phase 1 links compatible.
alter table public.rr_hub_strategy_ideas add column if not exists checklist jsonb;
alter table public.rr_hub_strategy_ideas add column if not exists retry_of uuid;
alter table public.rr_hub_strategy_tests add column if not exists target text not null default '';

create or replace function public.rr_hub_read_strategy_phase_two(p_project_id uuid,p_email text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare d jsonb; rows jsonb;
begin
  d:=public.rr_hub_read_strategy_canvas(p_project_id,p_email);
  if d is null then return null; end if;
  select coalesce(jsonb_agg(a.value||jsonb_strip_nulls(jsonb_build_object('checklist',case when i.state=case
    when i.checklist->>'outcome' in ('funciono','no_funciono') then i.checklist->>'outcome'
    when i.checklist->>'published'='true' then 'publicada'
    when i.checklist->>'produced'='true' then 'producida' else 'idea' end then i.checklist end,'retry_of',r.id)) order by a.ordinality),'[]'::jsonb)
  into rows from jsonb_array_elements(d->'ideas') with ordinality a(value,ordinality)
  join public.rr_hub_strategy_ideas i on i.project_id=p_project_id and i.id=(a.value->>'id')::uuid
  left join public.rr_hub_strategy_ideas r on r.project_id=i.project_id and r.id=i.retry_of and r.archived_at is null and r.pain_id=i.pain_id;
  d:=jsonb_set(d,'{ideas}',rows);
  if d?'tests' then
    select coalesce(jsonb_agg(a.value||jsonb_build_object('outcome',coalesce(t.result,''),'target',t.target,
      'metrics',jsonb_build_object('reach',t.reach,'views',t.views,'retention_pct',t.retention_pct,'saves',t.saves,
        'shares',t.shares,'comments',t.comments,'leads',t.leads,'sales',t.sales)) order by a.ordinality),'[]'::jsonb)
    into rows from jsonb_array_elements(d->'tests') with ordinality a(value,ordinality)
    join public.rr_hub_strategy_tests t on t.project_id=p_project_id and t.id=(a.value->>'id')::uuid;
    d:=jsonb_set(d,'{tests}',rows);
  end if;
  return d;
end;
$$;

create or replace function public.rr_hub_save_strategy_phase_two(p_project_id uuid,p_email text,p_expected integer,p_tree jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare saved jsonb; role_of_actor text;
begin
  role_of_actor:=public.rr_hub_strategy_role_for(p_email,p_project_id);
  if role_of_actor='client_approver' then
    -- The client can edit the tree, but not archive a branch that contains RR's live results.
    perform pg_advisory_xact_lock(hashtextextended(p_project_id::text,211210));
    if exists(select 1 from public.rr_hub_strategy_tests t
      join public.rr_hub_strategy_ideas i on (i.project_id,i.id)=(t.project_id,t.idea_id)
      where t.project_id=p_project_id and t.archived_at is null and i.archived_at is null
      and not exists(select 1 from jsonb_array_elements(p_tree->'ideas') a where a->>'id'=i.id::text))
    then return jsonb_build_object('status','protected'); end if;
  end if;
  saved:=public.rr_hub_save_strategy_canvas(p_project_id,p_email,p_expected,p_tree);
  if saved->>'status' is distinct from 'saved' then return saved; end if;
  update public.rr_hub_strategy_ideas i set checklist=x.checklist,retry_of=x.retry_of
    from jsonb_to_recordset(p_tree->'ideas') x(id uuid,checklist jsonb,retry_of uuid)
    where i.project_id=p_project_id and i.id=x.id;
  -- Only an RR role can submit tests (enforced by the canvas save RPC).
  if p_tree?'tests' then
    update public.rr_hub_strategy_tests t set
      target=coalesce(x.target,t.target),result=case when x.outcome is null then t.result else nullif(x.outcome,'') end,
      reach=case when x.metrics?'reach' then (x.metrics->>'reach')::bigint else t.reach end,
      views=case when x.metrics?'views' then (x.metrics->>'views')::bigint else t.views end,
      retention_pct=case when x.metrics?'retention_pct' then (x.metrics->>'retention_pct')::numeric else t.retention_pct end,
      saves=case when x.metrics?'saves' then (x.metrics->>'saves')::bigint else t.saves end,
      shares=case when x.metrics?'shares' then (x.metrics->>'shares')::bigint else t.shares end,
      comments=case when x.metrics?'comments' then (x.metrics->>'comments')::bigint else t.comments end,
      leads=case when x.metrics?'leads' then (x.metrics->>'leads')::bigint else t.leads end,
      sales=case when x.metrics?'sales' then (x.metrics->>'sales')::bigint else t.sales end,
      tested_on=case when x.tested_on is not null and x.outcome is not null then nullif(x.tested_on,'')::date else t.tested_on end
      from jsonb_to_recordset(p_tree->'tests') x(id uuid,outcome text,target text,metrics jsonb,tested_on text)
      where t.project_id=p_project_id and t.id=x.id;
  end if;
  return saved;
end;
$$;
revoke all on function public.rr_hub_read_strategy_phase_two(uuid,text), public.rr_hub_save_strategy_phase_two(uuid,text,integer,jsonb) from public, anon, authenticated;
grant execute on function public.rr_hub_read_strategy_phase_two(uuid,text), public.rr_hub_save_strategy_phase_two(uuid,text,integer,jsonb) to service_role;
