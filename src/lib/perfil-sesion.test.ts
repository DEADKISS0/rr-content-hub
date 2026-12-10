import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { leerSesion } from './hub-session';
import {
  MENSAJE_PROYECTO_INEXISTENTE,
  MENSAJE_SIN_PERFIL,
  sesionDePerfilPedido,
  type Consultas,
  type FilaDePerfil,
} from './perfil-sesion';
import {
  RUTA_PERFIL_SESION,
  asegurarSesionDePerfil,
  olvidarSesionDePerfil,
  slugDeLaRuta,
} from './perfil-votante';
import { olvidarCachePerfil, perfilElegido, guardarPerfil } from './perfil-votante';
import { createIdea, postWorkspaceAction } from './workspace-client';
import { salir } from './hub-client';
import { esPublica } from './public-rutas';
import { quienEs } from '@/lib/quien-es';
import { createServiceClient } from '@/lib/supabase/service';
import { GET as equipoGET } from '@/app/api/workspace/equipo/route';

// Las dos dependencias del endpoint del equipo: la sesión y la base. Se sustituyen
// para poder medir la RESPUESTA de la ruta, no el texto de su código.
vi.mock('@/lib/quien-es', () => ({ quienEs: vi.fn() }));
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }));

/**
 * Elegir un perfil real del equipo tiene que ABRIR la sesión, no solo recordarla.
 *
 * MEDIDO 2026-10-04 (L6 del pedido): el perfil vive en `localStorage`, la API
 * exige la cookie firmada, y nadie las unía. El selector decía «ANDRÉS …» y el
 * servidor contestaba «No se pudo comprobar tu acceso a esa operacion.» — o sea
 * que votar y crear pieza estaban rotos para el equipo entero.
 *
 * Estos tests fijan las dos mitades del puente:
 *
 * 1. El servidor compone la cookie con lo que dice `rr_hub_profiles`, nunca con
 *    el correo que el navegador escribió. Un correo que no se puede verificar
 *    recibe UN solo error, el mismo para todos, y sin cookie.
 * 2. El navegador pide esa cookie una vez por par (email, proyecto) y los
 *    transportes esperan a que exista antes de mutar.
 */

// Antes de los imports (`vi.hoisted` corre primero): `hub-config` parsea el
// entorno al cargarse y, sin las variables, escribe un error por cada una. Aquí
// no hacen falta de verdad —esta regla no habla con Supabase—, así que se rellenan
// para que la salida del test diga solo lo que el test mide.
vi.hoisted(() => {
  process.env.HUB_SECRET ||= 'secreto-de-pruebas-con-mas-de-32-caracteres';
  process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'clave-de-pruebas';
  process.env.NEXT_PUBLIC_SUPABASE_URL ||= 'http://localhost:54321';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= 'clave-anonima-de-pruebas';
  process.env.RR_HUB_AUTOMATION_TOKEN ||= 'token-de-pruebas';
});

const PERFIL_DEL_EQUIPO: FilaDePerfil = {
  email: 'maria@equipo.co',
  full_name: 'María Pérez',
  is_active: true,
  is_team_member: true,
};

/** Las dos lecturas que la regla necesita, con espías para ver qué pidió. */
function espia(
  perfil: FilaDePerfil | null,
  proyecto: string | null = 'wundeer',
): { consultas: Consultas; buscarPerfil: ReturnType<typeof vi.fn>; buscarProyecto: ReturnType<typeof vi.fn> } {
  const buscarPerfil = vi.fn(async () => perfil);
  const buscarProyecto = vi.fn(async () => proyecto);
  return { consultas: { buscarPerfil, buscarProyecto }, buscarPerfil, buscarProyecto };
}

/** Una `Response` de mentira: solo lo que estas rutas leen. */
function respuesta(datos: unknown, ok = true, status = 200): Response {
  return { ok, status, json: async () => datos } as unknown as Response;
}

const esperarTurno = () => new Promise((listo) => setTimeout(listo, 0));

describe('la regla que abre la sesión de un perfil', () => {
  it('el correo escrito es solo la llave: la identidad sale de la fila de la base', async () => {
    // La petición llega con espacios y mayúsculas, y la fila de `rr_hub_profiles`
    // puede tener el correo canónico. Lo que va firmado en la cookie es el de la
    // BASE: aceptar el del cuerpo sería aceptar un correo escrito a mano como
    // identidad, que es exactamente lo que S2 prohíbe.
    const { consultas, buscarPerfil } = espia(PERFIL_DEL_EQUIPO);
    const resultado = await sesionDePerfilPedido(
      { email: '  Maria@Equipo.CO ', proyecto: 'wundeer' },
      consultas,
    );

    expect(buscarPerfil).toHaveBeenCalledWith('maria@equipo.co');
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(leerSesion(resultado.sesion.valor)?.email).toBe('maria@equipo.co');
  });

  it('si la fila dice otro correo, manda la fila', async () => {
    // El caso raro —dos filas que se parecen— no puede resolver a favor de quien
    // escribe el cuerpo. La sesión se firma con lo que devolvió la base.
    const { consultas } = espia({ ...PERFIL_DEL_EQUIPO, email: 'maria.perez@equipo.co' });
    const resultado = await sesionDePerfilPedido(
      { email: 'maria@equipo.co', proyecto: 'wundeer' },
      consultas,
    );

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(leerSesion(resultado.sesion.valor)?.email).toBe('maria.perez@equipo.co');
  });

  it('la cookie lleva el nombre, el proyecto y la vigencia que ya usa la puerta', async () => {
    const { consultas } = espia(PERFIL_DEL_EQUIPO, 'wundeer');
    const resultado = await sesionDePerfilPedido(
      { email: 'maria@equipo.co', proyecto: 'wundeer' },
      consultas,
    );

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    const sesion = leerSesion(resultado.sesion.valor);
    expect(sesion?.nombre).toBe('María Pérez');
    expect(sesion?.proyecto).toBe('wundeer');
    // 30 días: lo mismo que `crearSesion` y que `/api/entrar`. Si esta ruta
    // emitiera una sesión más corta, votar caducaría antes de la reunión.
    expect(resultado.sesion.maxAge).toBe(30 * 24 * 60 * 60);
  });

  it('un correo que no está en la base recibe el error genérico y ninguna cookie', async () => {
    const { consultas } = espia(null);
    const resultado = await sesionDePerfilPedido({ email: 'nadie@equipo.co', proyecto: 'wundeer' }, consultas);

    expect(resultado).toEqual({ ok: false, status: 403, error: MENSAJE_SIN_PERFIL });
  });

  it('un perfil inactivo recibe EL MISMO error que uno inexistente', async () => {
    // Distinguirlos convierte esta ruta en un buscador de quién existe en la
    // base. El texto y el estado tienen que ser idénticos, no parecidos.
    const inexistente = await sesionDePerfilPedido(
      { email: 'nadie@equipo.co', proyecto: 'wundeer' },
      espia(null).consultas,
    );
    const inactivo = await sesionDePerfilPedido(
      { email: 'maria@equipo.co', proyecto: 'wundeer' },
      espia({ ...PERFIL_DEL_EQUIPO, is_active: false }).consultas,
    );

    expect(inactivo).toEqual(inexistente);
  });

  it('un perfil activo que no es del equipo tampoco abre sesión', async () => {
    const resultado = await sesionDePerfilPedido(
      { email: 'cliente@estudio.co', proyecto: 'wundeer' },
      espia({ ...PERFIL_DEL_EQUIPO, email: 'cliente@estudio.co', is_team_member: false }).consultas,
    );

    expect(resultado).toEqual({ ok: false, status: 403, error: MENSAJE_SIN_PERFIL });
  });

  it('un super-admin abre sesión aunque su fila no diga is_team_member', async () => {
    // La lista de emergencia es la misma variable que ya usan el guard y el
    // admin (`esSuperAdmin`). No es un permiso nuevo: es el techo que existe.
    vi.resetModules();
    process.env.SUPER_ADMIN_EMAILS = 'jefe@equipo.co';
    try {
      const fresco = await import('./perfil-sesion');
      const resultado = await fresco.sesionDePerfilPedido(
        { email: 'jefe@equipo.co', proyecto: 'wundeer' },
        espia({ ...PERFIL_DEL_EQUIPO, email: 'jefe@equipo.co', is_team_member: false }).consultas,
      );

      expect(resultado.ok).toBe(true);
      if (!resultado.ok) return;
      expect(leerSesion(resultado.sesion.valor)?.email).toBe('jefe@equipo.co');
    } finally {
      delete process.env.SUPER_ADMIN_EMAILS;
      vi.resetModules();
    }
  });

  it('un proyecto que no existe en la base no abre sesión', async () => {
    const { consultas } = espia(PERFIL_DEL_EQUIPO, null);
    const resultado = await sesionDePerfilPedido({ email: 'maria@equipo.co', proyecto: 'inventado' }, consultas);

    expect(resultado).toEqual({ ok: false, status: 400, error: MENSAJE_PROYECTO_INEXISTENTE });
  });

  it('un proyecto fuera del catálogo se rechaza SIN preguntar a la base', async () => {
    vi.resetModules();
    process.env.HUB_CATALOGO_VISIBLE = 'wundeer';
    try {
      const fresco = await import('./perfil-sesion');
      const { consultas, buscarProyecto } = espia(PERFIL_DEL_EQUIPO);
      const resultado = await fresco.sesionDePerfilPedido(
        { email: 'maria@equipo.co', proyecto: 'boga' },
        consultas,
      );

      expect(resultado).toEqual({ ok: false, status: 400, error: MENSAJE_PROYECTO_INEXISTENTE });
      expect(buscarProyecto).not.toHaveBeenCalled();
    } finally {
      delete process.env.HUB_CATALOGO_VISIBLE;
      vi.resetModules();
    }
  });

  it('la ruta nueva llega sin sesión: el proxy no puede cerrarla', () => {
    // Si algún día `/api/perfil-sesion` entrara en la lista de rutas cerradas,
    // pedir la cookie exigiría la cookie que todavía no existe.
    expect(esPublica(RUTA_PERFIL_SESION)).toBe(true);
  });
});

type AlmacenFalso = { memoria: Map<string, string>; fetchFalso: ReturnType<typeof vi.fn> };

/**
 * Un navegador mínimo: `localStorage`, `location` y el `fetch` espiado.
 *
 * Los dos módulos que se prueban aquí leen el navegador de verdad
 * (`window.localStorage`, `window.location`, `fetch`), así que el doble es el
 * entorno, no el módulo.
 */
function montarNavegador(pathname = '/wundeer/tablero'): AlmacenFalso {
  const memoria = new Map<string, string>();
  const localStorage = {
    getItem: (k: string) => memoria.get(k) ?? null,
    setItem: (k: string, v: string) => { memoria.set(k, v); },
    removeItem: (k: string) => { memoria.delete(k); },
    clear: () => memoria.clear(),
    key: (i: number) => [...memoria.keys()][i] ?? null,
    get length() { return memoria.size; },
  };
  const fetchFalso = vi.fn(async () => respuesta({ ok: true }));
  const oyentes = new Map<string, Set<(e: unknown) => void>>();

  (globalThis as unknown as { window: unknown }).window = {
    localStorage: localStorage as Storage,
    location: { pathname },
    dispatchEvent: (e: { type: string }) => {
      for (const fn of oyentes.get(e.type) ?? []) fn(e);
      return true;
    },
    addEventListener: (tipo: string, fn: (e: unknown) => void) => {
      if (!oyentes.has(tipo)) oyentes.set(tipo, new Set());
      oyentes.get(tipo)!.add(fn);
    },
    removeEventListener: (tipo: string, fn: (e: unknown) => void) => {
      oyentes.get(tipo)?.delete(fn);
    },
  };
  (globalThis as unknown as { fetch: unknown }).fetch = fetchFalso;
  return { memoria, fetchFalso };
}

/** Elige el perfil como lo hace el selector: escribiendo la clave real. */
function elegir(perfil: { email: string; nombre: string } | null): void {
  olvidarCachePerfil();
  if (perfil) window.localStorage.setItem('rr_perfil_votante', JSON.stringify(perfil));
  else window.localStorage.removeItem('rr_perfil_votante');
  olvidarCachePerfil();
}

describe('el navegador pide la cookie y los transportes la esperan', () => {
  let navegador: AlmacenFalso;

  beforeEach(() => {
    navegador = montarNavegador();
    olvidarCachePerfil();
    olvidarSesionDePerfil();
  });

  afterEach(() => {
    delete (globalThis as unknown as { window?: unknown }).window;
    vi.restoreAllMocks();
  });

  it('llama UNA sola vez por par (email, proyecto), también en paralelo', async () => {
    elegir({ email: 'maria@equipo.co', nombre: 'María Pérez' });

    await Promise.all([asegurarSesionDePerfil(), asegurarSesionDePerfil()]);
    await asegurarSesionDePerfil();

    expect(navegador.fetchFalso).toHaveBeenCalledTimes(1);
    const [url, opciones] = navegador.fetchFalso.mock.calls[0];
    expect(url).toBe(RUTA_PERFIL_SESION);
    expect(JSON.parse(String(opciones.body))).toEqual({ email: 'maria@equipo.co', proyecto: 'wundeer' });
  });

  it('el par cambia cuando cambia el perfil o el cliente', async () => {
    elegir({ email: 'maria@equipo.co', nombre: 'María Pérez' });
    await asegurarSesionDePerfil();

    elegir({ email: 'otra@equipo.co', nombre: 'Otra Persona' });
    await asegurarSesionDePerfil();

    (globalThis as unknown as { window: { location: { pathname: string } } }).window.location.pathname = '/candilejas/tablero';
    await asegurarSesionDePerfil();

    expect(navegador.fetchFalso).toHaveBeenCalledTimes(3);
  });

  it('sin perfil elegido no llama a la ruta y no rompe nada', async () => {
    await expect(asegurarSesionDePerfil()).resolves.toBeUndefined();
    expect(navegador.fetchFalso).not.toHaveBeenCalled();
  });

  it('guardarPerfil dispara la bootstrap sin bloquear la interfaz', () => {
    // Sincrónico: si esperara la red, elegir perfil dejaría el menú congelado.
    const devuelto = guardarPerfil({ email: 'maria@equipo.co', nombre: 'María Pérez' });
    expect(devuelto).toBeUndefined();
    expect(navegador.fetchFalso).toHaveBeenCalledTimes(1);
    expect(navegador.fetchFalso.mock.calls[0][0]).toBe(RUTA_PERFIL_SESION);
  });

  it('postWorkspaceAction no muta hasta que la cookie está pedida y resuelta', async () => {
    elegir({ email: 'maria@equipo.co', nombre: 'María Pérez' });
    let liberar = () => {};
    navegador.fetchFalso.mockImplementation(async (url: string) => {
      if (url === RUTA_PERFIL_SESION) {
        return new Promise<Response>((listo) => { liberar = () => listo(respuesta({ ok: true })); });
      }
      return respuesta({ success: true });
    });

    const accion = postWorkspaceAction('roster', { projectSlug: 'wundeer' });
    await esperarTurno();
    expect(navegador.fetchFalso.mock.calls.map(([url]) => url)).toEqual([RUTA_PERFIL_SESION]);

    liberar();
    await accion;
    expect(navegador.fetchFalso.mock.calls.map(([url]) => url)).toEqual([
      RUTA_PERFIL_SESION,
      '/api/workspace/roster',
    ]);
  });

  it('createIdea espera igual: crear pieza no puede ir sin identidad', async () => {
    elegir({ email: 'maria@equipo.co', nombre: 'María Pérez' });
    let liberar = () => {};
    navegador.fetchFalso.mockImplementation(async (url: string) => {
      if (url === RUTA_PERFIL_SESION) {
        return new Promise<Response>((listo) => { liberar = () => listo(respuesta({ ok: true })); });
      }
      return respuesta({ id: 'idea-1' });
    });

    const creacion = createIdea({
      projectSlug: 'wundeer', title: 'Una pieza', description: '', objective: '',
      contentType: 'organic', category: 'producto', referenceUrls: [],
      cameraBrief: '', talentBrief: '', editBrief: '', script: '',
    });
    await esperarTurno();
    expect(navegador.fetchFalso.mock.calls.map(([url]) => url)).toEqual([RUTA_PERFIL_SESION]);

    liberar();
    await creacion;
    expect(navegador.fetchFalso.mock.calls.map(([url]) => url)).toEqual([
      RUTA_PERFIL_SESION,
      '/api/workspace/create-idea',
    ]);
  });

  it('salir limpia la clave REAL del perfil, no la que ya nadie lee', async () => {
    // `salir()` borraba `rr-hub:perfil-elegido`, una clave que no escribe nadie:
    // el perfil se guarda en `rr_perfil_votante`. Cerrar sesión dejaba la
    // identidad de la persona anterior puesta en el navegador del siguiente.
    window.localStorage.setItem('rr_perfil_votante', JSON.stringify({ email: 'maria@equipo.co', nombre: 'María Pérez' }));
    window.localStorage.setItem('rr-hub:aviso-perfil-visto', '1');
    olvidarCachePerfil();
    expect(perfilElegido()).not.toBeNull();

    await salir();

    expect(window.localStorage.getItem('rr_perfil_votante')).toBeNull();
    expect(window.localStorage.getItem('rr-hub:aviso-perfil-visto')).toBeNull();
    expect(perfilElegido()).toBeNull();
  });
});

describe('slugDeLaRuta', () => {
  it('saca el cliente del primer segmento', () => {
    expect(slugDeLaRuta('/wundeer/tablero')).toBe('wundeer');
    expect(slugDeLaRuta('/candilejas/votacion')).toBe('candilejas');
  });

  it('no inventa un cliente con las rutas que no son de un cliente', () => {
    // `/audit/admin` y `/api/...` tienen primer segmento y NO son clientes: pedir
    // sesión para «audit» sería pedirle a la ruta que verificara un proyecto que
    // no existe, y el 400 se vería como un fallo de la aplicación.
    expect(slugDeLaRuta('/')).toBe('');
    expect(slugDeLaRuta('/audit/admin')).toBe('');
    expect(slugDeLaRuta('/api/workspace/roster')).toBe('');
    expect(slugDeLaRuta('/select-project')).toBe('');
    expect(slugDeLaRuta('')).toBe('');
  });
});

/**
 * El huevo y la gallina del selector.
 *
 * MEDIDO 2026-10-04 (L6): `/api/workspace/equipo` exigía cookie firmada, así que
 * en un navegador limpio el desplegable decía «SIN EQUIPO DE VOTACIÓN
 * CONFIGURADO» y no había ningún perfil que elegir — y sin perfil elegido, la
 * bootstrap de `/api/perfil-sesion` nunca se dispara. La ruta que da la lista
 * pedía justo lo que la lista sirve para conseguir.
 *
 * Lo que se abre es SOLO la lista del equipo interno, que es la que ya se ve en
 * la pantalla de votación: perfiles activos con `is_team_member=true`. Los
 * clientes NO: un cliente de este proyecto es información de un tercero y sin
 * sesión no hay contra quién comprobar acceso.
 */
type PerfilFalso = {
  id: string;
  email: string;
  full_name: string;
  is_team_member: boolean;
  is_active: boolean;
};

/**
 * Un PostgREST de mentira: encadena como el real y aplica los `eq` que la ruta
 * pidió. Así el test mide el filtro de verdad (`is_active`, `slug`) en vez de
 * confiar en que la consulta lo dice.
 */
function clienteFalso(datos: {
  proyecto?: { id: string; slug: string } | null;
  perfiles?: PerfilFalso[];
  accesos?: Array<{ user_id: string }>;
}) {
  const tablas: string[] = [];
  const filtros: Array<[string, unknown]> = [];

  const from = (tabla: string) => {
    tablas.push(tabla);
    const resolver = () => {
      if (tabla === 'rr_hub_projects') {
        const slug = filtros.find(([columna]) => columna === 'slug')?.[1];
        const existe = datos.proyecto && datos.proyecto.slug === slug;
        return { data: existe ? { id: datos.proyecto!.id } : null, error: null };
      }
      if (tabla === 'rr_hub_access') return { data: datos.accesos ?? [], error: null };
      const pideActivos = filtros.some(([columna, valor]) => columna === 'is_active' && valor === true);
      return { data: (datos.perfiles ?? []).filter((p) => !pideActivos || p.is_active), error: null };
    };
    const cadena = {
      select: () => cadena,
      eq: (columna: string, valor: unknown) => { filtros.push([columna, valor]); return cadena; },
      order: () => cadena,
      maybeSingle: async () => resolver(),
      then: (listo: (valor: unknown) => unknown) => Promise.resolve(resolver()).then(listo),
    };
    return cadena;
  };

  return {
    cliente: { from } as unknown as Awaited<ReturnType<typeof createServiceClient>>,
    tablas,
    filtros,
  };
}

const quienEsMock = vi.mocked(quienEs);
const servicioMock = vi.mocked(createServiceClient);

const PERFILES: PerfilFalso[] = [
  { id: 'p1', email: 'maria@equipo.co', full_name: 'María Pérez', is_team_member: true, is_active: true },
  { id: 'p2', email: 'jefe@equipo.co', full_name: 'Jefe Equipo', is_team_member: true, is_active: true },
  // La cuenta de servicio: activa pero NO es una persona del equipo.
  { id: 'p3', email: 'rraliadosteam@gmail.com', full_name: 'RR Aliados', is_team_member: false, is_active: true },
  // Del equipo, pero desactivada: no puede votar, así que no se ofrece.
  { id: 'p4', email: 'fuera@equipo.co', full_name: 'Persona Fuera', is_team_member: true, is_active: false },
  // Cliente del proyecto: solo aparece CON sesión.
  { id: 'p5', email: 'cliente@boga.co', full_name: 'Cliente BOGA', is_team_member: false, is_active: true },
];

const pedirEquipo = (slug = 'wundeer') =>
  equipoGET(new Request(`http://localhost/api/workspace/equipo?proyecto=${slug}`));

describe('el equipo de votación se lee sin sesión, los clientes no', () => {
  beforeEach(() => {
    quienEsMock.mockReset();
    servicioMock.mockReset();
  });

  it('sin sesión devuelve 200 con el equipo activo y clientes vacío', async () => {
    // RED antes de este cambio: 401 «No has entrado.» y el selector, vacío.
    quienEsMock.mockResolvedValue(null);
    const falso = clienteFalso({ proyecto: { id: 'proj-1', slug: 'wundeer' }, perfiles: PERFILES });
    servicioMock.mockResolvedValue(falso.cliente);

    const respuesta = await pedirEquipo();

    expect(respuesta.status).toBe(200);
    expect(respuesta.headers.get('Cache-Control')).toBe('private, max-age=60');
    expect(await respuesta.json()).toEqual({
      equipo: [
        { email: 'maria@equipo.co', nombre: 'María Pérez' },
        { email: 'jefe@equipo.co', nombre: 'Jefe Equipo' },
      ],
      clientes: [],
    });
  });

  it('sin sesión NO lee rr_hub_access ni devuelve correos de clientes', async () => {
    quienEsMock.mockResolvedValue(null);
    const falso = clienteFalso({
      proyecto: { id: 'proj-1', slug: 'wundeer' },
      perfiles: PERFILES,
      accesos: [{ user_id: 'p5' }],
    });
    servicioMock.mockResolvedValue(falso.cliente);

    const cuerpo = (await (await pedirEquipo()).json()) as { clientes: unknown[]; equipo: Array<{ email: string }> };

    expect(falso.tablas).not.toContain('rr_hub_access');
    expect(cuerpo.clientes).toEqual([]);
    expect(cuerpo.equipo.map((p) => p.email)).not.toContain('cliente@boga.co');
  });

  it('sin sesión, un perfil desactivado o que no es del equipo no aparece', async () => {
    quienEsMock.mockResolvedValue(null);
    const falso = clienteFalso({ proyecto: { id: 'proj-1', slug: 'wundeer' }, perfiles: PERFILES });
    servicioMock.mockResolvedValue(falso.cliente);

    const cuerpo = (await (await pedirEquipo()).json()) as { equipo: Array<{ email: string }> };

    expect(cuerpo.equipo.map((p) => p.email)).not.toContain('fuera@equipo.co');
    expect(cuerpo.equipo.map((p) => p.email)).not.toContain('rraliadosteam@gmail.com');
    // Y el filtro se pidió a la base: la lista no se recorta después en memoria.
    expect(falso.filtros).toContainEqual(['is_active', true]);
  });

  it('sin sesión sigue validando el proyecto', async () => {
    quienEsMock.mockResolvedValue(null);
    const falso = clienteFalso({ proyecto: { id: 'proj-1', slug: 'wundeer' }, perfiles: PERFILES });
    servicioMock.mockResolvedValue(falso.cliente);

    expect((await pedirEquipo('')).status).toBe(400);
    expect((await pedirEquipo('inventado')).status).toBe(404);
  });

  it('con sesión se conserva lo de antes: equipo + clientes con acceso', async () => {
    // PRESERVE: quien ya había entrado sigue viendo lo mismo, cliente incluido.
    quienEsMock.mockResolvedValue({ email: 'maria@equipo.co', nombre: 'María Pérez', proyecto: 'wundeer' });
    const falso = clienteFalso({
      proyecto: { id: 'proj-1', slug: 'wundeer' },
      perfiles: PERFILES,
      accesos: [{ user_id: 'p5' }],
    });
    servicioMock.mockResolvedValue(falso.cliente);

    const respuesta = await pedirEquipo();

    expect(respuesta.status).toBe(200);
    expect(await respuesta.json()).toEqual({
      equipo: [
        { email: 'maria@equipo.co', nombre: 'María Pérez' },
        { email: 'jefe@equipo.co', nombre: 'Jefe Equipo' },
      ],
      clientes: [{ email: 'cliente@boga.co', nombre: 'Cliente BOGA' }],
    });
    expect(falso.tablas).toContain('rr_hub_access');
  });
});

/**
 * Elegir perfil tiene que REPINTAR el servidor, no solo guardar una preferencia.
 *
 * MEDIDO en el preview: se elige «ANDRÉS SANTIAGO ROSAS RIOS», la cookie se crea
 * (`/api/perfil-sesion` responde 200), y el desplegable de clientes sigue
 * mostrando los que el layout renderizó ANTES de que existiera esa cookie
 * (Candilejas, Pesquera, Wundeer) en vez de los del catálogo que esa sesión ya
 * abre.
 *
 * La causa es de orden: `guardarPerfil` escribe `localStorage` y dispara la
 * petición de la cookie sin esperarla, y un server component no se vuelve a
 * resolver solo porque cambie `localStorage`. Faltaba `router.refresh()` DESPUÉS
 * de que la cookie exista: refrescar antes devuelve la misma lista, y esperar la
 * red con el menú abierto lo bloquea.
 */
describe('elegir un perfil refresca los clientes del servidor', () => {
  const componente = readFileSync(
    join(process.cwd(), 'src/components/selector-perfil.tsx'),
    'utf8',
  );

  it('usa el router de next/navigation', () => {
    expect(componente).toMatch(/import \{ useRouter \} from 'next\/navigation'/);
    expect(componente).toMatch(/const router = useRouter\(\)/);
  });

  it('guarda el perfil, espera la cookie y entonces refresca', () => {
    const inicio = componente.indexOf('function elegirPerfil');
    expect(inicio, 'no existe el manejador que elige perfil').toBeGreaterThan(-1);
    const fin = componente.indexOf('\n  }', inicio);
    const cuerpo = componente.slice(inicio, fin > inicio ? fin : undefined);

    // Guardar PRIMERO: `asegurarSesionDePerfil` lee el perfil recién guardado.
    expect(cuerpo.indexOf('guardarPerfil(p)')).toBeGreaterThan(-1);
    expect(cuerpo.indexOf('guardarPerfil(p)')).toBeLessThan(
      cuerpo.indexOf('asegurarSesionDePerfil()'),
    );
    // La cookie primero, el refresco después: al revés, el layout vuelve a
    // resolver con la sesión vieja y la lista no cambia.
    expect(cuerpo.indexOf('asegurarSesionDePerfil()')).toBeGreaterThan(-1);
    expect(cuerpo.indexOf('asegurarSesionDePerfil()')).toBeLessThan(
      cuerpo.indexOf('router.refresh()'),
    );
    // Y el menú se cierra sin esperar la red.
    expect(cuerpo).toMatch(/setAbierto\(false\)/);
  });
});
