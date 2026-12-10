import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { POST as cambiarCliente } from '@/app/api/cambiar-cliente/route';
import { leerSesion, NOMBRE_COOKIE } from '@/lib/hub-session';
import { quienEs } from '@/lib/quien-es';
import { createServiceClient } from '@/lib/supabase/service';

// Las dos dependencias de la ruta: la cookie firmada y la base. Se sustituyen
// para medir la RESPUESTA de la ruta, no el texto de su código.
vi.mock('@/lib/quien-es', () => ({ quienEs: vi.fn() }));
vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }));

// Antes de los imports de arriba (`vi.hoisted` corre primero): `config` parsea
// el entorno al cargarse y `crearSesion` exige un secreto real. Aquí no se habla
// con Supabase; solo se rellena lo justo para que el test diga lo que mide.
vi.hoisted(() => {
  process.env.HUB_SECRET ||= 'secreto-de-pruebas-con-mas-de-32-caracteres';
  process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'clave-de-pruebas';
  process.env.NEXT_PUBLIC_SUPABASE_URL ||= 'http://localhost:54321';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= 'clave-anonima-de-pruebas';
  process.env.RR_HUB_AUTOMATION_TOKEN ||= 'token-de-pruebas';
  process.env.SUPER_ADMIN_EMAILS ||= 'direccion@equipo.co';
});

/**
 * Cambiar de cliente sin volver a teclear el código.
 *
 * Santiago lo pidió el 2026-09-29: un selector dentro del hub, con los clientes a
 * los que tu correo tiene acceso y candado en los que no. Antes solo había una
 * forma de pasar de Wundeer a Candilejas: cerrar sesión y teclear el otro código.
 *
 * Estos tests no miden el pixel: comprueban las tres cosas que convierten esto
 * en un cambio de cliente y no en una puerta trasera.
 */
const raiz = join(process.cwd(), 'src');
const leer = (ruta: string) => readFileSync(join(raiz, ruta), 'utf8');

/** El codigo sin comentarios: un test que busca un nombre lo encuentra en el
 *  comentario que explica por que se borro, y falla cuando esta bien. */
function codigo(ruta: string): string {
  const crudo = leer(ruta);
  return crudo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*/g, '');
}

describe('la ruta que cambia de cliente', () => {
  const ruta = leer('app/api/cambiar-cliente/route.ts');

  it('sin sesion no cambia nada, y no es un 401', () => {
    // MEDIDO 2026-10-04. Este test exigía `status: 401`, y el 401 decía «Entra
    // con el código de tu cliente». Santiago: acceso libre, sin codigo.
    //
    // Lo que NO se afloja: sin sesion no se EMITE cookie nueva, porque cambiar de
    // cliente ES cambiar la cookie. Se responde 200 con `proyecto: null`, que es
    // lo que ya devolvia el no-op de «volver al mismo cliente»: el selector queda
    // quieto y no se pone rojo.
    expect(ruta).toMatch(/quienEs\(\)/);
    expect(ruta).toMatch(/if \(!sesion\)\s*\{\s*return NextResponse\.json\(\{ success: true, proyecto: null, rol: null \}\)/);
    expect(ruta).not.toMatch(/status:\s*401/);
    expect(ruta).not.toMatch(/Entra con el c[oó]digo/);
  });

  it('el cliente de destino tiene que estar en el catalogo visible', () => {
    // MEDIDO 2026-10-04. `clienteExiste` responde que si para Boga y Satiro, asi
    // que el selector PODIA cambiar a un cliente que la portada no muestra. Un
    // cliente escondido en la lista y abierto por la URL no esta escondido.
    expect(ruta).toContain('catalogoIncluye');
    expect(ruta).toMatch(/catalogoIncluye\(destino\)/);
  });

  it('NO acepta un código: el correo es lo que decide', () => {
    // Esta es la línea que separa "cambiar de cliente" de "teclear otro código".
    // Si alguien mete `codigo` en el body, el selector vuelve a ser la puerta.
    expect(ruta).not.toMatch(/cuerpo\?\.codigo|body\.codigo|codigoCorrecto/);
    expect(ruta).toMatch(/rr_hub_access/);
  });

  it('comprueba que la persona está en la lista blanca y activa', () => {
    // Las tres condiciones, como en el voto. Que alguien se registrara ayer no
    // lo convierte en alguien con acceso a otro cliente.
    expect(ruta).toMatch(/is_team_member/);
    expect(ruta).toMatch(/is_active/);
    expect(ruta).toMatch(/status:\s*403/);
  });

  it('valida el destino contra los clientes que existen DE VERDAD', () => {
    // Sin esto, un `{"proyecto":"inventado"}` crearía una sesión con un slug que
    // no existe y la navegación se quedaría sin rutas.
    //
    // Antes miraba `CLIENTES_CONOCIDOS`, una lista escrita a mano con dos nombres
    // de los cuatro clientes que hay en la base. Ahora pregunta a la base, y por
    // eso el test mira que se llame a `clienteExiste` y no a una constante: si
    // alguien vuelve a escribir la lista en el código, esto falla.
    const c = codigo('app/api/cambiar-cliente/route.ts');
    expect(c).toMatch(/clienteExiste/);
    expect(c).toMatch(/status:\s*404/);
    expect(c).not.toMatch(/CLIENTES_CONOCIDOS/);
  });

  it('firma la cookie igual que la puerta', () => {
    // Si esta ruta usara otros atributos o ninguna firma, la sesión nueva
    // duraría lo que la vieja en vez de lo que debe, y el cambio de cliente
    // serviría para alargar la sesión.
    expect(ruta).toMatch(/crearSesion/);
    expect(ruta).toMatch(/NOMBRE_COOKIE/);
    expect(ruta).toMatch(/httpOnly:\s*true/);
    expect(ruta).toMatch(/secure:\s*process\.env\.NODE_ENV/);
  });

  it('filtra por user_id, NO solo por proyecto', () => {
    // Este fue un bug real de esta misma ruta, medido el 2026-09-29: la
    // consulta iba solo `.in('project.slug', [...])` y devolvía las filas de
    // acceso de los dos clientes, de toda la gente. `find()` se llevaba el rol
    // de la primera fila, que era de otra persona. Tu correo es `owner` en los
    // cuatro clientes y la API respondió `rol: creator`.
    //
    // Un permiso que se concede a la persona equivocada es PEOR que uno que
    // falta: se ve funcionar. Por eso esta comprobación es literal.
    expect(ruta).toMatch(/\.eq\('user_id'/);
    expect(ruta).not.toMatch(/\.in\('project\.slug'/);
  });

  it('el perfil se resuelve antes que la fila de acceso', () => {
    // La segunda consulta depende del `id` de la primera. Lanzarlas juntas
    // obligaba a quedarse sin ese filtro.
    const iPerfil = ruta.indexOf('rr_hub_profiles');
    const iAcceso = ruta.indexOf("from('rr_hub_access')");
    expect(iPerfil).toBeGreaterThan(-1);
    expect(iAcceso).toBeGreaterThan(iPerfil);
  });

  it('devuelve el rol del cliente nuevo, no el anterior', () => {
    // Puedes ser `owner` en un cliente y `client_viewer` en otro. Si la respuesta
    // no dice cuál, la interfaz puede pintar el rol viejo sobre el tablero nuevo.
    expect(ruta).toMatch(/filaDeDestino\s*\?\s*filaDeDestino\.role_in_project/);
    expect(ruta).toMatch(/desde:\s*sesion\.proyecto/);
  });
});

describe('el selector de la interfaz', () => {
  const componente = leer('components/selector-cliente.tsx');

  it('el candado es para lo que existe pero NO se puede abrir', () => {
    // Mostrar solo los que puedes abrir esconde que el otro cliente existe.
    // Mostrarlo todo sin candado invita a pulsar donde no se puede.
    expect(componente).toMatch(/cerrados/);
    expect(componente).toMatch(/name="lock"/);
    expect(componente).toMatch(/NO PUEDES ABRIRLOS/);
  });

  it('no pone un enlace en un cliente sin acceso', () => {
    // El candado es `<div aria-disabled>`, no un `<Link>`. Si algún día se
    // convierte en enlace, un cliente sin fila de acceso se abre en el
    // navegador aunque el servidor lo rechace: se ve un tablero y luego un 404.
    const bloqueCerrado = componente.slice(componente.indexOf('NO PUEDES ABRIRLOS'));
    expect(bloqueCerrado).not.toMatch(/<Link/);
    expect(bloqueCerrado).toMatch(/aria-disabled/);
  });

  it('el cliente abierto no se puede volver a pulsar', () => {
    // Pulsar el que ya está abierto no es cambiar nada, y si la ruta lo tratara
    // como cambio emitiría una cookie nueva para nada.
    expect(componente).toMatch(/aria-selected=\{esActual\}/);
    expect(componente).toMatch(/slug === actual/);
  });

  it('navega con replace y no con push', () => {
    // Con `push`, el botón "atrás" del navegador devolvería al cliente anterior
    // con la cookie ya cambiada, y esa página pediría un cliente al que la
    // sesión ya no tiene acceso.
    expect(componente).toMatch(/router\.replace/);
    expect(componente).not.toMatch(/router\.push/);
  });

  it('el fallo del cambio se ve, y con su motivo', () => {
    // Un error que no se ve es un silencio: la persona pulsa y no pasa nada.
    expect(componente).toMatch(/role="alert"/);
    expect(componente).toMatch(/cuerpo\?\.error/);
  });

  it('un clic fuera o Escape lo cierran', () => {
    // El desplegable pegado tapa el tablero. Es el defecto que ya se corrigió
    // dos veces con la guía guiada.
    expect(componente).toMatch(/mousedown/);
    expect(componente).toMatch(/Escape/);
  });
});

describe('la lista la da el servidor, no el navegador', () => {
  it('el layout pide los clientes en el servidor', () => {
    const layout = leer('app/[projectSlug]/layout.tsx');
    expect(layout).toMatch(/getClientesDeLaPersona/);
    // Y se lo pasa al shell: si no, el selector no aparece y el reporte vuelve.
    expect(layout).toMatch(/clientes=\{clientes\}/);
  });

  it('la lista cruza acceso y proyectos en memoria, sin embed', () => {
    // `rr_hub_access` no tiene FK con `rr_hub_profiles`; un embed devuelve
    // PGRST200 con `data: null` sin lanzar. Ese fallo costó un día entero: todo
    // el equipo en `sin_rol` y la puerta abierta sin transiciones.
    const data = leer('lib/data.ts');
    const bloque = data.slice(data.indexOf('export async function getClientesDeLaPersona'));
    expect(bloque).not.toMatch(/rr_hub_profiles!inner/);
    // El cruce es por `project_id`, que sí es una columna real de las dos.
    expect(bloque).toMatch(/project_id/);
  });

  it('sin perfil no manda un uuid inventado a rr_hub_access', () => {
    // REGRESIÓN 2026-12-09: sin cookie, `perfilId ?? '__sin_sesion__'` llegaba
    // a una columna uuid y el helper falla en voz alta convertía el 22P02 en
    // un 500 de portada. Sin perfil no hay consulta: el catálogo sigue abierto.
    const data = leer('lib/data.ts');
    const bloque = data.slice(data.indexOf('export async function getClientesDeLaPersona'));
    expect(bloque).not.toMatch(/__sin_sesion__/);
    expect(bloque).toMatch(/perfilId\s*\?\s*supabase\.from\('rr_hub_access'\)/);
    expect(bloque).toMatch(/fallarSiHubo\(accesos\.error, 'getClientesDeLaPersona'\)/);
  });

  it('la fila manda sobre el global_role, y sin fila es solo lectura', () => {
    // Lo que este test protegía antes y SIGUE siendo cierto: la fila real de
    // `rr_hub_access` manda sobre el global_role. El bug viejo era `esAdmin ||
    // fila` con `rol: esAdmin ? 'owner'`, que veía a un admin global como owner
    // en clientes donde no tenía fila. Eso no volvió.
    //
    // Lo que SÍ cambió el 2026-10-02 es la puerta: `abiertos` ya no se filtra
    // por fila, porque sin cookie `rolPorProyecto` salía vacío y los cuatro
    // clientes caían a `cerrados`. MEDIDO en producción: la raíz decía
    // "Todavía no tienes un cliente abierto" con todo dado de alta.
    //
    // Entonces el rol por defecto NO es `owner` ni `sin_rol`: es
    // `client_viewer`, el mismo de los visitantes. La fila da el rol si la hay;
    // si no, lectura. Ver un cliente no es escribir en él: eso lo sigue
    // decidiendo `rr_hub_access` en el guard.
    const data = leer('lib/data.ts');
    const bloque = data.slice(data.indexOf('export async function getClientesDeLaPersona'));
    // El bug viejo era `esAdmin || fila` con `rol: esAdmin ? 'owner'`, que veía a
    // un admin global como owner donde no tenía fila. Eso no vuelve.
    expect(bloque).not.toMatch(/esAdmin/);
    // El rol sale de la fila cuando existe, y esa fila manda.
    expect(bloque).toMatch(/rolPorProyecto\.get\(p\.id\)/);
    // S3 (2026-11-17): sin fila el rol es el del resolvedor real. `owner` es
    // solo para el super-admin; cualquier otro perfil es `client_viewer`, que en
    // `flow.ts` no está en `PUEDE_EDITAR`. Un `?? 'owner'` daría dirección a
    // quien solo puede mirar.
    expect(bloque).toMatch(/esSuperAdmin\(sesion\.email\)\s*\?\s*'owner'\s*:\s*'client_viewer'/);
    expect(bloque).not.toMatch(/\?\?\s*'owner'/);
  });

  it('ya no hay clientes cerrados dentro del catálogo', () => {
    // S3: la exclusión la hace `catalogoIncluye` antes de armar la lista, y el
    // rol ya no cierra la navegación. Un cliente del catálogo sin fila se abre
    // en `client_viewer`; por eso `cerrados` queda vacío en vez de seguir
    // apartando clientes que la API ya acepta.
    const data = leer('lib/data.ts');
    const bloque = data.slice(data.indexOf('export async function getClientesDeLaPersona'));
    const iAbiertos = bloque.indexOf('const abiertos');
    const iCerrados = bloque.indexOf('const cerrados');
    expect(iCerrados).toBeGreaterThan(iAbiertos);
    const seccionCerrados = bloque.slice(iCerrados, bloque.indexOf('return {'));
    // Vacío, no recalculado por fila de acceso.
    expect(seccionCerrados).toMatch(/const cerrados[^=]*=\s*\[\]/);
    expect(seccionCerrados).not.toMatch(/slugsAbiertos/);
    // Y los abiertos son el catálogo entero, sin recorte por fila.
    const seccionAbiertos = bloque.slice(iAbiertos, iCerrados);
    expect(seccionAbiertos).not.toMatch(/\.filter\(/);
  });

  it('el candado NO se pinta cuando no hay cerrados', () => {
    // S3: `getClientesDeLaPersona` ya no devuelve cerrados, así que el bloque
    // sobra en el caso normal. Se queda el markup (con su candado y sus dos
    // motivos) por si algún cliente del catálogo vuelve a quedar fuera, pero
    // detrás de la condición: sin cerrados, el desplegable no ensena un
    // separador vacío ni un "NO PUEDES ABRIRLOS" que ya no es verdad.
    const componente = leer('components/selector-cliente.tsx');
    expect(componente).toMatch(/cerrados\.length > 0 &&/);
    expect(componente).toContain('NO PUEDES ABRIRLOS');
    expect(componente).toMatch(/\{cerrados\.map\(/);
    // Los dos textos siguen existiendo y son distintos: uno habla de permisos y
    // el otro de que falta la puerta.
    expect(componente).toMatch(/Todav[ií]a no tiene c[oó]digo de entrada/);
    expect(componente).toMatch(/Tu correo no tiene acceso/);
  });

  it('la lista de clientes NO vuelve a escribirse en el codigo', () => {
    // Este test existia para que la lista corta siguierauhaciendose cargo. Con la
    // puerta abierta ya no hay lista: la responde la base. Si alguien la vuelve a
    // escribir a mano, BOGA y Satiro volveran a quedar fuera sin avisar, que es
    // exactamente como se rompió la primera vez.
    const c = codigo('app/api/cambiar-cliente/route.ts');
    expect(c).not.toMatch(/CLIENTES_CONOCIDOS/);
    expect(c).toMatch(/clienteExiste/);
  });
});

/**
 * El rol que se emite al cambiar de cliente, medido en la RESPUESTA.
 *
 * S3 (odd/tasks/cambio-cliente-perfiles.md): un perfil activo del equipo puede
 * cambiar a cualquier cliente visible del catálogo. El rol se resuelve como en
 * `project-guard.ts`: la fila real manda; sin fila, el super-admin entra como
 * `owner` y cualquier otro perfil válido como `client_viewer`. Nunca se inventa
 * `owner`, y un perfil inválido sigue recibiendo 403.
 *
 * RED medido antes del arreglo: super-admin y miembro sin fila recibían 403
 * «No tienes acceso a ese cliente» aunque el selector ya ofrecía el cliente.
 */
type PerfilFalso = {
  id: string;
  email: string;
  full_name: string | null;
  is_team_member: boolean;
  is_active: boolean;
};

type AccesoFalso = {
  role_in_project: string;
  project: { slug: string } | Array<{ slug: string }>;
};

/**
 * Un PostgREST de mentira: encadena como el real y aplica los filtros que la
 * ruta pidió, así el test mide el cruce de verdad (`user_id`, `slug`, correo)
 * en vez de confiar en que la consulta lo dice.
 */
function baseFalsa(datos: {
  proyectos: string[];
  perfil: PerfilFalso | null;
  accesos: AccesoFalso[];
}) {
  const from = (tabla: string) => {
    const filtros: Array<[string, unknown]> = [];
    const resolver = () => {
      if (tabla === 'rr_hub_projects') {
        const slug = String(filtros.find(([columna]) => columna === 'slug')?.[1] ?? '');
        return { data: datos.proyectos.includes(slug) ? { slug } : null, error: null };
      }
      if (tabla === 'rr_hub_access') {
        const user_id = filtros.find(([columna]) => columna === 'user_id')?.[1];
        const filas = datos.perfil && user_id === datos.perfil.id ? datos.accesos : [];
        return { data: filas, error: null };
      }
      const email = String(filtros.find(([columna]) => columna === 'email')?.[1] ?? '').toLowerCase();
      const coincide = datos.perfil && datos.perfil.email.toLowerCase() === email;
      return { data: coincide ? datos.perfil : null, error: null };
    };
    const cadena = {
      select: () => cadena,
      eq: (columna: string, valor: unknown) => { filtros.push([columna, valor]); return cadena; },
      ilike: (_columna: string, valor: unknown) => { filtros.push(['email', valor]); return cadena; },
      maybeSingle: async () => resolver(),
      then: (listo: (valor: unknown) => unknown) => Promise.resolve(resolver()).then(listo),
    };
    return cadena;
  };
  return { from } as unknown as Awaited<ReturnType<typeof createServiceClient>>;
}

const quienEsMock = vi.mocked(quienEs);
const servicioMock = vi.mocked(createServiceClient);

const PERFIL_MIEMBRO: PerfilFalso = {
  id: 'p-maria',
  email: 'maria@equipo.co',
  full_name: 'María Pérez',
  is_team_member: true,
  is_active: true,
};

const cambiar = (proyecto: string) =>
  cambiarCliente(
    new Request('http://localhost/api/cambiar-cliente', {
      method: 'POST',
      body: JSON.stringify({ proyecto }),
    }) as unknown as Parameters<typeof cambiarCliente>[0],
  );

function responderCon(datos: { perfil: PerfilFalso | null; accesos: AccesoFalso[] }, email: string) {
  const falso = baseFalsa({ proyectos: ['wundeer', 'candilejas'], perfil: datos.perfil, accesos: datos.accesos });
  servicioMock.mockResolvedValue(falso);
  quienEsMock.mockResolvedValue({ email, nombre: 'Nombre de la cookie', proyecto: 'wundeer' });
}

const cookieDe = (respuesta: Response) => {
  const valor = (respuesta as { cookies?: { get: (n: string) => { value: string } | undefined } })
    .cookies?.get(NOMBRE_COOKIE)?.value;
  return valor ? leerSesion(valor) : null;
};

describe('cambiar de cliente con un perfil válido (S3)', () => {
  beforeEach(() => {
    quienEsMock.mockReset();
    servicioMock.mockReset();
  });

  it('un super-admin sin fila entra como owner, y la cookie se firma igual', async () => {
    // RED medido: con `direccion@equipo.co` sin fila en `rr_hub_access`, la ruta
    // devolvía 403 «No tienes acceso a ese cliente» mientras `project-guard.ts`
    // ya lo resolvía como `owner`.
    responderCon({ perfil: { ...PERFIL_MIEMBRO, id: 'p-dir', email: 'direccion@equipo.co' }, accesos: [] }, 'direccion@equipo.co');

    const respuesta = await cambiar('candilejas');

    expect(respuesta.status).toBe(200);
    expect(await respuesta.json()).toEqual({
      success: true,
      proyecto: 'candilejas',
      rol: 'owner',
      desde: 'wundeer',
      nombre: 'María Pérez',
    });
    // S4: la cookie lleva el mismo correo y nombre, y el slug de destino.
    expect(cookieDe(respuesta)).toMatchObject({
      email: 'direccion@equipo.co',
      nombre: 'María Pérez',
      proyecto: 'candilejas',
    });
  });

  it('un miembro sin fila entra como client_viewer, no como owner', async () => {
    // RED medido: mismo 403. Y el rol tiene que ser HONESTO: `client_viewer` no
    // está en `PUEDE_EDITAR` (`flow.ts`), así que cambiar de cliente abre la
    // navegación y no la escritura. Inventar `owner` aquí sería conceder de más.
    responderCon({ perfil: PERFIL_MIEMBRO, accesos: [] }, 'maria@equipo.co');

    const respuesta = await cambiar('candilejas');

    expect(respuesta.status).toBe(200);
    expect(await respuesta.json()).toEqual({
      success: true,
      proyecto: 'candilejas',
      rol: 'client_viewer',
      desde: 'wundeer',
      nombre: 'María Pérez',
    });
    expect(cookieDe(respuesta)).toMatchObject({ email: 'maria@equipo.co', proyecto: 'candilejas' });
  });

  it('con fila real manda la fila, aunque sea super-admin', async () => {
    // PRESERVE: la fila de `rr_hub_access` sigue decidiendo el rol del destino.
    responderCon({
      perfil: { ...PERFIL_MIEMBRO, id: 'p-dir', email: 'direccion@equipo.co' },
      accesos: [{ role_in_project: 'creator', project: [{ slug: 'candilejas' }] }],
    }, 'direccion@equipo.co');

    const respuesta = await cambiar('candilejas');

    expect(respuesta.status).toBe(200);
    expect(await respuesta.json()).toEqual({
      success: true,
      proyecto: 'candilejas',
      rol: 'creator',
      desde: 'wundeer',
      nombre: 'María Pérez',
    });
    expect(cookieDe(respuesta)).toMatchObject({ email: 'direccion@equipo.co', proyecto: 'candilejas' });
  });

  it('un perfil fuera del equipo o desactivado sigue recibiendo 403 y sin cookie', async () => {
    // Lo que NO se abre: la puerta sigue exigiendo perfil activo y del equipo.
    const casos = [
      { perfil: { ...PERFIL_MIEMBRO, is_team_member: false }, error: 'Tu cuenta existe pero no eres del equipo.' },
      { perfil: { ...PERFIL_MIEMBRO, is_active: false }, error: 'Tu fila está desactivada, así que no puedes cambiar de cliente.' },
    ];

    for (const { perfil, error } of casos) {
      quienEsMock.mockReset();
      servicioMock.mockReset();
      responderCon({ perfil, accesos: [] }, 'maria@equipo.co');

      const respuesta = await cambiar('candilejas');

      expect(respuesta.status).toBe(403);
      expect(await respuesta.json()).toEqual({ error });
      // Sin cookie nueva: un rechazo no cambia de cliente a nadie.
      expect(cookieDe(respuesta)).toBeNull();
    }
  });

  it('volver al mismo cliente sigue siendo un no-op sin cookie nueva', async () => {
    // PRESERVE (S4): pulsar el cliente que ya está abierto no es cambiar nada.
    quienEsMock.mockResolvedValue({ email: 'maria@equipo.co', nombre: 'María Pérez', proyecto: 'wundeer' });
    servicioMock.mockResolvedValue(baseFalsa({ proyectos: ['wundeer'], perfil: PERFIL_MIEMBRO, accesos: [] }));

    const respuesta = await cambiar('wundeer');

    expect(respuesta.status).toBe(200);
    expect(await respuesta.json()).toEqual({ success: true, proyecto: 'wundeer', rol: null });
    expect(cookieDe(respuesta)).toBeNull();
  });
});
