import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CARPETAS_DEMO } from './material-demo';
import { carpetaDelCliente, carpetaPadreDelPicker, idRealDeDrive } from './drive-picker';
import { driveDelProyecto } from './data';

/**
 * Fase 1 (S4). El vínculo cliente↔carpeta de Drive existe hoy solo en la cabeza
 * de quien lo configuró: la base no guarda qué carpeta es de qué cliente, así
 * que el Picker arranca siempre en la raíz y el módulo de material no puede
 * enseñar la carpeta del cliente sin que alguien la elija a mano cada vez.
 *
 * Estas pruebas fijan las tres piezas del vínculo, en el orden en que se
 * rompen:
 *
 *   1. La migración: dos columnas nullable y NADA más. Un `update`, un
 *      `delete` o un backfill acá tocaría filas de producción.
 *   2. El modelo: `data.ts` expone los dos ids sin inventarlos cuando faltan.
 *   3. La UI: con id se pinta el enlace real; sin id se dice «sin carpeta
 *      asignada»; una carpeta de ejemplo NUNCA se presenta como real.
 */

const MIGRACION = join(process.cwd(), 'supabase/migrations/20261209_hub_drive_binding.sql');

/** SQL sin comentarios: los comentarios explican, no ejecutan. */
function sqlDeLaMigracion(): string {
  return readFileSync(MIGRACION, 'utf8').replace(/--[^\n]*$/gm, '');
}

describe('el Picker abre donde dice el vínculo, no en la raíz personal', () => {
  it('con solo unidad compartida el padre es el shared id, no null (R4-001)', () => {
    expect(carpetaPadreDelPicker({ drive_shared_drive_id: '0BsharedDriveId123' })).toBe('0BsharedDriveId123');
  });

  it('la carpeta propia sigue ganando; sin folder válido decide el shared', () => {
    expect(carpetaPadreDelPicker({ drive_folder_id: idReal, drive_shared_drive_id: '0BsharedDriveId123' })).toBe(idReal);
    expect(carpetaPadreDelPicker({})).toBeNull();
    expect(carpetaPadreDelPicker({ drive_folder_id: 'invalido', drive_shared_drive_id: '0BsharedDriveId123' })).toBe('0BsharedDriveId123');
  });
});

/** Fila de `rr_hub_projects` como la devuelve `getProject` (`select('*')`). */
const idReal = '1AbCdEfGhIjKlMnOpQrStUv';

describe('la migración solo agrega dos columnas nullable', () => {
  it('el archivo existe', () => {
    expect(existsSync(MIGRACION)).toBe(true);
  });

  it('agrega drive_folder_id y drive_shared_drive_id como text nullable', () => {
    const sql = sqlDeLaMigracion();
    expect(sql).toMatch(/add column if not exists drive_folder_id text/i);
    expect(sql).toMatch(/add column if not exists drive_shared_drive_id text/i);
  });

  it('no las declara obligatorias ni les pone un valor por defecto', () => {
    // Un `not null` obligaría a que cada fila existente tuviera carpeta, y un
    // `default` escribiría un id inventado en los cuatro clientes de hoy.
    const sql = sqlDeLaMigracion();
    expect(sql).not.toMatch(/drive_(folder|shared_drive)_id[^;]*\bnot null\b/i);
    expect(sql).not.toMatch(/drive_(folder|shared_drive)_id[^;]*\bdefault\b/i);
  });

  it('no toca filas: ni update, ni delete, ni insert, ni backfill', () => {
    const sql = sqlDeLaMigracion();
    expect(sql).not.toMatch(/\bupdate\s+public\./i);
    expect(sql).not.toMatch(/\bdelete\s+from\b/i);
    expect(sql).not.toMatch(/\binsert\s+into\b/i);
    expect(sql).not.toMatch(/\btruncate\b/i);
    expect(sql).not.toMatch(/\bdrop\s+(column|table)\b/i);
  });

  it('no cambia RLS, roles ni políticas', () => {
    // S5: el vínculo es un dato, no un permiso. Una política nueva acá abriría
    // una puerta que nadie revisó.
    const sql = sqlDeLaMigracion();
    expect(sql).not.toMatch(/\brls\b/i);
    expect(sql).not.toMatch(/create policy|alter policy|drop policy/i);
    expect(sql).not.toMatch(/\bgrant\b|\brevoke\b/i);
    expect(sql).not.toMatch(/\bcreate (or replace )?function\b/i);
  });

  it('su única sentencia es el ALTER TABLE idempotente', () => {
    const sentencias = sqlDeLaMigracion()
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);
    expect(sentencias).toHaveLength(1);
    expect(sentencias[0]).toMatch(/^alter table public\.rr_hub_projects/i);
    expect(sentencias[0]).toMatch(/if not exists/i);
  });
});

describe('el modelo expone el vínculo sin inventarlo', () => {
  it('devuelve los dos ids cuando existen', () => {
    expect(driveDelProyecto({ drive_folder_id: idReal, drive_shared_drive_id: '0BsharedDriveId123' })).toEqual({
      drive_folder_id: idReal,
      drive_shared_drive_id: '0BsharedDriveId123',
    });
  });

  it('sin columnas —o sin cliente— devuelve null y no una cadena vacía', () => {
    // Antes de aplicar la migración, `select('*')` no trae las columnas. Un
    // `''` acá se leería como "hay carpeta" en cualquier comparación floja.
    expect(driveDelProyecto(null)).toEqual({ drive_folder_id: null, drive_shared_drive_id: null });
    expect(driveDelProyecto({})).toEqual({ drive_folder_id: null, drive_shared_drive_id: null });
    expect(driveDelProyecto({ drive_folder_id: '   ', drive_shared_drive_id: '' })).toEqual({
      drive_folder_id: null,
      drive_shared_drive_id: null,
    });
  });

  it('recorta los espacios y no inventa nada con un valor que no es texto', () => {
    expect(driveDelProyecto({ drive_folder_id: `  ${idReal}  ` }).drive_folder_id).toBe(idReal);
    expect(driveDelProyecto({ drive_folder_id: 42 as unknown as string }).drive_folder_id).toBeNull();
  });

  it('data.ts sigue leyendo el proyecto completo, no una lista de columnas', () => {
    // `getProject` usa `select('*')`. Si alguien lo cambia por una lista y se
    // olvida de las dos columnas nuevas, el vínculo desaparece sin error; y si
    // las agrega a las listas explícitas de `getProjects`, la app se cae en
    // Producción hasta que la migración se aplique. Por eso el vínculo se lee
    // del `*` ya existente.
    const fuente = readFileSync(join(process.cwd(), 'src/lib/data.ts'), 'utf8');
    expect(fuente).toMatch(/from\('rr_hub_projects'\)\s*\.select\('\*'\)/);
  });
});

describe('con id real se pinta el enlace real', () => {
  it('la carpeta del cliente gana y arma la URL de Drive', () => {
    const vinculada = carpetaDelCliente({ drive_folder_id: idReal, drive_shared_drive_id: '0BsharedDriveId123' });
    expect(vinculada).toEqual({
      tipo: 'carpeta',
      id: idReal,
      url: `https://drive.google.com/drive/folders/${idReal}`,
    });
  });

  it('sin carpeta propia usa la unidad compartida', () => {
    const vinculada = carpetaDelCliente({ drive_folder_id: null, drive_shared_drive_id: '0BsharedDriveId123' });
    expect(vinculada?.tipo).toBe('shared-drive');
    expect(vinculada?.url).toBe('https://drive.google.com/drive/folders/0BsharedDriveId123');
  });
});

describe('sin id se dice «sin carpeta asignada» y no se inventa enlace', () => {
  it('una fila sin vínculo no devuelve carpeta', () => {
    expect(carpetaDelCliente({})).toBeNull();
    expect(carpetaDelCliente(null)).toBeNull();
    expect(carpetaDelCliente({ drive_folder_id: '', drive_shared_drive_id: '   ' })).toBeNull();
  });

  it('sin id, el Picker se abre donde siempre', () => {
    // Preselección es una ayuda, no un cambio de comportamiento: sin id (o con
    // uno inválido) no se llama `setParent` y el Picker arranca en la raíz del
    // Drive de la persona, igual que antes de esta tarea.
    expect(idRealDeDrive(null)).toBeNull();
    expect(idRealDeDrive(undefined)).toBeNull();
    expect(idRealDeDrive('')).toBeNull();
  });

  it('un id con forma imposible no se convierte en enlace', () => {
    // Los ids van dentro de una URL: uno con comillas o espacios armaría otra
    // ruta. Se rechaza en vez de escaparlo.
    expect(idRealDeDrive('abc')).toBeNull();
    expect(idRealDeDrive('../../etc/passwd')).toBeNull();
    expect(idRealDeDrive('1Ab "><script>')).toBeNull();
    expect(carpetaDelCliente({ drive_folder_id: 'abc' })).toBeNull();
  });
});

describe('una carpeta de ejemplo nunca se muestra como real', () => {
  it('ningún id de las carpetas de ejemplo pasa por id real de Drive', () => {
    // `material-demo.ts` documenta que los ids de ejemplo tienen forma de id de
    // Drive para ejercitar la validación. Si una carpeta de ejemplo cambia de
    // prefijo, esto se cae: se está presentando un fixture como carpeta real.
    expect(CARPETAS_DEMO.length).toBeGreaterThan(0);
    for (const carpeta of CARPETAS_DEMO) {
      expect(idRealDeDrive(carpeta.id), carpeta.id).toBeNull();
      expect(carpetaDelCliente({ drive_folder_id: carpeta.id }), carpeta.id).toBeNull();
    }
  });

  it('un id real no se confunde con una carpeta de ejemplo', () => {
    expect(idRealDeDrive(idReal)).toBe(idReal);
    expect(idRealDeDrive(`  ${idReal}  `)).toBe(idReal);
  });
});

describe('la UI usa las reglas y conserva lo que ya tenía', () => {
  const panel = () => readFileSync(join(process.cwd(), 'src/components/material-panel.tsx'), 'utf8');
  const pagina = () => readFileSync(join(process.cwd(), 'src/app/[projectSlug]/material/page.tsx'), 'utf8');

  it('la página resuelve el vínculo del cliente y se lo pasa al panel', () => {
    const fuente = pagina();
    expect(fuente).toMatch(/driveDelProyecto\(/);
    expect(fuente).toMatch(/driveFolderId=\{/);
    expect(fuente).toMatch(/sharedDriveId=\{/);
  });

  it('el panel pinta el enlace real solo cuando la regla devuelve carpeta', () => {
    const fuente = panel();
    expect(fuente).toMatch(/carpetaDelCliente\(/);
    // El href sale de la regla, no de un id pegado a mano.
    expect(fuente).toMatch(/href=\{vinculad[ao]\.url\}/);
    expect(fuente).toMatch(/rel="noopener noreferrer"/);
  });

  it('el panel dice «SIN CARPETA ASIGNADA» cuando no hay vínculo', () => {
    const fuente = panel();
    expect(fuente).toContain('SIN CARPETA ASIGNADA');
    expect(fuente).toMatch(/data-testid="material-sin-carpeta-asignada"/);
  });

  it('el panel marca como ejemplo la carpeta elegida de ejemplo', () => {
    const fuente = panel();
    expect(fuente).toMatch(/data-testid="material-carpeta-demo-elegida"/);
    expect(fuente).toContain('CARPETA DE EJEMPLO');
    // El modo ejemplo del servidor sigue diciéndose.
    expect(fuente).toContain('MODO EJEMPLO');
  });

  it('el Picker recibe la carpeta del cliente como padre preseleccionado', () => {
    expect(panel()).toMatch(/carpetaPadreId:/);
    const picker = readFileSync(join(process.cwd(), 'src/lib/drive-picker.ts'), 'utf8');
    expect(picker).toMatch(/setParent\(/);
    expect(picker).toMatch(/carpetaPadreId/);
  });

  it('los enganches que usan las pruebas de navegador siguen en su sitio', () => {
    const fuente = panel();
    for (const ancla of ['material-elegir-carpeta', 'material-carpeta-elegida', 'material-lista']) {
      expect(fuente, ancla).toContain(ancla);
    }
  });
});
