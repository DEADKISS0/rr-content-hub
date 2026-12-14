import { describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  LIMITES_PILAR,
  SIN_PILARES,
  pilarDeFila,
  pilaresEnPantalla,
  validarPilar,
  type PilarEstrategia,
} from './pilares-estrategia';

/**
 * Fase 2 (S7-S9). El mapa estratégico de Fase 0 mide PROCESO y no inventa nada:
 * no hay pilares, ni público objetivo, ni metas, porque no hay tabla que los
 * tenga. Lo que pide esta fase es lo contrario de inventarlos: que una persona
 * los escriba, que se guarden en la base y que la pantalla muestre lo guardado —
 * o diga «sin pilares cargados» cuando no hay ninguna fila.
 *
 * Estas pruebas fijan las cuatro piezas en el orden en que se rompen:
 *
 *   1. La migración: una tabla nueva y un índice único. Sin INSERT, sin
 *      backfill, sin políticas nuevas: los pilares los carga una persona.
 *   2. El helper puro: qué entra, qué se recorta, qué se rechaza y con qué
 *      mensaje. Es la única frontera de validación del proyecto.
 *   3. La lectura: `data.ts` lee los pilares del cliente, no de otro.
 *   4. La escritura: `POST /api/admin/estrategia` con el guard de admin real,
 *      y los códigos honestos (401/403/400/404/500) de cada caso.
 */

const raiz = () => process.cwd();
const leer = (ruta: string) => readFileSync(join(raiz(), ruta), 'utf8');
/** El código sin comentarios: un test que busca un nombre lo encuentra en el
 *  comentario que explica por qué está ahí, y falla cuando está bien. */
const codigo = (ruta: string) => leer(ruta).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

const MIGRACION = 'supabase/migrations/20261209_hub_strategy_pillars.sql';
/** SQL sin comentarios: los comentarios explican, no ejecutan. */
const sqlDeLaMigracion = () => leer(MIGRACION).replace(/--[^\n]*$/gm, '');

describe('la migración crea la tabla de pilares y nada más', () => {
  it('el archivo existe', () => {
    expect(existsSync(join(raiz(), MIGRACION))).toBe(true);
  });

  it('crea la tabla con las columnas que pide el encargo', () => {
    const sql = sqlDeLaMigracion();
    expect(sql).toMatch(/create table if not exists public\.rr_hub_strategy_pillars\s*\(/i);
    expect(sql).toMatch(/\bid uuid primary key default gen_random_uuid\(\)/i);
    expect(sql).toMatch(/\bproject_id uuid not null references public\.rr_hub_projects\(id\) on delete cascade/i);
    expect(sql).toMatch(/\bpilar text not null/i);
    expect(sql).toMatch(/\baudiencia text\b/i);
    expect(sql).toMatch(/\bfunnel_stage text\b/i);
    expect(sql).toMatch(/\bcadence text\b/i);
    expect(sql).toMatch(/\btarget_count integer\b/i);
    expect(sql).toMatch(/\bnotas text\b/i);
    expect(sql).toMatch(/\bcreated_at timestamptz not null default now\(\)/i);
    expect(sql).toMatch(/\bupdated_at timestamptz not null default now\(\)/i);
  });

  it('los campos que escribe la persona son opcionales: ninguno es not null', () => {
    // Un `not null` en audiencia, etapa, cadencia, meta o notas obligaría a
    // rellenar lo que nadie sabe todavía, y ese relleno sería inventado.
    const sql = sqlDeLaMigracion();
    for (const columna of ['audiencia', 'funnel_stage', 'cadence', 'target_count', 'notas']) {
      expect(sql, columna).not.toMatch(new RegExp(`${columna}[^,;\\n]*\\bnot null\\b`, 'i'));
    }
  });

  it('no hay dos pilares con el mismo nombre en el mismo cliente', () => {
    const sql = sqlDeLaMigracion();
    expect(sql).toMatch(/create unique index if not exists rr_hub_strategy_pillars_project_pilar_idx/i);
    expect(sql).toMatch(/on public\.rr_hub_strategy_pillars \(project_id, pilar\)/i);
  });

  it('no carga datos: ni insert, ni backfill, ni update, ni delete', () => {
    // S8: los pilares los escribe una persona. Un INSERT acá inventaría la
    // estrategia de cada cliente, que es exactamente lo que el encargo prohíbe.
    const sql = sqlDeLaMigracion();
    expect(sql).not.toMatch(/\binsert\s+into\b/i);
    expect(sql).not.toMatch(/\bupdate\s+\w/i);
    expect(sql).not.toMatch(/\bdelete\s+from\b/i);
    expect(sql).not.toMatch(/\btruncate\b/i);
    expect(sql).not.toMatch(/\bdrop\s+(table|column|index)\b/i);
  });

  it('no agrega políticas: la tabla es del service role, como el resto del namespace', () => {
    const sql = sqlDeLaMigracion();
    expect(sql).toMatch(/alter table public\.rr_hub_strategy_pillars enable row level security/i);
    expect(sql).not.toMatch(/create policy|alter policy|drop policy/i);
    expect(sql).not.toMatch(/\bgrant\b|\brevoke\b/i);
    expect(sql).not.toMatch(/\bcreate (or replace )?function\b/i);
  });
});

describe('el helper normaliza lo que va a la base', () => {
  it('recorta los espacios y guarda null donde la persona no escribió nada', () => {
    expect(validarPilar({ pilar: '  Confianza  ', audiencia: '  ', funnel_stage: '', cadence: null, notas: undefined })).toEqual({
      ok: true,
      pilar: { pilar: 'Confianza', audiencia: null, funnel_stage: null, cadence: null, target_count: null, notas: null },
    });
  });

  it('sin pilar no hay pilar: se rechaza con un mensaje que se puede leer', () => {
    expect(validarPilar({})).toEqual({ ok: false, error: 'Falta el pilar.' });
    expect(validarPilar({ pilar: '   ' })).toEqual({ ok: false, error: 'Falta el pilar.' });
    expect(validarPilar({ pilar: 42 })).toEqual({ ok: false, error: 'pilar tiene que ser texto.' });
  });

  it('cada campo de texto respeta su límite, con su nombre y su tope', () => {
    const largos = [
      ['pilar', LIMITES_PILAR.pilar],
      ['audiencia', LIMITES_PILAR.audiencia],
      ['funnel_stage', LIMITES_PILAR.funnel_stage],
      ['cadence', LIMITES_PILAR.cadence],
      ['notas', LIMITES_PILAR.notas],
    ] as const;
    for (const [campo, tope] of largos) {
      const entrada: Record<string, string> = { pilar: 'Confianza' };
      entrada[campo] = 'x'.repeat(tope);
      // El límite exacto pasa; un carácter más no.
      expect(validarPilar(entrada).ok, `${campo} en el tope`).toBe(true);
      entrada[campo] = 'x'.repeat(tope + 1);
      expect(validarPilar(entrada)).toEqual({ ok: false, error: `${campo} no puede pasar de ${tope} caracteres.` });
    }
  });

  it('la meta de volumen se acepta como número o como texto del formulario', () => {
    expect(validarPilar({ pilar: 'Confianza', target_count: 12 })).toMatchObject({ ok: true, pilar: { target_count: 12 } });
    expect(validarPilar({ pilar: 'Confianza', target_count: ' 12 ' })).toMatchObject({ ok: true, pilar: { target_count: 12 } });
    expect(validarPilar({ pilar: 'Confianza', target_count: 0 })).toMatchObject({ ok: true, pilar: { target_count: 0 } });
    expect(validarPilar({ pilar: 'Confianza', target_count: '' })).toMatchObject({ ok: true, pilar: { target_count: null } });
    expect(validarPilar({ pilar: 'Confianza', target_count: null })).toMatchObject({ ok: true, pilar: { target_count: null } });
  });

  it('una meta negativa o imposible no se guarda', () => {
    expect(validarPilar({ pilar: 'Confianza', target_count: -3 })).toEqual({
      ok: false,
      error: 'La meta de volumen no puede ser negativa.',
    });
    expect(validarPilar({ pilar: 'Confianza', target_count: '-3' })).toEqual({
      ok: false,
      error: 'La meta de volumen no puede ser negativa.',
    });
    for (const imposible of ['muchas', '1.5', true, {}]) {
      expect(validarPilar({ pilar: 'Confianza', target_count: imposible }), String(imposible)).toEqual({
        ok: false,
        error: 'La meta de volumen tiene que ser un número entero.',
      });
    }
    expect(validarPilar({ pilar: 'Confianza', target_count: 2147483648 })).toEqual({
      ok: false,
      error: 'La meta de volumen no puede pasar de 2147483647.',
    });
  });
});

describe('el helper lee una fila de la base sin inventar valores', () => {
  const FILA = {
    id: 'p1',
    project_id: 'proj-1',
    pilar: '  Confianza  ',
    audiencia: '  ',
    funnel_stage: 'fondo',
    cadence: null,
    target_count: 8,
    notas: '  tres piezas al mes  ',
    created_at: '2026-12-09T10:00:00+00:00',
    updated_at: '2026-12-09T10:00:00+00:00',
  };

  it('deja el pilar recortado y los huecos en null', () => {
    expect(pilarDeFila(FILA)).toEqual({
      id: 'p1',
      project_id: 'proj-1',
      pilar: 'Confianza',
      audiencia: null,
      funnel_stage: 'fondo',
      cadence: null,
      target_count: 8,
      notas: 'tres piezas al mes',
      created_at: '2026-12-09T10:00:00+00:00',
      updated_at: '2026-12-09T10:00:00+00:00',
    });
  });

  it('una fila sin nombre de pilar no se pinta a medias', () => {
    // `pilar` es not null en la tabla, pero `'   '` también es not null. Antes
    // que enseñar una tarjeta sin título, no se enseña nada.
    expect(pilarDeFila({ ...FILA, pilar: '   ' })).toBeNull();
    expect(pilarDeFila(null)).toBeNull();
    expect(pilarDeFila(undefined)).toBeNull();
  });

  it('una meta que no es un entero en la base no se convierte en NaN', () => {
    expect(pilarDeFila({ ...FILA, target_count: 'ocho' })?.target_count).toBeNull();
    expect(pilarDeFila({ ...FILA, target_count: -2 })?.target_count).toBeNull();
  });

  it('lo que la pantalla muestra sale del helper, con el nombre de cada campo', () => {
    const pilares = [pilarDeFila(FILA)].filter((pilar): pilar is PilarEstrategia => pilar !== null);
    expect(pilaresEnPantalla(pilares)).toEqual([
      {
        id: 'p1',
        nombre: 'Confianza',
        paraQuien: null,
        etapa: 'fondo',
        cadencia: null,
        meta: 8,
        notas: 'tres piezas al mes',
      },
    ]);
  });

  it('sin filas, la pantalla dice «sin pilares cargados» y no una frase inventada', () => {
    expect(SIN_PILARES).toBe('sin pilares cargados');
    expect(pilaresEnPantalla([])).toEqual([]);
  });
});

describe('la lectura está en data.ts y no cambia la que ya existía', () => {
  it('hay un lector de pilares por cliente, con su manejo de error', () => {
    const fuente = leer('src/lib/data.ts');
    expect(fuente).toMatch(/export async function getPilaresEstrategia\(projectId: string\)/);
    expect(fuente).toMatch(/from\('rr_hub_strategy_pillars'\)/);
    expect(fuente).toMatch(/\.eq\('project_id', projectId\)/);
    // Una consulta que falla se ve como error, no como «este cliente no tiene
    // pilares»: es la misma regla que el resto de `data.ts`.
    expect(fuente).toMatch(/fallarSiHubo\(error, 'getPilaresEstrategia'\)/);
    expect(fuente).toMatch(/pilarDeFila\(/);
  });

  it('el lector no pide las columnas con nombre de la tabla nueva en getProject', () => {
    // `getProject` sigue trayendo la fila entera (`select('*')`). Si alguien
    // añadiera las columnas de pilares a un `select` con nombres, la app se
    // caería en Producción hasta que la migración esté aplicada.
    const fuente = leer('src/lib/data.ts');
    expect(fuente).toMatch(/export async function getProject\(slug: string\)/);
    expect(fuente).toMatch(/from\('rr_hub_projects'\)\s*\.select\('\*'\)/);
  });
});

// ---------------------------------------------------------------------------
// La escritura: un solo camino, con el guard de admin delante.
// ---------------------------------------------------------------------------

type Respuesta = { status: number; json: () => Promise<Record<string, unknown>> };

type Fila = Record<string, unknown>;

/**
 * Un cliente de Supabase de mentira, con la forma que la ruta usa: resolver el
 * cliente por slug y escribir una fila. Se registra lo que se intenta escribir
 * para poder comprobar que el `project_id` no viene del cuerpo.
 */
function clienteFalso(opciones: {
  proyecto?: { id: string } | null;
  errorProyecto?: { message: string } | null;
  errorEscritura?: { message: string; code?: string } | null;
  sinCliente?: boolean;
}) {
  const escrituras: Fila[] = [];
  const consultaProyecto = {
    select: () => consultaProyecto,
    eq: () => consultaProyecto,
    maybeSingle: async () => ({ data: opciones.proyecto ?? null, error: opciones.errorProyecto ?? null }),
  };
  const consultaPilares: Record<string, unknown> = {
    insert: (fila: Fila) => {
      escrituras.push(fila);
      return consultaPilares;
    },
    select: () => consultaPilares,
    maybeSingle: async () =>
      opciones.errorEscritura
        ? { data: null, error: opciones.errorEscritura }
        : { data: { id: 'pilar-nuevo', ...escrituras[escrituras.length - 1] }, error: null },
  };
  const cliente = {
    from: (tabla: string) => (tabla === 'rr_hub_projects' ? consultaProyecto : consultaPilares),
  };
  return { cliente, escrituras, sinCliente: opciones.sinCliente ?? false };
}

const VEREDICTOS = {
  sinSesion: { allowed: false, reason: 'no-session' },
  sinAdmin: { allowed: false, reason: 'not-admin' },
  sinSupabase: { allowed: false, reason: 'auth-disabled' },
  admin: { allowed: true, via: 'database', email: 'admin@ejemplo.com' },
} as const;

async function cargarRuta(
  veredicto: unknown,
  opciones: Parameters<typeof clienteFalso>[0] = { proyecto: { id: 'proj-1' } },
) {
  const falso = clienteFalso(opciones);
  vi.resetModules();
  vi.doMock('@/lib/admin-guard', () => ({ requireAdmin: async () => veredicto }));
  vi.doMock('@/lib/supabase/service', () => ({
    createServiceClient: async () => (falso.sinCliente ? null : (falso.cliente as never)),
  }));
  const modulo = await import('@/app/api/admin/estrategia/route');
  return { POST: modulo.POST as (peticion: Request) => Promise<Respuesta>, escrituras: falso.escrituras };
}

const peticion = (cuerpo: unknown) =>
  new Request('http://localhost/api/admin/estrategia', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });

const PILAR_VALIDO = {
  proyecto: 'wundeer',
  pilar: 'Confianza',
  audiencia: 'clientas nuevas',
  funnel_stage: 'fondo',
  cadence: 'mensual',
  target_count: '4',
  notas: '',
};

describe('la API de pilares solo escribe con guard de admin', () => {
  it('sin sesión responde 401 y no escribe nada', async () => {
    const { POST, escrituras } = await cargarRuta(VEREDICTOS.sinSesion);
    const respuesta = await POST(peticion(PILAR_VALIDO));
    expect(respuesta.status).toBe(401);
    expect(await respuesta.json()).toEqual({ error: 'No has entrado.' });
    expect(escrituras).toEqual([]);
  });

  it('con sesión pero sin rol admin responde 403 y no escribe nada', async () => {
    const { POST, escrituras } = await cargarRuta(VEREDICTOS.sinAdmin);
    const respuesta = await POST(peticion(PILAR_VALIDO));
    expect(respuesta.status).toBe(403);
    expect(await respuesta.json()).toEqual({ error: 'No eres administrador.' });
    expect(escrituras).toEqual([]);
  });

  it('sin base de datos responde 500 y no escribe nada', async () => {
    const { POST, escrituras } = await cargarRuta(VEREDICTOS.sinSupabase);
    const respuesta = await POST(peticion(PILAR_VALIDO));
    expect(respuesta.status).toBe(500);
    expect(escrituras).toEqual([]);
  });

  it('un pilar vacío es un 400 con el mensaje del helper, no un 500', async () => {
    const { POST, escrituras } = await cargarRuta(VEREDICTOS.admin);
    const respuesta = await POST(peticion({ ...PILAR_VALIDO, pilar: '   ' }));
    expect(respuesta.status).toBe(400);
    expect(await respuesta.json()).toEqual({ error: 'Falta el pilar.' });
    expect(escrituras).toEqual([]);
  });

  it('sin decir el cliente es un 400: no se adivina de quién es el pilar', async () => {
    const { POST, escrituras } = await cargarRuta(VEREDICTOS.admin);
    const respuesta = await POST(peticion({ ...PILAR_VALIDO, proyecto: undefined }));
    expect(respuesta.status).toBe(400);
    expect(escrituras).toEqual([]);
  });

  it('un cliente que no existe es un 404 y no se escribe en ninguna tabla', async () => {
    const { POST, escrituras } = await cargarRuta(VEREDICTOS.admin, { proyecto: null });
    const respuesta = await POST(peticion(PILAR_VALIDO));
    expect(respuesta.status).toBe(404);
    expect(await respuesta.json()).toEqual({ error: 'Ese cliente no existe.' });
    expect(escrituras).toEqual([]);
  });

  it('si la base rechaza la escritura, el 500 lo dice y no finge éxito', async () => {
    const { POST } = await cargarRuta(VEREDICTOS.admin, {
      proyecto: { id: 'proj-1' },
      errorEscritura: { message: 'permission denied for table rr_hub_strategy_pillars' },
    });
    const respuesta = await POST(peticion(PILAR_VALIDO));
    expect(respuesta.status).toBe(500);
    expect(await respuesta.json()).toEqual({ error: 'permission denied for table rr_hub_strategy_pillars' });
  });

  it('un pilar repetido en el mismo cliente es un 400 que se explica', async () => {
    const { POST } = await cargarRuta(VEREDICTOS.admin, {
      proyecto: { id: 'proj-1' },
      errorEscritura: { message: 'duplicate key value violates unique constraint', code: '23505' },
    });
    const respuesta = await POST(peticion(PILAR_VALIDO));
    expect(respuesta.status).toBe(400);
    expect(await respuesta.json()).toEqual({ error: 'Ese cliente ya tiene un pilar con ese nombre.' });
  });

  it('con guard y datos válidos guarda los campos normalizados y el cliente de la base', async () => {
    const { POST, escrituras } = await cargarRuta(VEREDICTOS.admin, { proyecto: { id: 'proj-1' } });
    const respuesta = await POST(peticion({ ...PILAR_VALIDO, project_id: 'otro-proyecto' }));
    expect(respuesta.status).toBe(201);
    expect(escrituras).toEqual([
      {
        project_id: 'proj-1',
        pilar: 'Confianza',
        audiencia: 'clientas nuevas',
        funnel_stage: 'fondo',
        cadence: 'mensual',
        target_count: 4,
        notas: null,
      },
    ]);
    expect(await respuesta.json()).toMatchObject({ pilar: { id: 'pilar-nuevo', project_id: 'proj-1' } });
  });

  it('no hay borrado todavía: la ruta no expone DELETE', async () => {
    const { POST } = await cargarRuta(VEREDICTOS.admin);
    expect(typeof POST).toBe('function');
    const fuente = codigo('src/app/api/admin/estrategia/route.ts');
    expect(fuente).not.toMatch(/export (async )?function (DELETE|PUT|PATCH)/);
  });
});

describe('el panel admin da de alta pilares con ese endpoint', () => {
  it('el panel admin ofrece el enlace al alta de pilares, con una etiqueta legible', () => {
    // Sin enlace, la pantalla existe y no la encuentra nadie: la única forma de
    // llegar era escribir la URL. Un `href` sin texto legible es lo mismo.
    const panel = leer('src/app/audit/admin/page.tsx');
    expect(panel).toContain("/audit/admin/estrategia");
    const enlace = panel.match(/<Link[^>]*href="\/audit\/admin\/estrategia"[\s\S]{0,200}?<\/Link>/);
    expect(enlace, 'falta el <Link> al alta de pilares').not.toBeNull();
    // La etiqueta se lee: no un icono, no un `<span>` vacío. Se mira el texto
    // entre las etiquetas, que es lo único que ve la persona.
    const etiqueta = (enlace?.[0] ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    expect(etiqueta.split(' ').length, etiqueta).toBeGreaterThanOrEqual(2);
    expect(etiqueta).toMatch(/[A-ZÁÉÍÓÚÑ]{3,}/);
  });

  it('la pantalla exige admin antes de leer los clientes', () => {
    const pagina = leer('src/app/audit/admin/estrategia/page.tsx');
    expect(pagina).toMatch(/requireAdmin\(\)/);
    expect(pagina).toMatch(/!admin\.allowed[\s\S]{0,40}notFound\(\)/);
    expect(pagina.indexOf('requireAdmin()')).toBeLessThan(pagina.indexOf('getAuditProjects()'));
  });

  it('el formulario manda los siete campos a la API y no escribe en la base', () => {
    const formulario = codigo('src/components/estrategia-admin.tsx');
    expect(formulario).toContain("fetch('/api/admin/estrategia'");
    expect(formulario).toMatch(/method: 'POST'/);
    expect(formulario).toMatch(/credentials: 'same-origin'/);
    for (const campo of ['proyecto', 'pilar', 'audiencia', 'funnel_stage', 'cadence', 'target_count', 'notas']) {
      expect(formulario, campo).toContain(`name="${campo}"`);
    }
    // La escritura ocurre en el Route Handler, nunca en un componente.
    expect(formulario).not.toMatch(/\.from\('rr_hub_strategy_pillars'\)/);
  });

  it('el formulario enseña el error del servidor tal cual', () => {
    const formulario = leer('src/components/estrategia-admin.tsx');
    expect(formulario).toMatch(/error/);
    expect(formulario).toMatch(/data-testid="estrategia-admin-error"/);
  });
});

describe('el mapa del cliente enseña los pilares guardados o dice que no hay', () => {
  it('la página lee los pilares del cliente y se los pasa al mapa', () => {
    const pagina = leer('src/app/[projectSlug]/estrategia/page.tsx');
    expect(pagina).toMatch(/getPilaresEstrategia\(project\.id\)/);
    expect(pagina).toMatch(/pilares=\{/);
  });

  it('sin filas, la pantalla dice literalmente «sin pilares cargados»', () => {
    const componente = codigo('src/components/estrategia-map.tsx');
    expect(componente).toContain('SIN_PILARES');
    // El vacío se decide sobre las filas, no sobre texto de relleno: si el
    // cliente no tiene pilares, se dice y no se dibuja un diagrama vacío.
    expect(componente).toMatch(/\b(pilares|filasPilar)\.length === 0/);
  });

  it('con filas, pinta lo que hay en la base y no una estrategia generada', () => {
    const componente = leer('src/components/estrategia-map.tsx');
    expect(componente).toMatch(/pilaresEnPantalla\(/);
    expect(componente).toMatch(/pilar\.nombre/);
    expect(componente).not.toMatch(/generad[oa] por|sugerencia del asistente/i);
  });

  it('la separación PROCESO / RENDIMIENTO se mantiene', () => {
    // Lo que agrega esta fase son datos escritos por personas; los KPIs de
    // rendimiento siguen sin pintarse porque ninguna tabla los registra.
    const componente = leer('src/components/estrategia-map.tsx');
    expect(componente).toContain('PROCESO, NO RENDIMIENTO');
  });
});
