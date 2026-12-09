import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '..', '..');
const leer = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

describe('persistencia y carga de guiones', () => {
  it('la API de ideas acepta guion y briefs', () => {
    const route = leer('src/app/api/ideas/route.ts');
    expect(route).toMatch(/camera_brief\?: string/);
    expect(route).toMatch(/script\?: string/);
    expect(route).toMatch(/script_content:\s*input\.script/);
  });

  it('cada guardado crea una revision consultable', () => {
    const route = leer('src/app/api/workspace/[action]/route.ts');
    expect(route).toMatch(/\.rpc\('rr_hub_save_script'/);
    expect(route).toMatch(/action === 'script-history'/);
    expect(route).toMatch(/from\('rr_hub_script_versions'\)/);
  });

  it('PDF y texto son tipos validos sin cambiar la validacion de imagen', () => {
    const subir = leer('src/app/api/subir/route.ts');
    expect(subir).toMatch(/'application\/pdf'/);
    expect(subir).toMatch(/'text\/plain'/);
    expect(subir).toMatch(/%PDF-/);
  });

  it('la migracion crea historial y limita Storage a formatos viables', () => {
    const migration = leer('supabase/migrations/20261124_script_versions_and_asset_types.sql');
    expect(migration).toMatch(/create table if not exists public\.rr_hub_script_versions/);
    expect(migration).toMatch(/application\/pdf/);
    expect(migration).toMatch(/text\/plain/);
    expect(migration).toMatch(/create unique index if not exists rr_hub_script_versions_idea_initial_idx/);
    expect(migration).toMatch(/select id, btrim\(script_content\)/);
    expect(migration).toMatch(/on conflict \(idea_id, version_label\) where version_label = 'v1'/);
  });

  it('la ficha muestra el guion aunque este vacio', () => {
    const page = leer('src/app/[projectSlug]/ideas/[ideaId]/page.tsx');
    expect(page).toMatch(/<ScriptEditor ideaId=\{ideaId\} initialScript=\{idea\.script_content \?\? ''\}/);
  });

  it('la carga de guiones ofrece solo PDF y texto viable', () => {
    const collaboration = leer('src/components/collaboration-enhanced.tsx');
    expect(collaboration).toMatch(/accept="image\/\*,application\/pdf,text\/plain,text\/markdown,.pdf,.txt,.md"/);
    expect(collaboration).not.toMatch(/\.docx?"/);
  });

  it('crear una idea con guion tambien conserva su v1', () => {
    const route = leer('src/app/api/ideas/route.ts');
    expect(route).toMatch(/from\('rr_hub_script_versions'\)/);
    expect(route).toMatch(/version_label:\s*'v1'/);
  });
});
