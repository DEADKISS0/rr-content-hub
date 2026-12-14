-- T6 (S6) — el rol de una persona en un proyecto, resuelto en la base.
--
-- MEDIDO (análisis de rendimiento de flujos, 2026-12-08). Para responder «¿qué
-- rol tiene esta persona en este cliente?», el servidor hacía dos consultas
-- planas en cada render: todas las filas de `rr_hub_access` de ese proyecto y
-- **todos** los correos de `rr_hub_profiles`, y cruzaba las dos en memoria. El
-- cruce en memoria es correcto —entre las dos tablas no hay FK, y PostgREST
-- responde `400 PGRST200` con `data: null` si se intenta un embed— pero el
-- precio era mandar la plantilla entera de correos del equipo al servidor para
-- contestar por una sola persona.
--
-- La misma consulta, dentro de Postgres, devuelve un texto: el rol, o NULL si
-- esa persona no tiene fila en ese proyecto. Los llamadores no cambian de
-- historia: `lower(email)` igual que el cruce en memoria (`ilike`/`toLowerCase`),
-- `limit 1` igual que el primer `find`, y `role_in_project` tal cual está.
--
-- Va por `p_project_id` (uuid) y NO por slug a propósito: los dos llamadores
-- (`rolEnProyecto` en project-guard.ts y `getProject` en data.ts) ya tienen el
-- proyecto resuelto y su `id` en la mano. Pedir el slug obligaría a una lectura
-- más solo para traducir, que es justo lo que este cambio viene a quitar.
create or replace function public.rr_hub_role_for(p_email text, p_project_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select a.role_in_project
    from public.rr_hub_access a
    join public.rr_hub_profiles pr on pr.id = a.user_id
   where lower(pr.email) = lower(p_email)
     and a.project_id = p_project_id
   limit 1;
$$;

comment on function public.rr_hub_role_for(text, uuid) is
  'El rol de ese correo en ese proyecto, o NULL si no tiene fila. Es el cruce que data.ts y project-guard.ts hacian en memoria, con la plantilla de correos entera.';

-- EXECUTE solo para service_role, como las demás funciones de este módulo
-- (ver 20261001_hub_rpc_lockdown.sql). Postgres da EXECUTE a PUBLIC por defecto,
-- y esta función acepta un correo cualquiera: con la llave anónima sería un
-- oráculo de «quién está en la lista de acceso de qué cliente». La app no la
-- llama desde el navegador: siempre por el cliente de servidor.
revoke all on function public.rr_hub_role_for(text, uuid) from public, anon, authenticated;
grant execute on function public.rr_hub_role_for(text, uuid) to service_role;
