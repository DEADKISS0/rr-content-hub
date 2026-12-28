import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

/**
 * Contrato de catálogo de T1 (S2/S4): solo tres clientes activos y nada fuera
 * del catálogo se abre por URL directa, página, auditoría, roadmap o API.
 *
 * Los tests ejecutan las funciones y rutas con dobles de la cookie y de la
 * base; no dependen de la red ni de filas reales de producción.
 */

vi.hoisted(() => {
  process.env.HUB_SECRET ||= 'secreto-de-pruebas-con-mas-de-32-caracteres';
  process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'clave-de-pruebas';
  process.env.NEXT_PUBLIC_SUPABASE_URL ||= 'http://localhost:54321';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= 'clave-anonima-de-pruebas';
  process.env.RR_HUB_AUTOMATION_TOKEN ||= 'token-de-pruebas';
  process.env.SUPER_ADMIN_EMAILS ||= 'direccion@equipo.co';
  delete process.env.HUB_CATALOGO_VISIBLE;
});

vi.mock('@/lib/quien-es', () => ({ quienEs: vi.fn() }));
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }));
vi.mock('@/lib/admin-guard', () => ({ requireAdmin: vi.fn() }));
vi.mock('@/lib/project-guard', () => ({ rolEnProyecto: vi.fn() }));
vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn() }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
}));
vi.mock('next/link', () => ({ default: () => null }));
vi.mock('@/components/roadmap-view', () => ({ RoadmapView: () => null }));
vi.mock('@/components/new-idea-form', () => ({ NewIdeaForm: () => null }));
vi.mock('@/lib/ad-library-server', () => ({
  listarAnuncios: vi.fn(async () => []),
  anunciosEnUso: vi.fn(async () => new Map<string, number>()),
}));
vi.mock('../app/api/_lib/rate-limit-db', () => ({
  checkDbLimit: vi.fn(async () => true),
  recordDbFailure: vi.fn(async () => {}),
  recordDbSuccess: vi.fn(async () => {}),
  retryAfterDb: vi.fn(async () => 0),
}));

const ACTIVOS = ['c2ls', 'mas-marcas', 'pesquera-oro-del-mar'] as const;

type Fila = Record<string, unknown>;

type OpcionesServicio = {
  tablas?: Record<string, Fila[]>;
  rpc?: (
    nombre: string,
    args?: Record<string, unknown>,
  ) => { data: unknown; error: { message: string; code?: string } | null };
  escrituras?: Array<{ tabla: string; modo: string; datos?: unknown }>;
};

/**
 * Un PostgREST de mentira que sí aplica los filtros que pide el código. Así el
 * test mide lo que la ruta consulta de verdad y no confía en una tabla inventada.
 */
function servicioFalso({ tablas = {}, rpc, escrituras = [] }: OpcionesServicio = {}) {
  const consultas: string[] = [];
  const from = (tabla: string) => {
    consultas.push(tabla);
    const filtros: Array<{ tipo: string; col: string; valor: unknown }> = [];
    let modo = 'select';
    let datosEscritura: unknown;

    const resolver = () => {
      if (modo !== 'select') {
        escrituras.push({ tabla, modo, datos: datosEscritura });
        return { data: null, error: null };
      }
      let filas = [...(tablas[tabla] ?? [])];
      for (const filtro of filtros) {
        if (filtro.tipo === 'eq') {
          filas = filas.filter((fila) => fila[filtro.col] === filtro.valor);
        } else if (filtro.tipo === 'ilike') {
          filas = filas.filter(
            (fila) =>
              String(fila[filtro.col] ?? '').toLowerCase() ===
              String(filtro.valor ?? '').toLowerCase(),
          );
        } else if (filtro.tipo === 'in') {
          filas = filas.filter((fila) => (filtro.valor as unknown[]).includes(fila[filtro.col]));
        } else if (filtro.tipo === 'is') {
          filas = filas.filter((fila) =>
            filtro.valor === null ? fila[filtro.col] == null : fila[filtro.col] === filtro.valor,
          );
        } else if (filtro.tipo === 'not') {
          filas = filas.filter((fila) =>
            filtro.valor === null ? fila[filtro.col] != null : fila[filtro.col] !== filtro.valor,
          );
        }
      }
      return { data: filas, error: null };
    };

    const primera = (resultado: { data: unknown; error: unknown }) => {
      const data = Array.isArray(resultado.data)
        ? resultado.data[0] ?? null
        : resultado.data;
      return { data, error: resultado.error };
    };

    const cadena = {
      select: () => cadena,
      eq: (col: string, valor: unknown) => {
        filtros.push({ tipo: 'eq', col, valor });
        return cadena;
      },
      ilike: (col: string, valor: unknown) => {
        filtros.push({ tipo: 'ilike', col, valor });
        return cadena;
      },
      in: (col: string, valor: unknown[]) => {
        filtros.push({ tipo: 'in', col, valor });
        return cadena;
      },
      is: (col: string, valor: unknown) => {
        filtros.push({ tipo: 'is', col, valor });
        return cadena;
      },
      not: (col: string, _operador: string, valor: unknown) => {
        filtros.push({ tipo: 'not', col, valor });
        return cadena;
      },
      order: () => cadena,
      limit: () => cadena,
      update: (datos: unknown) => {
        modo = 'update';
        datosEscritura = datos;
        return cadena;
      },
      insert: (datos: unknown) => {
        modo = 'insert';
        datosEscritura = datos;
        return cadena;
      },
      upsert: (datos: unknown) => {
        modo = 'upsert';
        datosEscritura = datos;
        return cadena;
      },
      delete: () => {
        modo = 'delete';
        return cadena;
      },
      maybeSingle: async () => primera(resolver()),
      single: async () => primera(resolver()),
      then: (
        listo: (valor: unknown) => unknown,
        fallo?: (error: unknown) => unknown,
      ) => Promise.resolve(resolver()).then(listo, fallo),
    };
    return cadena;
  };

  const cliente = {
    from,
    rpc: async (nombre: string, args?: Record<string, unknown>) =>
      rpc ? rpc(nombre, args) : { data: null, error: null },
  };

  return { cliente: cliente as never, consultas, escrituras };
}

const PROYECTOS = [
  { id: 'proj-w', slug: 'wundeer', name: 'WUNDEER', client_name: 'WUNDEER' },
  { id: 'proj-c2ls', slug: 'c2ls', name: 'C2LS', client_name: 'C2LS' },
  { id: 'proj-mas', slug: 'mas-marcas', name: 'MÁS MARCAS', client_name: 'MÁS MARCAS' },
  {
    id: 'proj-pesquera',
    slug: 'pesquera-oro-del-mar',
    name: 'PESQUERA ORO DEL MAR',
    client_name: 'PESQUERA ORO DEL MAR',
  },
];

const PERFIL = { id: 'p-maria', email: 'maria@equipo.co', full_name: 'María Pérez' };

beforeEach(() => {
  delete process.env.HUB_CATALOGO_VISIBLE;
  vi.resetModules();
});

afterEach(() => {
  delete process.env.HUB_CATALOGO_VISIBLE;
  vi.resetModules();
});

describe('catálogo exacto de tres clientes activos', () => {
  it('por defecto solo incluye C2LS, MÁS MARCAS y PESQUERA ORO DEL MAR', async () => {
    const { CATALOGO_CLIENTES_ACTIVOS, clientesDelCatalogo, catalogoIncluye } =
      await import('./config');

    expect([...CATALOGO_CLIENTES_ACTIVOS]).toEqual([...ACTIVOS]);
    expect([...clientesDelCatalogo()]).toEqual([...ACTIVOS]);
    for (const slug of ACTIVOS) {
      expect(catalogoIncluye(slug), slug).toBe(true);
    }
    expect(catalogoIncluye(' C2LS ')).toBe(true);
    for (const oculto of ['wundeer', 'candilejas', 'satiro', 'boga', 'rr-aliados', '', 'inventado']) {
      expect(catalogoIncluye(oculto), oculto).toBe(false);
    }
  });

  it('un entorno explícito reemplaza el catálogo, y vacío no abre todo', async () => {
    process.env.HUB_CATALOGO_VISIBLE = 'wundeer, candilejas';
    vi.resetModules();
    const conOverride = await import('./config');
    expect([...conOverride.clientesDelCatalogo()]).toEqual(['wundeer', 'candilejas']);
    expect(conOverride.catalogoIncluye('wundeer')).toBe(true);
    expect(conOverride.catalogoIncluye('c2ls')).toBe(false);

    process.env.HUB_CATALOGO_VISIBLE = '  ,  ';
    vi.resetModules();
    const vacio = await import('./config');
    expect([...vacio.clientesDelCatalogo()]).toEqual([...ACTIVOS]);
  });
});

describe('los guards de catálogo no dejan abrir clientes ocultos', () => {
  it('getProject rechaza wundeer con o sin sesión y conserva un cliente activo', async () => {
    const { createServiceClient } = await import('@/lib/supabase/service');
    const { quienEs } = await import('@/lib/quien-es');
    const data = await import('./data');
    const falso = servicioFalso({ tablas: { rr_hub_projects: PROYECTOS } });
    vi.mocked(createServiceClient).mockResolvedValue(falso.cliente);
    vi.mocked(quienEs).mockResolvedValue(null);

    const oculto = await data.getProject('wundeer');
    expect(oculto.project).toBeNull();
    expect(oculto.access).toBeNull();

    vi.mocked(quienEs).mockResolvedValue({
      email: 'maria@equipo.co',
      nombre: 'María Pérez',
      proyecto: 'c2ls',
    });
    const ocultoConSesion = await data.getProject('wundeer');
    expect(ocultoConSesion.project).toBeNull();

    vi.mocked(quienEs).mockResolvedValue(null);
    const activo = await data.getProject('c2ls');
    expect(activo.project?.slug).toBe('c2ls');
    expect(activo.access).toBeNull();
  });

  it('getAuditProject rechaza wundeer y conserva la auditoría de un cliente activo', async () => {
    const { createServiceClient } = await import('@/lib/supabase/service');
    const { quienEs } = await import('@/lib/quien-es');
    const data = await import('./data');
    const falso = servicioFalso({
      tablas: {
        rr_hub_projects: PROYECTOS.map((p) => ({ ...p, public_audit: true, description: null, brand_primary_color: null })),
      },
    });
    vi.mocked(createServiceClient).mockResolvedValue(falso.cliente);
    vi.mocked(quienEs).mockResolvedValue(null);

    expect(await data.getAuditProject('wundeer')).toBeNull();
    expect((await data.getAuditProject('c2ls'))?.slug).toBe('c2ls');
  });

  it('la puerta no ofrece clientes fuera del catálogo', async () => {
    const { createServiceClient } = await import('@/lib/supabase/service');
    const { getClientesParaLaPuerta } = await import('./puerta');
    const falso = servicioFalso({
      tablas: {
        rr_hub_projects: [
          { ...PROYECTOS[0], access_code: '1111', brand_primary_color: null },
          { ...PROYECTOS[1], access_code: '3333', brand_primary_color: null },
        ],
      },
    });
    vi.mocked(createServiceClient).mockResolvedValue(falso.cliente);

    const puerta = await getClientesParaLaPuerta();
    expect(puerta.map((cliente) => cliente.slug)).toEqual(['c2ls']);
  });

  it('roadmap oculta un cliente fuera del catálogo antes de buscar su plan', async () => {
    const { default: RoadmapPage } = await import('../app/[projectSlug]/roadmap/page');

    await expect(
      RoadmapPage({ params: Promise.resolve({ projectSlug: 'wundeer' }) }),
    ).rejects.toThrow('NEXT_NOT_FOUND');

    const activo = await RoadmapPage({ params: Promise.resolve({ projectSlug: 'c2ls' }) });
    expect(activo).toBeTruthy();
  });

  it('nueva idea oculta un cliente fuera del catálogo sin consultar anuncios', async () => {
    const { createServiceClient } = await import('@/lib/supabase/service');
    const { listarAnuncios } = await import('@/lib/ad-library-server');
    const falso = servicioFalso({ tablas: { rr_hub_projects: PROYECTOS } });
    vi.mocked(createServiceClient).mockResolvedValue(falso.cliente);

    const { default: NewIdea } = await import('../app/[projectSlug]/ideas/nueva/page');
    await expect(
      NewIdea({ params: Promise.resolve({ projectSlug: 'wundeer' }) }),
    ).rejects.toThrow('NEXT_NOT_FOUND');
    expect(vi.mocked(listarAnuncios)).not.toHaveBeenCalled();
  });

  it('entrar rechaza un código de cliente oculto con el 401 de siempre', async () => {
    const { createServiceClient } = await import('@/lib/supabase/service');
    const { recordDbFailure } = await import('../app/api/_lib/rate-limit-db');
    const falso = servicioFalso({
      tablas: { rr_hub_projects: [{ slug: 'wundeer', name: 'WUNDEER' }] },
      rpc: (nombre) => {
        if (nombre === 'rr_hub_cliente_por_codigo') return { data: 'wundeer', error: null };
        if (nombre === 'rr_hub_equipo_del_cliente') {
          return { data: [{ nombre: 'Alguien', correo: 'alguien@equipo.co' }], error: null };
        }
        return { data: null, error: null };
      },
    });
    vi.mocked(createServiceClient).mockResolvedValue(falso.cliente);

    const { POST } = await import('../app/api/entrar/route');
    const respuesta = await POST(
      new Request('http://localhost/api/entrar', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ codigo: '1111' }),
      }),
    );

    expect(respuesta.status).toBe(401);
    expect(await respuesta.json()).toEqual({ error: 'Ese código no abre ningún cliente.' });
    expect(vi.mocked(recordDbFailure)).toHaveBeenCalled();
  });

  it('equipo rechaza un cliente oculto con 404', async () => {
    const { createServiceClient } = await import('@/lib/supabase/service');
    const { quienEs } = await import('@/lib/quien-es');
    const falso = servicioFalso({
      tablas: {
        rr_hub_projects: [{ id: 'proj-w', slug: 'wundeer' }],
        rr_hub_profiles: [{ ...PERFIL, is_team_member: true, is_active: true }],
      },
    });
    vi.mocked(createServiceClient).mockResolvedValue(falso.cliente);
    vi.mocked(quienEs).mockResolvedValue(null);

    const { GET } = await import('../app/api/workspace/equipo/route');
    const respuesta = await GET(
      new Request('http://localhost/api/workspace/equipo?proyecto=wundeer'),
    );

    expect(respuesta.status).toBe(404);
    expect(await respuesta.json()).toEqual({ error: 'Ese cliente no existe.' });
  });

  it('votos rechaza un cliente oculto con 404', async () => {
    const { createServiceClient } = await import('@/lib/supabase/service');
    const falso = servicioFalso({
      tablas: {
        rr_hub_projects: [{ id: 'proj-w', slug: 'wundeer' }],
        rr_hub_ideas: [{ id: 'idea-w', project_id: 'proj-w', status: 'voting' }],
      },
    });
    vi.mocked(createServiceClient).mockResolvedValue(falso.cliente);

    const { GET } = await import('../app/api/workspace/votos/route');
    const respuesta = await GET(
      new Request('http://localhost/api/workspace/votos?proyecto=wundeer'),
    );

    expect(respuesta.status).toBe(404);
    expect(await respuesta.json()).toEqual({ error: 'Ese cliente no existe.' });
  });

  it('pieza rechaza una idea de un cliente oculto aunque no haya sesión', async () => {
    const { createServiceClient } = await import('@/lib/supabase/service');
    const { quienEs } = await import('@/lib/quien-es');
    const falso = servicioFalso({
      tablas: {
        rr_hub_projects: [{ id: 'proj-w', slug: 'wundeer' }],
        rr_hub_ideas: [{ id: 'idea-w', project_id: 'proj-w', projects: { slug: 'wundeer' } }],
      },
    });
    vi.mocked(createServiceClient).mockResolvedValue(falso.cliente);
    vi.mocked(quienEs).mockResolvedValue(null);

    const { GET } = await import('../app/api/workspace/pieza/route');
    const respuesta = await GET(
      new NextRequest('http://localhost/api/workspace/pieza?ideaId=idea-w'),
    );

    expect(respuesta.status).toBe(404);
    expect(await respuesta.json()).toEqual({ error: 'Esa pieza no existe.' });
  });

  it('las acciones de workspace por slug rechazan un cliente oculto con 404', async () => {
    const { createClient } = await import('@supabase/supabase-js');
    const { quienEs } = await import('@/lib/quien-es');
    const { rolEnProyecto } = await import('@/lib/project-guard');
    const falso = servicioFalso({
      tablas: {
        rr_hub_profiles: [PERFIL],
        rr_hub_projects: [{ id: 'proj-w', slug: 'wundeer' }],
        rr_hub_access: [],
        rr_hub_ideas: [],
      },
    });
    vi.mocked(createClient).mockReturnValue(falso.cliente as never);
    vi.mocked(quienEs).mockResolvedValue({
      email: PERFIL.email,
      nombre: PERFIL.full_name,
      proyecto: 'c2ls',
    });
    vi.mocked(rolEnProyecto).mockResolvedValue({
      rol: 'owner',
      email: PERFIL.email,
      puedeEscribir: true,
      puedeAprobar: true,
      via: 'session',
    });

    const { POST } = await import('../app/api/workspace/[action]/route');
    const casos: Array<[string, Record<string, unknown>]> = [
      ['mi-rol', { projectSlug: 'wundeer' }],
      ['roster', { projectSlug: 'wundeer' }],
      [
        'create-idea',
        {
          projectSlug: 'wundeer',
          title: 'Una idea',
          description: 'Descripción',
          objective: 'Objetivo',
          contentType: 'organic',
          category: 'Producto',
          referenceUrls: ['https://example.com/referencia'],
        },
      ],
    ];

    for (const [accion, cuerpo] of casos) {
      const respuesta = await POST(
        new NextRequest(`http://localhost/api/workspace/${accion}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(cuerpo),
        }),
      );
      if (!respuesta) throw new Error(`${accion} no devolvió respuesta`);
      expect(respuesta.status, accion).toBe(404);
      expect(await respuesta.json(), accion).toEqual({ error: 'Ese proyecto no existe.' });
    }
  });

  it('las acciones de workspace por idea rechazan una idea de un cliente oculto', async () => {
    const { createClient } = await import('@supabase/supabase-js');
    const { quienEs } = await import('@/lib/quien-es');
    const { rolEnProyecto } = await import('@/lib/project-guard');
    const falso = servicioFalso({
      tablas: {
        rr_hub_profiles: [PERFIL],
        rr_hub_projects: [{ id: 'proj-w', slug: 'wundeer' }],
        rr_hub_ideas: [
          {
            id: 'idea-w',
            project_id: 'proj-w',
            status: 'draft',
            project: { id: 'proj-w' },
          },
        ],
      },
    });
    vi.mocked(createClient).mockReturnValue(falso.cliente as never);
    vi.mocked(quienEs).mockResolvedValue({
      email: PERFIL.email,
      nombre: PERFIL.full_name,
      proyecto: 'c2ls',
    });
    vi.mocked(rolEnProyecto).mockResolvedValue({
      rol: 'owner',
      email: PERFIL.email,
      puedeEscribir: true,
      puedeAprobar: true,
      via: 'session',
    });

    const { POST } = await import('../app/api/workspace/[action]/route');
    const respuesta = await POST(
      new NextRequest('http://localhost/api/workspace/transition', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ideaId: 'idea-w',
          fromStatus: 'draft',
          toStatus: 'internal_review',
        }),
      }),
    );

    if (!respuesta) throw new Error('transition no devolvió respuesta');
    expect(respuesta.status).toBe(403);
    expect(await respuesta.json()).toEqual({
      error: 'No se pudo comprobar tu acceso a esa operacion.',
    });
  });

  it('admin estrategia rechaza un cliente oculto con 404 y no escribe', async () => {
    const { createServiceClient } = await import('@/lib/supabase/service');
    const { requireAdmin } = await import('@/lib/admin-guard');
    const escrituras: Array<{ tabla: string; modo: string; datos?: unknown }> = [];
    const falso = servicioFalso({
      tablas: {
        rr_hub_projects: [{ id: 'proj-w', slug: 'wundeer' }],
      },
      escrituras,
    });
    vi.mocked(createServiceClient).mockResolvedValue(falso.cliente);
    vi.mocked(requireAdmin).mockResolvedValue({
      allowed: true,
      via: 'database',
      email: 'admin@equipo.co',
    });

    const { POST } = await import('../app/api/admin/estrategia/route');
    const respuesta = await POST(
      new Request('http://localhost/api/admin/estrategia', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          proyecto: 'wundeer',
          pilar: 'Confianza',
          audiencia: 'clientas nuevas',
          funnel_stage: 'fondo',
          cadence: 'mensual',
          target_count: '4',
          notas: '',
        }),
      }),
    );

    expect(respuesta.status).toBe(404);
    expect(await respuesta.json()).toEqual({ error: 'Ese cliente no existe.' });
    expect(escrituras).toEqual([]);
  });
});
