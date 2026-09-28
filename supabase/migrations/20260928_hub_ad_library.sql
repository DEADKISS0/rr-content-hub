-- La biblioteca de anuncios: catálogo de piezas de pauta ya producidas.
-- 2026-09-28 · proyecto Wundeer
--
-- Por qué esto existe. Al crear una pieza de PAUTA el formulario pedía la
-- referencia como un link pegado a mano, igual que para el orgánico. Pero una
-- pauta no nace de una foto: es una pieza aprobada, filmada, montada y probada
-- contra un público. La biblioteca es el archivo de esas piezas, y elegir de
-- ahí es elegir trabajo que ya funcionó, no adivinar un link.
--
-- La pieza nueva guarda el puntero al anuncio (como guarda el de la portada con
-- `cover_asset_id`), no una copia de sus datos. Motivo: la biblioteca se
-- corrige cuando el anuncio se corrige, y 13 piezas de pauta que copien hoy el
-- copy de un anuncio quedan desincronizadas la semana que viene. La ficha se
-- LEE por relación; la verdad tiene una sola casa.
--
-- `on delete set null` por la misma razón que en la portada: borrar un anuncio
-- no puede borrar una pieza que ya se publicó.

-- ---------------------------------------------------------------------------
-- 1. La tabla
-- ---------------------------------------------------------------------------
-- `project_id` porque la biblioteca es por proyecto: Wundeer, Satiro y Boga
-- tienen clientes y piezas distintas, y un anuncio de una marca no debe
-- aparecer al crear una pieza de otra.

create table if not exists public.rr_hub_ad_library (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references public.rr_hub_projects(id) on delete cascade,
  -- El rótulo humano: "Navidad 2026 · Balota". Es lo que se lee al elegir.
  name          text not null,
  -- Qué plataforma y en qué formato. Sin CHECK: las plataformas cambian más
  -- rápido que las migraciones, y un enum ataría la tabla a la lista de hoy.
  platform      text not null,
  format        text not null,
  -- El link del anuncio, como lo consumiría el público. Es la referencia que
  -- se lleva la pieza nueva.
  external_url  text not null,
  -- Miniatura para elegir con la vista, no leyendo. Opcional: un anuncio puede
  -- no tener imagen pública disponible (y la regla del repo ya dice que en ese
  -- caso se usa el arte de marca, no un hueco).
  cover_url     text,
  -- La ficha. Campos sueltos, no un jsonb: son los que se leen, se filtran y
  -- se corrigen, y un jsonb los esconde de todo filtro y de todo CHECK.
  objective     text not null,
  copy_text     text,
  brand         text,
  audience      text,
  metrics_note  text,
  -- Si el anuncio sigue vigente. Un anuncio vencido se conserva (es histórico)
  -- pero no se ofrece por defecto al elegir.
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

comment on table public.rr_hub_ad_library is
  'Catalogo de anuncios de pauta ya producidos. Una pieza de pauta puede apuntar aqui con ad_id en vez de pegar el link a mano.';

-- Buscar por nombre mientras se escribe en el buscador de la biblioteca.
create index if not exists rr_hub_ad_library_name_idx
  on public.rr_hub_ad_library (project_id, lower(name));

-- El puntero desde la pieza. Es aditivo y reejecutable.
alter table public.rr_hub_ideas
  add column if not exists ad_id uuid
  references public.rr_hub_ad_library(id) on delete set null;

comment on column public.rr_hub_ideas.ad_id is
  'Anuncio de la biblioteca del que parte esta pieza de pauta. Null = se eligio a mano.';

create index if not exists rr_hub_ideas_ad_idx
  on public.rr_hub_ideas (ad_id);

-- El trigger de `updated_at` lo aporta la migracion v3 (`rr_hub_touch_updated_at`).
-- Se comprueba en vez de duplicarlo: si no existe, esta tabla se queda sin
-- `updated_at` al editar, y es preferible a tener dos triggers con el mismo
-- nombre en el mismo esquema.
do $$
begin
  if exists (select 1 from pg_trigger
             where tgname = 'rr_hub_touch_updated_at'
               and tgrelid = 'public.rr_hub_ideas'::regclass)
     and not exists (select 1 from pg_trigger
             where tgname = 'rr_hub_touch_updated_at'
               and tgrelid = 'public.rr_hub_ad_library'::regclass)
  then
    create trigger rr_hub_touch_updated_at
      before update on public.rr_hub_ad_library
      for each row execute function public.rr_hub_touch_updated_at();
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- 2. RLS
-- ---------------------------------------------------------------------------
-- Mismo criterio que el resto del hub: `rr_hub_is_admin()` o tener rol en el
-- proyecto. Sin una politica `to anon` a proposito: la biblioteca de anuncios
-- es material comercial de la marca, y aunque el hub es publico en lectura de
-- piezas, la ficha completa de un anuncio (copy, marca, publico) no es lo mismo
-- que un tablero de estados.
--
-- Ojo: en modo abierto (`NEXT_PUBLIC_AUTH_ENABLED=false`) quien carga sin
-- sesion NO es `anon` para estas politicas, porque la escritura pasa por el
-- cliente `service` del servidor. La lectura desde el navegador SI es `anon`, y
-- por eso esta politica no se abre: en modo abierto la biblioteca se lee por
-- la ruta del servidor, no por PostgREST.

alter table public.rr_hub_ad_library enable row level security;

drop policy if exists rr_hub_ad_library_read on public.rr_hub_ad_library;
create policy rr_hub_ad_library_read
  on public.rr_hub_ad_library for select to authenticated
  using (rr_hub_is_admin() or exists (
    select 1 from public.rr_hub_access a
     where a.project_id = rr_hub_ad_library.project_id
       and a.user_id = auth.uid()
  ));

drop policy if exists rr_hub_ad_library_write on public.rr_hub_ad_library;
create policy rr_hub_ad_library_write
  on public.rr_hub_ad_library for all to authenticated
  using (rr_hub_is_admin() or exists (
    select 1 from public.rr_hub_access a
     where a.project_id = rr_hub_ad_library.project_id
       and a.user_id = auth.uid()
  ))
  with check (rr_hub_is_admin() or exists (
    select 1 from public.rr_hub_access a
     where a.project_id = rr_hub_ad_library.project_id
       and a.user_id = auth.uid()
  ));

-- El puntero `ad_id` lo escribe el servidor junto con el alta de la pieza, con
-- el cliente `service`, que salta las politicas del cliente. No hace falta una
-- politica de UPDATE aqui: sin sesion es el servidor, y con sesion la pieza la
-- puede mover quien tenga rol.

-- ---------------------------------------------------------------------------
-- 4. El `revoke` a `anon`, que sin esto no basta con la politica
-- ---------------------------------------------------------------------------
-- Supabase concede el privilegio de tabla a `anon` por defecto. La politica es
-- `to authenticated`, asi que RLS filtra igual —pero contar politicas da un
-- falso positivo de cierre: `has_table_privilege('anon', …, 'SELECT')` salia
-- `true` solo con la politica puesta. Mismo cierre que el del CRM: se revoca el
-- privilegio, no se borra la politica. Asi un `grant` general futuro no reabre
-- la biblioteca sin querer.
--
-- Verificado tras aplicar: anon=false, authenticated=true, service_role=true.

revoke all on public.rr_hub_ad_library from anon;

-- ---------------------------------------------------------------------------
-- 4. Verificacion
-- ---------------------------------------------------------------------------
-- Todas deben devolver `t` / una fila:
--
--  select to_regclass('public.rr_hub_ad_library');
--  select column_name, is_nullable from information_schema.columns
--   where table_name = 'rr_hub_ideas' and column_name = 'ad_id';
--  select indexname from pg_indexes
--   where indexname in ('rr_hub_ad_library_name_idx','rr_hub_ideas_ad_idx');
--  select policyname, roles::text from pg_policies
--   where tablename = 'rr_hub_ad_library';
--  -- y lo que de verdad importa: `anon` NO debe poder leerla
--  select has_table_privilege('anon', 'public.rr_hub_ad_library', 'SELECT') as anon_puede_leer;
