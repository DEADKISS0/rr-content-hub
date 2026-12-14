-- 2026-12-14, Santiago: separar desde el inicio el contenido que se GRABA del que
-- se GENERA con IA, y guardar la ficha de IA de cada pieza (análisis de la
-- referencia, guion y prompts para Google Flow con variaciones separadas de
-- fondo, personaje y texto). El análisis y los prompts los produce el flujo que
-- se diseña en el canal Redes RR Aliados; aquí solo se guarda el resultado.
-- NO APLICADA: se aplica en Supabase cuando Dirección lo apruebe.
alter table public.rr_hub_ideas
  add column if not exists production_mode text not null default 'grabado'
    check (production_mode in ('grabado', 'ia')),
  add column if not exists ai_brief jsonb not null default '{}'::jsonb;
