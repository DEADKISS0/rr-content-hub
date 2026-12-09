import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * El rol de una persona en un proyecto se resuelve en la base, en UNA llamada.
 *
 * Antes de esto, `rolEnProyecto` (project-guard.ts) y `getProject` (data.ts)
 * cruzaban en memoria dos consultas planas: todas las filas de `rr_hub_access`
 * del proyecto y TODOS los correos de `rr_hub_profiles`. El cruce era correcto
 * —entre las dos tablas no hay FK, y por eso no se pueden embedir— pero costaba
 * mandar la plantilla entera de correos al servidor en cada render de cada
 * ficha. La función `rr_hub_role_for` hace ese mismo cruce dentro de Postgres y
 * devuelve un texto.
 *
 * Lo que este test fija, y que no puede mirar la base:
 *   1. la RPC se usa, con el correo de la sesión y el `project_id` que el
 *      llamador ya tiene (no se inventa una conversión id→slug),
 *   2. la lectura de las dos tablas enteras no vuelve,
 *   3. lo que NO cambia: sin sesión, el super-admin y el admin global siguen
 *      contando la misma historia; y la lectura de la RPC mira su error (T2).
 *
 * Estilo del repo para tests de fuente: se lee el archivo sin comentarios, que
 * un aserto que lee comentarios acaba reprochando al autor por explicar el
 * cambio.
 */
const raiz = process.cwd();
const sinComentarios = (texto: string): string =>
  texto.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*/g, '');

const leerSinComentarios = (rel: string): string =>
  sinComentarios(readFileSync(join(raiz, rel), 'utf8'));

/** El cuerpo de una función exportada: desde su firma hasta el próximo `export`. */
const cuerpoDe = (codigo: string, firma: string): string => {
  const inicio = codigo.indexOf(firma);
  if (inicio === -1) throw new Error(`no se encuentra «${firma}»`);
  const resto = codigo.slice(inicio + firma.length);
  const siguiente = resto.search(/\nexport (async function|const|type|interface)/);
  return siguiente === -1 ? resto : resto.slice(0, siguiente);
};

const guard = leerSinComentarios('src/lib/project-guard.ts');
const rol = cuerpoDe(guard, 'export async function rolEnProyecto');

const datos = leerSinComentarios('src/lib/data.ts');
const proyecto = cuerpoDe(datos, 'export async function getProject');

describe('el guard pregunta el rol en la base, no lo cruza en memoria', () => {
  it('usa la RPC con el correo de la sesión y el id del proyecto', () => {
    // `rolEnProyecto(projectId)` recibe el id, no el slug: los cuatro llamadores
    // ya tienen el proyecto resuelto y pasan `project.id`.
    expect(rol).toMatch(/\.rpc\(\s*'rr_hub_role_for'/);
    expect(rol).toMatch(/p_email:\s*email/);
    expect(rol).toMatch(/p_project_id:\s*projectId/);
  });

  it('no lee las dos tablas enteras ni las cruza con un Map', () => {
    // El síntoma que esto evita: cada render mandaba todos los correos del
    // equipo al servidor para responder por uno.
    expect(rol).not.toMatch(/from\('rr_hub_profiles'\)/);
    expect(rol).not.toMatch(/from\('rr_hub_access'\)/);
    expect(rol).not.toMatch(/new Map/);
  });

  it('sin sesión y el super-admin siguen igual', () => {
    // La puerta abierta y la red de seguridad del equipo directive no se tocan:
    // esto es un cambio de cómo se lee la fila, no de quién entra.
    expect(rol).toMatch(/if \(!email\)/);
    expect(rol).toMatch(/via: 'sin-sesion'/);
    expect(rol).toMatch(/if \(esSuperAdmin\(email\)\)/);
    expect(rol).toMatch(/via: 'session'/);
  });
});

describe('getProject resuelve el acceso con la misma RPC', () => {
  it('pregunta el rol por RPC, con el correo de la sesión y el id del proyecto', () => {
    expect(proyecto).toMatch(/\.rpc\(\s*'rr_hub_role_for'/);
    expect(proyecto).toMatch(/p_email:\s*sesion\.email/);
    expect(proyecto).toMatch(/p_project_id:\s*project\.id/);
  });

  it('mira el error de la RPC en vez de leer un fallo como «sin acceso»', () => {
    // La regla de T2: una lectura que falla es señal, no un tablero vacío. Aquí
    // el silencio sería peor que en otros sitios, porque `access: null` es
    // exactamente lo que apaga los botones de escribir.
    expect(proyecto).toMatch(
      /const \{ data: rolDeLaBase, error: errorRol \} = await supabase\s*\.rpc\('rr_hub_role_for'[\s\S]{0,200}?fallarSiHubo\(errorRol, 'getProject'\)/,
    );
  });

  it('ya no lee acceso y perfiles para cruzarlos en memoria', () => {
    expect(proyecto).not.toMatch(/from\('rr_hub_access'\)/);
    // El perfil sigue leyéndose para el atajo del admin global, pero solo esa
    // fila: ya no se trae la tabla de correos entera.
    expect(proyecto).not.toMatch(/select\('id, email'\)/);
    expect(proyecto).toMatch(/select\('global_role'\)/);
  });

  it('el admin global sigue siendo owner donde no tiene fila, y sin sesión no hay acceso', () => {
    expect(proyecto).toMatch(/global_role === 'admin'/);
    expect(proyecto).toMatch(/role_in_project: 'owner'/);
    expect(proyecto).toMatch(/if \(!sesion\)/);
    expect(proyecto).toMatch(/access: null/);
    // La forma que consume `ProjectDashboard` no cambia.
    expect(proyecto).toMatch(/\{ role_in_project: /);
  });
});

describe('la migración de la RPC dice lo mismo que el código', () => {
  // Se lee dentro de cada test, no al cargar el archivo: si el archivo falta,
  // el error tiene que decir qué falta, no tumbar la suite entera con 0 tests.
  const leerSql = () =>
    readFileSync(join(raiz, 'supabase/migrations/20261208_hub_role_for_rpc.sql'), 'utf8');

  it('cruza el acceso con el perfil por correo, para un proyecto concreto', () => {
    const sql = leerSql();
    expect(sql).toMatch(
      /create or replace function public\.rr_hub_role_for\(\s*p_email text,\s*p_project_id uuid\s*\)/,
    );
    expect(sql).toMatch(/security definer/);
    expect(sql).toMatch(/set search_path = public/);
    expect(sql).toMatch(/a\.role_in_project/);
    expect(sql).toMatch(/lower\(pr\.email\) = lower\(p_email\)/);
    expect(sql).toMatch(/a\.project_id = p_project_id/);
  });

  it('solo la llama el servidor', () => {
    // Devuelve el rol de un correo cualquiera en un proyecto: con la llave
    // anónima sería un oráculo de «quién está en la lista», como las funciones
    // que cerró 20261001_hub_rpc_lockdown.sql.
    const sql = leerSql();
    expect(sql).toMatch(
      /revoke all on function public\.rr_hub_role_for\(text, uuid\) from public, anon, authenticated;/i,
    );
    expect(sql).toMatch(
      /grant execute on function public\.rr_hub_role_for\(text, uuid\) to service_role;/i,
    );
  });
});
