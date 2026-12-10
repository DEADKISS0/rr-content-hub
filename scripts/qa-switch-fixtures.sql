-- Seed for the isolated Five staging database only. Never run in production.
do $$
declare editor_id uuid; demo record; brand uuid; segment uuid; pain uuid;
begin
  select id into editor_id from public.rr_hub_profiles
      where email='qa-estrategia-rr@example.invalid' and is_active;
  if editor_id is null or not exists(select 1 from public.rr_hub_projects where slug='pesquera-estrategia-qa') then
    raise exception 'Missing Five staging fixture marker';
  end if;
  for demo in select * from (values
    ('c2ls-navegacion-qa','C2LS · Prueba de Five','Demo de presentación','Equipos de operaciones','Dificultad al coordinar turnos','Un antes y después de la coordinación'),
    ('mas-marcas-navegacion-qa','Más Marcas · Prueba de Five','Demo de portafolio','Personas que comparan productos','No saben cuál presentación elegir','Comparativo en tres preguntas'))
    v(slug,brand_name,piece_title,segment_name,pain_title,idea_title)
  loop
    insert into public.rr_hub_projects(slug,name,client_name,description)
       values(demo.slug,demo.brand_name,'Datos ficticios','Marca aislada de vista previa')
       on conflict(slug) do nothing;
    select id into brand from public.rr_hub_projects where slug=demo.slug and client_name='Datos ficticios';
    if brand is null then raise exception 'Unrecognized fixture'; end if;
    insert into public.rr_hub_access(user_id,project_id,role_in_project)
       values(editor_id,brand,'editor') on conflict(user_id,project_id) do nothing;
    if not exists(select 1 from public.rr_hub_ideas where project_id=brand and code='QA01') then
      insert into public.rr_hub_ideas(project_id,code,title,description,content_type,status,priority,created_by)
        values(brand,'QA01',demo.piece_title,'Pieza ficticia, solo para validar navegación.','organic','draft','normal',editor_id);
    end if;
    if not exists(select 1 from public.rr_hub_strategy_business where project_id=brand) then
      segment:=gen_random_uuid();
      pain:=gen_random_uuid();
      insert into public.rr_hub_strategy_business(project_id,name) values(brand,demo.brand_name);
      insert into public.rr_hub_strategy_segments(project_id,id,name,channel) values(brand,segment,demo.segment_name,'mayorista');
      insert into public.rr_hub_strategy_pains(project_id,id,segment_id,title) values(brand,pain,segment,demo.pain_title);
      insert into public.rr_hub_strategy_ideas(project_id,pain_id,title) values(brand,pain,demo.idea_title);
    end if;
  end loop;
end
$$;
