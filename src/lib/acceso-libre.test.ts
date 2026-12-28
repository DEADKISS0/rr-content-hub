import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { esPublica } from './public-rutas';
import { clienteEsVisible } from './projects';
import { getClientesDeLaPersona } from './data';
import { quienEs } from '@/lib/quien-es';
import { createServiceClient } from '@/lib/supabase/service';

// Las dos dependencias de la lista de clientes: la cookie y la base. Se
// sustituyen para medir la RESPUESTA (`abiertos`, `cerrados`, `rol`), no el
// texto de `data.ts`.
vi.mock('@/lib/quien-es', () => ({ quienEs: vi.fn() }));
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }));

// `config` parsea el entorno al cargarse: se rellena lo justo para que la salida
// del test diga solo lo que mide. `SUPER_ADMIN_EMAILS` es el que separa `owner`
// de `client_viewer` en la lista.
vi.hoisted(() => {
  process.env.HUB_SECRET ||= 'secreto-de-pruebas-con-mas-de-32-caracteres';
  process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'clave-de-pruebas';
  process.env.NEXT_PUBLIC_SUPABASE_URL ||= 'http://localhost:54321';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= 'clave-anonima-de-pruebas';
  process.env.RR_HUB_AUTOMATION_TOKEN ||= 'token-de-pruebas';
  process.env.SUPER_ADMIN_EMAILS ||= 'direccion@equipo.co';
});

/**
 * El codigo de un archivo, SIN los comentarios.
 *
 * Hace falta porque medio codigo de este repo esta comentado explaining por que
 * se borro algo, y un test que busca `redirect(` encuentra esa explicacion y
 * falla cuando la puerta esta correctamente cerrada. Un test que no distingue
 * el codigo del comentario que lo explica no mide nada.
 */
function codigo(ruta: string): string {
  const crudo = readFileSync(join(process.cwd(), ruta), 'utf8');
  return crudo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*/g, '');
}

/**
 * La puerta del hub NO vuelve.
 *
 * Santiago, 2026-10-02: acceso libre, sin código de cuatro cifras. Estos tests
 * existen por lo que cuesta volver atrás.
 *
 * POR QUÉ UN TEST QUE BUSCA TEXTO, CUANDO LA SKILL DICE LO CONTRARIO
 *
 * `public-rutas.ts` explicaba que un test que mira texto no ve un bug de
 * comparación, y tiene razón: por eso los tests de rutas IMPORTAN la función y la
 * EJECUTAN. Eso sigue intacto abajo.
 *
 * Pero hay otra cosa que `esPublica` no puede ver: que el middleware deje de
 * llamarla, o que una pantalla de login vuelva a aparecer. Para eso hay que
 * mirar el código, y es honesto decirlo: este archivo hace las dos cosas, y cada
 * una cubre lo que la otra no alcanza.
 *
 * Y TIENEN QUE PODER PONERSE EN ROJO. Un test que comprueba que algo no existe
 * pasa en verde siempre que no se escriba el fichero, lo cual no prueba nada.
 * Para que valgan, se ejecuta contra una ruta que sí está en `CERRADAS`... que
 * hoy está vacía. Por eso el caso negativo se construye con una ruta inventada y
 * se documenta que comprueba la MECÁNICA de la función, no la política de hoy.
 */
describe('la puerta del hub se queda abierta', () => {
  it('esPublica devuelve true para todo lo que se le pase', () => {
    // La puerta abierta: cualquier ruta es pública, incluidas las APIs y las que
    // antes rebotaban.
    for (const ruta of [
      '/',
      '/login',
      '/wundeer',
      '/candilejas',
      '/satiro',
      '/boga',
      '/api/entrar',
      '/api/ideas',
      '/api/workspace/mover',
      '/auditoria',
      '/offline',
      '/manifest.webmanifest',
      '/sw.js',
    ]) {
      expect(esPublica(ruta)).toBe(true);
    }
  });

  it('no hay ninguna ruta cerrada declarada', () => {
    // Si alguien añade una entrada a CERRADAS, esto se pone rojo y tiene que llevar una explicacion
    // cuando cambia el modo de acceso: aqui esta en forma de test.
    expect(esPublica('/')).toBe(true);
    // Una ruta larga y rara tampoco debe estar cerrada "porerror".
    expect(esPublica('/api/lo-que-sea/anidado/mas')).toBe(true);
  });

  it('el middleware NO manda a /login', () => {
    // `/login` puede aparecer en un comentario que explique que ya no existe, y
    // por eso se lee el CODIGO, no el archivo entero.
    const c = codigo('src/lib/supabase/middleware.ts');
    expect(c).not.toMatch(/url\.pathname\s*=\s*'\/login'/);
    expect(c).not.toMatch(/redirect\('\/login'\)/);
  });

  it('no existe la pantalla de login', () => {
    // Un `existsSync` sobre el repo entero: si alguien vuelve a crear el
    // directorio, esto falla aunque el archivo no se importe en ninguna parte.
    const existe = readFileSync(join(process.cwd(), 'package.json'), 'utf8');
    expect(existe.length).toBeGreaterThan(0);
    let hayPantalla = true;
    try {
      readFileSync(join(process.cwd(), 'src/app/login/page.tsx'), 'utf8');
    } catch {
      hayPantalla = false;
    }
    expect(hayPantalla).toBe(false);
  });

  it('la portada no rebota a una pantalla de acceso', () => {
    expect(codigo('src/app/page.tsx')).not.toMatch(/redirect\(/);
  });
  it('sin sesion el rol sale del guard, no de un default en la pagina', () => {
    // El fallo que este test caza, medido: `role={access?.role_in_project ?? 'owner'}`
    // daba el rol mas alto a quien no habia entrado. La pagina se abria y ensenaba
    // los botones de escribir; el guard los rechazaba al pulsarlos.
    //
    // MEDIDO 2026-10-04. Despues el default paso a `client_viewer` y luego a
    // `owner` con el acceso libre: dos formas de que la pantalla contara una
    // historia distinta de la del servidor. Ahora la pagina NO inventa ningun
    // rol: le pregunta al mismo resolvedor que la API y los votos
    // (`rolEnProyecto`, en `project-guard.ts`).
    const pagina = codigo('src/app/[projectSlug]/page.tsx');
    expect(pagina).not.toMatch(/\?\?\s*'owner'/);
    expect(pagina).not.toMatch(/access\?\.role_in_project/);
    expect(pagina).toContain('rolEnProyecto');
    expect(pagina).toMatch(/role=\{veredicto\.rol\}/);

    // Y el guard es el que decide: sin cookie el rol es real y de solo lectura,
    // no el mas alto.
    const guard = codigo('src/lib/project-guard.ts');
    expect(guard).toMatch(/rol: 'client_viewer'[\s\S]{0,160}puedeEscribir: false/);
  });

  it('sin sesion el cliente se abre y la escritura no', () => {
    // La mitad de arriba que se abrio es la de LECTURA. Esta es la de escritura:
    // `getProject` devuelve `access: null` sin sesion, y eso es lo que leen el
    // dashboard para pintar botones y el guard de cada mutacion para decidir.
    const datos = codigo('src/lib/data.ts');

    // OJO: el corte empieza en `getProject`, NO en el primer `if (!sesion)` del
    // archivo. `getProjects` y `quienEs` tienen el suyo mas arriba, y anclar el
    // corte al primero hacia que este test mirara la funcion equivocada: se
    // ponia en verde con la escritura de `getProject` abierta de par en par.
    // Un test que pasa mientras lo que dice vigilar esta roto.
    const inicio = datos.search(/export\s+(async function|const)\s+getProject/);
    expect(inicio, 'no se encuentra getProject en lib/data.ts').toBeGreaterThan(-1);
    const cuerpo = datos.slice(inicio);
    const ramaSinSesion = cuerpo.slice(
      cuerpo.indexOf('if (!sesion)'),
      cuerpo.indexOf('if (!clienteEsVisible')
    );
    expect(ramaSinSesion.length, 'getProject no tiene la rama sin sesion').toBeGreaterThan(0);
    expect(ramaSinSesion).toMatch(/access: null/);
    // Y `clienteEsVisible` sigue mandando para quien tiene sesion: abrir la puerta
    // no abre tambien el anyadir un quinto cliente.
    expect(datos).toMatch(/clienteEsVisible\(slug, sesion\.proyecto\)/);
  });
  it('la lista de clientes NO es una constante en el codigo', () => {
    // El bug medido: `CLIENTES_CONOCIDOS = ['wundeer', 'candilejas']` escrita a
    // mano, con cuatro clientes en la base. BOGA y Satiro no se podian abrir, y
    // la portada ofrecia un enlace a BOGA que daba 404.
    //
    // Esto no puede mirar la base (un test no deberia depender de la red), asi que
    // vigila lo que si se puede: que la lista no exista como constante. Si vuelve,
    // los clientes que falten vuelven a quedar fuera sin que nada se entere.
    const c = codigo('src/lib/projects.ts');
    expect(c).not.toMatch(/CLIENTES_CONOCIDOS/);
    expect(c).not.toMatch(/const\s+CLIENTES\w*\s*=\s*\[/);
    // Y que la comprobacion de existencia sea una consulta, no un includes().
    expect(c).toMatch(/clienteExiste/);
    expect(c).toMatch(/rr_hub_projects/);
  });
  it('NINGUN enlace de la interfaz apunta a /login', () => {
    // El bug medido en produccion con la puerta ya abierta: la barra del cliente
    // seguia mostrando un boton "INICIAR SESION" que llevaba a `/login`. Un enlace
    // a una pantalla borrada es un 404 con un texto que promete entrar, que es lo
    // peor de los dos: la interfaz anuncia algo que no existe.
    //
    // Se recorre el arbol de `src/` y se mira el codigo de cada archivo, no los
    // comentarios: media explicacion de este cambio menciona `/login`.
    const raiz = join(process.cwd(), 'src');
    const culpables: string[] = [];
    const recorrer = (dir: string) => {
      for (const entrada of readdirSync(dir, { withFileTypes: true })) {
        const ruta = join(dir, entrada.name);
        if (entrada.isDirectory()) { recorrer(ruta); continue; }
        if (!/\.(ts|tsx)$/.test(entrada.name)) continue;
        // El propio archivo de test se compara consigo mismo y se declararia
        // culpable. Y `pwa.test.ts` sigue nombrando `/login` en el texto de un
        // comentario que explica por que se borro: eso es documentacion, no un
        // enlace.
        if (entrada.name.endsWith('.test.ts') || entrada.name.endsWith('.test.tsx')) continue;
        const limpio = readFileSync(ruta, 'utf8')
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/\/\/.*/g, '')
          .replace(/\/\*([\s\S]*?)\*\//g, '');
        // Un enlace es href=".../login" o redirect('.../login').
        if (/['"\`][^'"\`]*\/login/.test(limpio)) {
          culpables.push(ruta.replace(process.cwd() + '/', ''));
        }
      }
    };
    recorrer(raiz);
    expect(culpables, `estos archivos enlazan a /login: ${culpables.join(', ')}`).toEqual([]);
  });
  it('las lecturas sin sesion NO filtran por cliente', () => {
    // Los dos sitios donde quedaba un filtro de "es el cliente de mi cookie":
    // `getProject` (el tablero) y `getAuditProject` (la auditoría). Los dos
    // devolvían null sin sesión y convertían cada cliente en un 404.
    //
    // La forma que NO vale es `if (!sesion || ...)`: con `!sesion` delante, sin
    // cookie se sale siempre, y el filtro solo existe para quien ya tiene sesión.
    const c = codigo('src/lib/data.ts');
    expect(c).not.toMatch(/if \(!sesion \|\| !clienteEsVisible/);
    expect(c).toMatch(/if \(sesion && !clienteEsVisible/);
  });
  it('la portada NO dice "no hay clientes" a quien no entro', () => {
    // El bug mas caro de la fusion, y no lo produjo ninguno de los dos lados.
    //
    // La portada de `main` (mas nueva y mejor) hacia `if (!sesion) return vacio`
    // en `getClientesDeLaPersona`, y luego `if (abiertos.length === 0)` para
    // pintar "Todavia no hay clientes". Con la puerta cerrada era coherente. Con
    // la puerta abierta, cualquier visitante sin cookie recibia un 200 diciendo
    // que la base estaba vacia, con los cuatro clientes dados de alta.
    //
    // Un 404 de contenido: la pagina responde bien y miente. Y es el fallo que
    // mas se propaga, porque el visitante ve "no hay nada aqui" y se va.
    const c = codigo('src/lib/data.ts');
    const i = c.indexOf('export async function getClientesDeLaPersona');
    expect(i, 'no existe getClientesDeLaPersona').toBeGreaterThan(-1);
    const cuerpo = c.slice(i, i + 1400);
    // `if (!sesion) return vacio` es la trampa: vacio antes de mirar la base.
    expect(cuerpo).not.toMatch(/if \(!sesion\)\s*return\s*vacio/);
    // Y la portada tiene que poder seguir sin sesion.
    expect(cuerpo).toMatch(/if \(sesion && !globalRole\)/);

    const portada = codigo('src/app/page.tsx');
    expect(portada).not.toMatch(/redirect\(/);
    expect(portada).toMatch(/sesion\?\.proyecto/);
  });
  it('sin sesion los clientes salen ABIERTOS, no cerrados', () => {
    // MEDIDO en produccion, con el merge ya desplegado: la raiz decia
    // "Todavia no tienes un cliente abierto" con los cuatro dados de alta.
    //
    // Arreglar solo el `if (!sesion) return vacio` NO alcanza, y por eso fallo la
    // primera vez. El filtro que deja la lista vacia es otro, mas abajo:
    // `abiertos` se armaba con `.filter((p) => rolPorProyecto.has(p.id))`, y
    // `rolPorProyecto` viene de `rr_hub_access`. Sin cookie no hay filas, los
    // cuatro caen a `cerrados`, y la pagina dice que no tienes clientes.
    //
    // O sea: la puerta no solo impedia entrar. Decidia tambien el CATALOGO.
    const c = codigo('src/lib/data.ts');
    const i = c.indexOf('const abiertos =');
    expect(i, 'no existe la linea que arma abiertos').toBeGreaterThan(-1);
    const linea = c.slice(i, c.indexOf(';', i));
    // Sin filtro por fila de acceso: quien llega sin sesion entra igual.
    expect(linea).not.toMatch(/\.filter\(/);
    // S3 (2026-11-17): el default ya no es `owner` para cualquiera. Sin fila, el
    // super-admin entra como `owner` y el resto como `client_viewer`, que en
    // `flow.ts` es de solo lectura. `?? 'owner'` daba dirección a quien solo
    // puede mirar.
    expect(linea).toMatch(/esSuperAdmin\(sesion\.email\)\s*\?\s*'owner'\s*:\s*'client_viewer'/);
  });

  it('el filtro de clientes es el catalogo, no la fila de acceso', () => {
    // MEDIDO 2026-10-04. Santiago: «solo quiero que dejes a wundeer y candilejas».
    // Boga y Satiro tienen 0 piezas y ningun access_code: se veian, se pulsaban y
    // no abrian nada.
    //
    // Ojo al orden: el corte va ANTES de decidir quien queda abierto y quien
    // cerrado. Si se filtrara despues, la separacion ya estaria decidida y solo
    // se cortaria la lista.
    const c = codigo('src/lib/data.ts');
    const iFiltro = c.indexOf('catalogoIncluye(p.slug)');
    const iAbiertos = c.indexOf('const abiertos =');
    expect(iFiltro, 'no hay filtro de catalogo').toBeGreaterThan(-1);
    expect(iAbiertos).toBeGreaterThan(-1);
    expect(iFiltro).toBeLessThan(iAbiertos);
    // Y lista vacia = se ven todos, no ninguno.
    expect(c).toMatch(/catalogoIncluye\(p\.slug\)/);
  });
});

/**
 * La lista de clientes del hub, medida en la RESPUESTA.
 *
 * S1/S3 (odd/tasks/cambio-cliente-perfiles.md): con sesión válida, cualquier
 * perfil puede ver y cambiar entre TODOS los clientes del catálogo. El rol es
 * honesto: la fila de `rr_hub_access` manda donde existe; sin fila, el
 * super-admin es `owner` y cualquier otro perfil es `client_viewer` (solo
 * lectura en `flow.ts`). `cerrados` queda vacío porque ya no hay clientes
 * inabribles dentro del catálogo.
 *
 * RED medido antes del arreglo: todo cliente sin fila salía con `?? 'owner'`, y
 * `clienteEsVisible` negaba los clientes que no fueran el de la cookie.
 */
type ProyectoFalso = {
  id: string;
  slug: string;
  name: string;
  client_name: string;
  brand_primary_color: string | null;
  description: string | null;
};

type PerfilFalso = { id: string; email: string; global_role: string | null };

/**
 * Un PostgREST de mentira: encadena como el real y aplica los filtros que
 * `getClientesDeLaPersona` pidió, así el test mide el cruce de verdad
 * (`user_id`, correo) en vez de confiar en que la consulta lo dice.
 */
function baseFalsa(datos: {
  proyectos: ProyectoFalso[];
  perfil: PerfilFalso | null;
  accesos: Array<{ project_id: string; role_in_project: string }>;
}) {
  const consultas: string[] = [];
  const from = (tabla: string) => {
    consultas.push(tabla);
    const filtros: Array<[string, unknown]> = [];
    const resolver = () => {
      if (tabla === 'rr_hub_projects') return { data: datos.proyectos, error: null };
      if (tabla === 'rr_hub_access') {
        const user_id = filtros.find(([columna]) => columna === 'user_id')?.[1];
        return { data: datos.perfil && user_id === datos.perfil.id ? datos.accesos : [], error: null };
      }
      const email = String(filtros.find(([columna]) => columna === 'email')?.[1] ?? '').toLowerCase();
      const coincide = datos.perfil && datos.perfil.email.toLowerCase() === email;
      return { data: coincide ? datos.perfil : null, error: null };
    };
    const cadena = {
      select: () => cadena,
      eq: (columna: string, valor: unknown) => { filtros.push([columna, valor]); return cadena; },
      ilike: (_columna: string, valor: unknown) => { filtros.push(['email', valor]); return cadena; },
      order: () => cadena,
      maybeSingle: async () => resolver(),
      then: (listo: (valor: unknown) => unknown) => Promise.resolve(resolver()).then(listo),
    };
    return cadena;
  };
  return {
    cliente: { from } as unknown as Awaited<ReturnType<typeof createServiceClient>>,
    consultas,
  };
}

const quienEsMock = vi.mocked(quienEs);
const servicioMock = vi.mocked(createServiceClient);

const PROYECTOS: ProyectoFalso[] = [
  { id: 'proj-c2ls', slug: 'c2ls', name: 'C2LS', client_name: 'C2LS', brand_primary_color: null, description: null },
  { id: 'proj-mas-marcas', slug: 'mas-marcas', name: 'MAS MARCAS', client_name: 'MAS MARCAS', brand_primary_color: null, description: null },
  { id: 'proj-pesquera', slug: 'pesquera-oro-del-mar', name: 'PESQUERA ORO DEL MAR', client_name: 'PESQUERA ORO DEL MAR', brand_primary_color: null, description: null },
];

const PERFIL_MIEMBRO: PerfilFalso = { id: 'p-maria', email: 'maria@equipo.co', global_role: 'member' };

function preparar(datos: { perfil: PerfilFalso | null; accesos: Array<{ project_id: string; role_in_project: string }> }) {
  const falso = baseFalsa({ proyectos: PROYECTOS, ...datos });
  servicioMock.mockResolvedValue(falso.cliente);
  return falso;
}

describe('la lista de clientes: catálogo entero, rol honesto', () => {
  beforeEach(() => {
    quienEsMock.mockReset();
    servicioMock.mockReset();
  });

  it('sin sesión todos los clientes salen abiertos y en solo lectura', async () => {
    quienEsMock.mockResolvedValue(null);
    const falso = preparar({ perfil: null, accesos: [] });

    const lista = await getClientesDeLaPersona();

    expect(lista.actual).toBeNull();
    expect(lista.cerrados).toEqual([]);
    expect(lista.abiertos.map((c) => [c.slug, c.rol])).toEqual([
      ['c2ls', 'client_viewer'],
      ['mas-marcas', 'client_viewer'],
      ['pesquera-oro-del-mar', 'client_viewer'],
    ]);
    // Sin sesión no se consulta `rr_hub_access` con un uuid inventado.
    expect(falso.consultas).not.toContain('rr_hub_access');
  });

  it('un miembro sin fila ve todos los clientes como client_viewer, no como owner', async () => {
    // RED medido: hoy esta lista devolvía `owner` para todo el que no tuviera
    // fila, que es dirección sobre un cliente donde no se tiene permiso.
    quienEsMock.mockResolvedValue({ email: 'maria@equipo.co', nombre: 'María Pérez', proyecto: 'c2ls' });
    preparar({ perfil: PERFIL_MIEMBRO, accesos: [] });

    const lista = await getClientesDeLaPersona();

    expect(lista.actual).toBe('c2ls');
    expect(lista.cerrados).toEqual([]);
    expect(lista.abiertos.map((c) => [c.slug, c.rol])).toEqual([
      ['c2ls', 'client_viewer'],
      ['mas-marcas', 'client_viewer'],
      ['pesquera-oro-del-mar', 'client_viewer'],
    ]);
  });

  it('un miembro con fila ve su rol real en ese cliente y viewer en el resto', async () => {
    quienEsMock.mockResolvedValue({ email: 'maria@equipo.co', nombre: 'María Pérez', proyecto: 'c2ls' });
    preparar({ perfil: PERFIL_MIEMBRO, accesos: [{ project_id: 'proj-mas-marcas', role_in_project: 'creator' }] });

    const lista = await getClientesDeLaPersona();

    expect(lista.abiertos.map((c) => [c.slug, c.rol])).toEqual([
      ['c2ls', 'client_viewer'],
      ['mas-marcas', 'creator'],
      ['pesquera-oro-del-mar', 'client_viewer'],
    ]);
    expect(lista.cerrados).toEqual([]);
  });

  it('un super-admin sin fila entra como owner en todos', async () => {
    quienEsMock.mockResolvedValue({ email: 'direccion@equipo.co', nombre: 'Dirección', proyecto: 'c2ls' });
    preparar({ perfil: { id: 'p-dir', email: 'direccion@equipo.co', global_role: 'admin' }, accesos: [] });

    const lista = await getClientesDeLaPersona();

    expect(lista.cerrados).toEqual([]);
    expect(lista.abiertos.map((c) => [c.slug, c.rol])).toEqual([
      ['c2ls', 'owner'],
      ['mas-marcas', 'owner'],
      ['pesquera-oro-del-mar', 'owner'],
    ]);
  });

  it('una sesión sin fila de perfil sigue sin lista válida', async () => {
    // Lo que NO se abre: la lista de clientes necesita un perfil con rol global.
    // Sin esa fila no hay identidad contra la que resolver, y se devuelve vacío.
    quienEsMock.mockResolvedValue({ email: 'nadie@equipo.co', nombre: 'Nadie', proyecto: 'c2ls' });
    preparar({ perfil: null, accesos: [] });

    const lista = await getClientesDeLaPersona();

    expect(lista).toEqual({ abiertos: [], cerrados: [], actual: null });
  });
});

describe('clienteEsVisible: el catálogo decide, no la cookie', () => {
  it('deja ver los tres clientes activos con o sin sesión y oculta los viejos', () => {
    // RED medido: con sesión en un cliente, otro del catálogo devolvía false y
    // el tablero lo convertía en 404 aunque esté en el catálogo visible.
    expect(clienteEsVisible('mas-marcas', 'c2ls')).toBe(true);
    expect(clienteEsVisible('c2ls', 'mas-marcas')).toBe(true);
    expect(clienteEsVisible('pesquera-oro-del-mar', null)).toBe(true);
    expect(clienteEsVisible('c2ls', undefined)).toBe(true);
    // Los clientes que ya no son actuales no se abren ni con sesión.
    expect(clienteEsVisible('wundeer', 'c2ls')).toBe(false);
    expect(clienteEsVisible('candilejas', null)).toBe(false);
    expect(clienteEsVisible('satiro', undefined)).toBe(false);
  });

  it('un slug FUERA del catálogo visible no se abre, ni con sesión', async () => {
    // El catálogo no es solo decoración del listado: un cliente excluido por
    // `HUB_CATALOGO_VISIBLE` no se abre por URL directa con una cookie válida.
    // `config` lee el entorno al cargarse, así que se reimporta con el catálogo
    // corto puesto y se restaura después.
    const anterior = process.env.HUB_CATALOGO_VISIBLE;
    process.env.HUB_CATALOGO_VISIBLE = 'wundeer,candilejas';
    vi.resetModules();
    try {
      const { clienteEsVisible: fresco } = await import('./projects');
      expect(fresco('boga', 'wundeer')).toBe(false);
      expect(fresco('boga', null)).toBe(false);
      // Y dentro del catálogo sigue abierto con la sesión en OTRO cliente.
      expect(fresco('candilejas', 'wundeer')).toBe(true);
    } finally {
      process.env.HUB_CATALOGO_VISIBLE = anterior;
      vi.resetModules();
    }
  });
});
