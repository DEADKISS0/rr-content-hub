import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * El snapshot v1 del guion no se pierde en silencio.
 *
 * El insert de la línea de base del versionado no miraba su error: si fallaba
 * (índice único, permiso caído), la idea nacía sin versión de base y la primera
 * revisión no tenía contra qué comparar, sin que nadie se enterara. No se
 * devuelve 500 —la idea YA existe y un reintento crearía otra—, pero la pérdida
 * se loguea y viaja como `aviso` en la respuesta 201.
 */
const raiz = join(process.cwd(), 'src');
const crudo = readFileSync(join(raiz, 'app/api/ideas/route.ts'), 'utf8');
const codigo = crudo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*/g, '');

describe('el snapshot v1 del guion avisa si no se guardó', () => {
  it('mira el error del insert de rr_hub_script_versions', () => {
    expect(codigo).toMatch(
      /const \{ error: snapshotError \} = await setup\.supabase\.from\('rr_hub_script_versions'\)\.insert\(/,
    );
    expect(codigo).toMatch(/if \(snapshotError\) \{/);
  });

  it('loguea y manda aviso, sin devolver 500', () => {
    expect(codigo).toMatch(/\[ideas\] no se pudo guardar el snapshot v1 del guion/);
    expect(codigo).toMatch(/aviso: avisoSnapshot/);
    expect(codigo).not.toMatch(/return error\((insertError \?\? )?snapshotError/);
  });
});
