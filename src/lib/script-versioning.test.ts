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

  it('cada guardado usa el contrato canonico de produccion y devuelve una revision consultable', () => {
    const route = leer('src/app/api/workspace/[action]/route.ts');
    expect(route).toMatch(/\.rpc\('rr_hub_save_script'/);
    expect(route).toMatch(/p_script_content:\s*script/);
    expect(route).toMatch(/p_saved_by:\s*ctx\.userId \?\? null/);
    expect(route).not.toMatch(/p_content:\s*script/);
    expect(route).not.toMatch(/p_created_by:/);
    expect(route).toMatch(/action === 'script-history'/);
    expect(route).toMatch(/\.select\('id, script_content, version_number, created_at'\)/);
    expect(route).toMatch(/version_label:\s*`v\$\{version\.version_number\}`/);
    expect(route).toMatch(/content:\s*version\.script_content/);
  });

  it('PDF y texto son tipos validos sin cambiar la validacion de imagen', () => {
    const subir = leer('src/app/api/subir/route.ts');
    expect(subir).toMatch(/'application\/pdf'/);
    expect(subir).toMatch(/'text\/plain'/);
    expect(subir).toMatch(/%PDF-/);
  });

  it('la migracion conserva el contrato canonico y limita Storage a formatos viables', () => {
    const migration = leer('supabase/migrations/20261124_script_versions_and_asset_types.sql');
    expect(migration).toMatch(/create table if not exists public\.rr_hub_script_versions/);
    expect(migration).toMatch(/version_number integer not null/);
    expect(migration).toMatch(/script_content text not null/);
    expect(migration).not.toMatch(/^\s+content text not null/m);
    expect(migration).not.toMatch(/version_label/);
    expect(migration).toMatch(/p_script_content text/);
    expect(migration).toMatch(/application\/pdf/);
    expect(migration).toMatch(/text\/plain/);
    expect(migration).not.toMatch(/select ideas\.id, 1, btrim\(ideas\.script_content\)/);
    expect(migration).not.toMatch(/insert into public\.rr_hub_script_versions\s*\(\s*idea_id,\s*version_number/);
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

  it('crear una idea con guion tambien conserva su v1 con el contrato canonico', () => {
    const route = leer('src/app/api/ideas/route.ts');
    expect(route).toMatch(/from\('rr_hub_script_versions'\)/);
    expect(route).toMatch(/script_content:\s*body\.script!\.trim\(\)/);
    expect(route).toMatch(/version_number:\s*1/);
    expect(route).not.toMatch(/version_label:\s*'v1'/);
  });
});
