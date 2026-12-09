import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

/**
 * El cliente de Wundeer tiene que poder APROBAR desde su perfil, sin sesión de
 * Google. MEDIDO 2026-10-04 con el dedo a 390 px: abría la ficha de O6
 * («ESPERANDO AL CLIENTE») y la columna de acción decía «SIN ACCIÓN DISPONIBLE».
 * No había botón. Santiago: «asegúrate de que el perfil de los dos de Wundeer
 * puedan entrar desde esos perfiles y poder aprobar».
 *
 * Eran DOS fallos encadenados, y con el primero arreglado el segundo seguía
 * dando 403 — por eso este test mira los dos:
 *
 * 1. El botón no salía. La ficha recibe `rolEnProyecto()` del servidor, que
 *    corre antes de que exista el perfil elegido: ese perfil vive en
 *    `localStorage`. Sin sesión, el guard cae a `client_viewer` (ver
 *    `AUTH_ENABLED = true` en `lib/mode.ts`), y `IdeaActions` oculta todo lo que
 *    ese rol no puede hacer.
 * 2. El botón habría sido rechazado aunque saliera. `rr_hub_access` tenía a los
 *    dos clientes como `client_viewer` (solo lectura), y la transición de
 *    `pending_approval` exige `client_approver`.
 *
 * La regla que queda fija: el rol sale SIEMPRE de la fila de la base. Ni el
 * cuerpo de la petición ni una variable del navegador conceden un permiso.
 */

const RUTA_API = 'src/app/api/workspace/[action]/route.ts';
const RUTA_FICHA = 'src/components/idea-actions.tsx';
const RUTA_CLIENTE = 'src/lib/workspace-client.ts';
const RUTA_FLUJO = 'src/lib/flow.ts';

const leer = (ruta: string) => readFileSync(new URL(`../../${ruta}`, import.meta.url), 'utf8');
/**
 * El código sin comentarios.
 *
 * Los asertos de ausencia (`no lee actorProfile`) tienen que mirar código: este
 * archivo y la ruta explican en sus comentarios por qué se fueron esos campos,
 * y un test que lee comentarios se pone en rojo por la explicación.
 */
const codigo = (ruta: string) => leer(ruta).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

describe('el cliente aprueba desde su propio perfil', () => {
  it('el servidor resuelve el rol con la cookie firmada, nunca con el cuerpo', () => {
    const api = codigo(RUTA_API);
    // MEDIDO 2026-10-04: `body.actorProfile` era una identidad DECLARADA por
    // quien pedía el permiso. Con el correo de otra persona en el cuerpo se
    // actuaba como ella. El cuerpo ya no participa: se ignora sin romper al
    // navegador viejo que todavía lo mande.
    expect(api).not.toMatch(/body\.actorProfile/);
    expect(api).not.toMatch(/body\.role\b/);
    expect(api).not.toContain('roleForPerfilElegido');
    // Y el rol sale de `rr_hub_access` a través del MISMO resolvedor que usa la
    // página (`rolEnProyecto`): una sola historia para pantalla, API y votos.
    expect(api).toContain('rolEnProyecto');
  });

  it('resolverRol exige la identidad de la cookie y no resuelve sin ella', () => {
    const api = codigo(RUTA_API);
    const desde = api.indexOf('async function resolverRol');
    expect(desde).toBeGreaterThan(-1);
    const cuerpo = api.slice(desde, api.indexOf('\n}', desde));
    expect(cuerpo).toMatch(/if \(!ctx\.userId \|\| !ctx\.email\) return null/);
    expect(cuerpo).toContain('rolEnProyecto(projectId)');
    // `sin_rol` no es un rol de `flow.ts`: no puede conceder nada.
    expect(cuerpo).toMatch(/veredicto\.rol === 'sin_rol' \? null : veredicto\.rol/);
  });

  it('la ficha pregunta su rol en vez de quedarse con el de la prop', () => {
    const ficha = leer(RUTA_FICHA);
    expect(ficha).toContain("postWorkspaceAction('mi-rol'");
    expect(ficha).toContain('rolServidor');
    // El rol del servidor TIENE que ganarle al de la prop; si se invirtiera,
    // volvería el «SIN ACCIÓN DISPONIBLE» de siempre.
    expect(ficha).toContain('const rolEfectivo = rolServidor ?? role');
    expect(ficha).toMatch(/const activeRole = \(ROLE_KEYS\.includes\(rolEfectivo/);
  });

  it('el cambio de perfil vuelve a preguntar el rol', () => {
    const ficha = leer(RUTA_FICHA);
    // Sin esto, elegir «Cliente Wundeer 1» con la ficha abierta no quita el
    // «SIN ACCIÓN DISPONIBLE» hasta que se recarga a mano.
    //
    // MEDIDO: la versión anterior de esta aserción era `toContain('suscribirPerfil')`
    // y NO moría — al revertir la llamada, el `import` seguía en el archivo y el
    // test pasaba igual. Un test que sobrevive a la reversión no vigila nada, así
    // que ahora mira la LLAMADA, con su desuscripción al lado: quitar cualquiera
    // de las dos lo tumba.
    expect(ficha).toMatch(/const quitar = suscribirPerfil\(\(\) => \{ void preguntar\(\); \}\)/);
    expect(ficha).toMatch(/return \(\) => \{ vivo = false; quitar\(\); \}/);
  });

  it('la transición no manda perfil: la identidad va en la cookie', () => {
    // El contrato de `transitionIdeaStatus` no cambia (idea, estados, nota,
    // rol); lo que se fue es el perfil en el cuerpo. Mandarlo era dejar que el
    // navegador eligiera con qué identidad se movía la pieza.
    const cliente = codigo(RUTA_CLIENTE);
    expect(cliente).toContain("postWorkspaceAction('transition'");
    expect(cliente).not.toMatch(/actorProfile/);
  });

  it('la regla del flujo NO se ablanda: aprobar sigue siendo del cliente', () => {
    const flujo = leer(RUTA_FLUJO);
    // La puerta lógica queopened todo el cliente la arregla:
    // `client_approver` puede, `client_viewer` no. Si alguien cambiara esto a
    // `roles: 'all'`, cualquiera aprobaría y este test se cae.
    expect(flujo).toMatch(/pending_approval:[\s\S]{0,400}label: 'APROBAR IDEA'[\s\S]{0,120}roles: 'client'/);
    expect(flujo).toMatch(/if \(option\.roles === 'client'\) return role === 'client_approver'/);
  });
});
