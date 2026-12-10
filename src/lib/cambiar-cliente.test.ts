import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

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
    expect(ruta).toMatch(/rol:\s*choice\.role/);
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
    expect(bloque).toMatch(/row\?\.is_active\s*\?\s*await supabase\.from\('rr_hub_access'\)/);
    expect(bloque).toMatch(/fallarSiHubo\(grants\.error,\s*'getClientesDeLaPersona'\)/);
  });

  it('uses explicit grants or verified RR membership without inventing owner', () => {
    const src = leer('lib/data.ts').split('export async function getClientesDeLaPersona')[1].split('export async function')[0];
    expect(src).toContain('rrBrandAccess(policy,explicit.get(project.id))');
    expect(src).toMatch(/rol:access\.role\?\?'client_viewer'/);
    expect(src).not.toMatch(/\?\?\s*'owner'/);
  });
  it('does not give a signed-in client a selectable brand without scoped access', () => {
    const src = leer('lib/data.ts').split('export async function getClientesDeLaPersona')[1].split('export async function')[0];
    expect(src).toContain('if(access.canSwitch||project.slug===sesion?.proyecto||(!sesion&&catalogoIncluye(project.slug)))');
    expect(src).toContain('verified:sesion?.rrVerified===true');
  });
});
