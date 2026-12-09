-- Attributed board moves and their timeline entries commit or roll back together.
alter table public.rr_hub_events
  add column if not exists actor_profile_id uuid references public.rr_hub_profiles(id) on delete set null,
  add column if not exists vote_skipped boolean not null default false,
  add column if not exists votes_in_favor integer;

create or replace function public.rr_hub_move_board_piece(
  p_project_id uuid, p_idea_id uuid, p_expected text, p_target text,
  p_actor_profile_id uuid, p_minimum_yes integer, p_confirm_skip boolean
) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_status text;
  v_actor text;
  v_yes integer;
  v_skipped boolean := false;
begin
  select nullif(btrim(full_name), '') into v_actor from public.rr_hub_profiles
    where id = p_actor_profile_id and is_active;
  if not found then return jsonb_build_object('result', 'unauthorized'); end if;

  select status into v_status from public.rr_hub_ideas
    where id = p_idea_id and project_id = p_project_id and archived_at is null for update;
  if not found then return jsonb_build_object('result', 'not_found'); end if;
  if v_status is distinct from p_expected then return jsonb_build_object('result', 'conflict'); end if;

  if p_minimum_yes > 0 then
    select count(distinct lower(btrim(voter_email))) into v_yes from public.rr_hub_votes
      where idea_id = p_idea_id and decision = 'yes' and nullif(btrim(voter_email), '') is not null;
    v_skipped := v_yes < p_minimum_yes;
    if v_skipped and p_confirm_skip is not true then
      return jsonb_build_object('result', 'confirmation_required', 'votes', v_yes);
    end if;
  end if;

  update public.rr_hub_ideas set status = p_target, updated_at = now() where id = p_idea_id;
  insert into public.rr_hub_events
    (idea_id, from_status, to_status, actor_label, actor_profile_id, vote_skipped, votes_in_favor, comment)
  values (p_idea_id, v_status, p_target, coalesce(v_actor, 'Perfil del equipo'), p_actor_profile_id, v_skipped, v_yes,
    case when v_skipped then format('Movimiento desde Piezas. Saltó la votación: %s de %s votos a favor.', v_yes, p_minimum_yes)
         when v_yes is not null then format('Movimiento desde Piezas: %s votos a favor.', v_yes)
         else 'Movimiento desde Piezas.' end);
  return jsonb_build_object('result', 'moved');
end;
$$;

revoke all on function public.rr_hub_move_board_piece(uuid, uuid, text, text, uuid, integer, boolean)
  from public, anon, authenticated;
grant execute on function public.rr_hub_move_board_piece(uuid, uuid, text, text, uuid, integer, boolean)
  to service_role;
