import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * RR IMAGEN y RR MOTION: el apartado de editar fotos y videos.
 *
 * Pedido literal de Santiago: «necesito que regreses el apartado de poder
 * editar fotos y videos al content hub, el rr image y rr motion». No hay nada
 * que restaurar —no existía `public/editors` ni estas rutas—, así que la
 * sección se construye sobre el editor que YA está verificado dentro de la
 * ficha (`EditorEmbebido` + `src/lib/editor-embebido.ts`).
 *
 * Lo que este archivo fija, y por qué cada cosa puede romperse sin que nadie lo
 * note:
 *
 *   1. Las dos entradas de la barra. Un enlace escrito con la ruta a mano se ve
 *      perfecto en el cliente con el que se probó y da 404 en los otros tres,
 *      porque el prefijo del cliente lo pone `enlace()`.
 *   2. Los dos modos y nada más. Un `modo` libre en la URL no revienta: pinta
 *      una pantalla del editor que no corresponde a ningún archivo.
 *   3. El contrato de guardado. `/api/subir` exige proyecto, pieza, etapa y
 *      etiqueta de versión; si la pantalla nueva inventa otro camino, el
 *      archivo se sube y no aparece en ninguna ficha.
 *
 * Se lee el fuente y no se levanta un navegador por la misma razón que
 * `celular-se-ve-bien.test.ts`: esto se puede afirmar con expresiones sobre los
 * archivos, y una prueba que necesita navegador no se corre en cada push.
 */
const RAIZ = join(__dirname, '..', '..');
const leer = (rel: string) => readFileSync(join(RAIZ, rel), 'utf8');

const BARRA = 'src/components/workspace-shell.tsx';
const PAGINA = 'src/app/[projectSlug]/editar/[modo]/page.tsx';
const EDITOR = 'src/components/rr-editor-page.tsx';
const SIN_CLIENTE = 'src/app/editar/[modo]/page.tsx';

/** Los literales de una condición, para leer el conjunto de modos que acepta. */
const literalesDe = (fuente: string) =>
  [...fuente.matchAll(/'([a-z_]+)'/g)].map((encontrado) => encontrado[1]);

/** La guarda que manda a 404 lo que no es un modo: `if (…modo…) notFound()`. */
const guardaDeModo = (fuente: string) => /if \(([^)]*modo[^)]*)\)\s*(?:\{\s*)?notFound\(\)/.exec(fuente);

describe('RR IMAGEN y RR MOTION se ven en la barra del workspace', () => {
  it('las dos entradas están, con su nombre y su ruta', () => {
    const barra = leer(BARRA);
    expect(barra).toContain("'RR IMAGEN'");
    expect(barra).toContain("'RR MOTION'");
    expect(barra).toContain("'/editar/foto'");
    expect(barra).toContain("'/editar/video'");
  });

  it('son entradas de navegación con la misma forma que las demás', () => {
    const barra = leer(BARRA);
    // `enlace()` recibe {label, path, help, icon}: una entrada sin `help` se
    // pinta sin el texto que dice a dónde va, y sin `icon` queda un hueco.
    for (const etiqueta of ['RR IMAGEN', 'RR MOTION']) {
      const entrada = new RegExp(`\\{[^}]*label: '${etiqueta}'[^}]*\\}`).exec(barra);
      expect(entrada, `falta la entrada ${etiqueta} en la barra`).not.toBeNull();
      expect(entrada![0]).toMatch(/path: '\/editar\/(foto|video)'/);
      expect(entrada![0]).toMatch(/help: '/);
      expect(entrada![0]).toMatch(/icon: '/);
    }
  });

  it('el prefijo del cliente sale de enlace() y el modo activo de la ruta actual', () => {
    const barra = leer(BARRA);
    // Con el href escrito a mano las dos entradas dan 404 en los otros clientes.
    expect(barra).toContain('/${slug}${item.path}');
    expect(barra).toMatch(/pathname\.startsWith\(href\)/);
  });

  it('las dos entradas se pintan con enlace(), no con un <Link> suelto', () => {
    const barra = leer(BARRA);
    const grupo = /const EDICION:[\s\S]*?\n\];/.exec(barra);
    expect(grupo, 'las dos entradas no están en un grupo de la barra').not.toBeNull();
    expect(grupo![0]).toContain("'RR IMAGEN'");
    expect(grupo![0]).toContain("'RR MOTION'");
    expect(barra).toMatch(/\{EDICION\.map\(enlace\)\}/);
    // Un `<Link>` con la ruta escrita a mano se salta el prefijo del cliente.
    expect(barra).not.toMatch(/<Link[^>]*\/editar\/(foto|video)/);
  });

  it('las entradas que ya había siguen ahí', () => {
    const barra = leer(BARRA);
    for (const etiqueta of ['EL TABLERO', 'LAS PIEZAS', 'ESPERA RESPUESTA', 'EL PLAN', 'EN MARCHA', 'LO PUBLICADO']) {
      expect(barra, `desapareció ${etiqueta} de la barra`).toContain(`'${etiqueta}'`);
    }
  });
});

describe('las dos páginas dedicadas', () => {
  it('aceptan foto y video, y ningún otro modo', () => {
    const pagina = leer(PAGINA);
    const guarda = guardaDeModo(pagina);
    expect(guarda, 'la página no valida el modo antes de pintar').not.toBeNull();
    expect(new Set(literalesDe(guarda![1]))).toEqual(new Set(['foto', 'video']));
  });

  it('un modo que no existe y un cliente que no existe son 404', () => {
    const pagina = leer(PAGINA);
    expect(pagina).toContain("from 'next/navigation'");
    expect(pagina).toContain('getProject(projectSlug)');
    expect((pagina.match(/notFound\(\)/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });

  it('entrega el editor al componente de cliente con el modo ya resuelto', () => {
    const pagina = leer(PAGINA);
    expect(pagina).toContain("from '@/components/rr-editor-page'");
    expect(pagina).toMatch(/<RREditorPage[\s\S]*modo=\{modo\}/);
  });
});

describe('el editor de la sección reutiliza el de la ficha', () => {
  it('no inventa otro editor: monta EditorEmbebido en el modo pedido', () => {
    const editor = leer(EDITOR);
    expect(editor).toContain("from '@/components/editor-embebido'");
    expect(editor).toMatch(/<EditorEmbebido/);
    expect(editor).toMatch(/modo=\{modo\}/);
  });

  it('solo deja elegir un archivo del tipo correcto', () => {
    const editor = leer(EDITOR);
    expect(editor).toContain('image/*');
    expect(editor).toContain('video/*');
    // Y el tipo elegido se comprueba contra el modo: un PDF en RR IMAGEN no se
    // abre, y un `.mov` en RR IMAGEN tampoco.
    expect(editor).toContain('modoDeArchivo(');
  });

  it('guarda por el camino que ya existe, con el contrato de la ficha', () => {
    const editor = leer(EDITOR);
    expect(editor).toContain("from '@/lib/workspace-client'");
    expect(editor).toMatch(/uploadAsset\(\{[\s\S]{0,400}\}\)/);
    for (const campo of ['projectSlug', 'ideaId', 'stage', 'versionLabel']) {
      expect(editor, `a uploadAsset le falta ${campo}`).toMatch(new RegExp(`${campo}:`));
    }
    // El mismo endpoint de siempre: ni una ruta de subida nueva.
    expect(leer('src/lib/workspace-client.ts')).toContain("fetch('/api/subir'");
  });
});

describe('la ruta sin cliente no adivina el cliente', () => {
  it('redirige al cliente con el que se entró, usando la sesión del hub', () => {
    const pagina = leer(SIN_CLIENTE);
    expect(pagina).toContain("from '@/lib/quien-es'");
    expect(pagina).toContain('quienEs()');
    expect(pagina).toContain('/${sesion.proyecto}/editar/${modo}');
    expect(pagina).toMatch(/redirect\(/);
  });

  it('tampoco deja pasar un modo que no existe', () => {
    const pagina = leer(SIN_CLIENTE);
    const guarda = guardaDeModo(pagina);
    expect(guarda, 'la ruta sin cliente no valida el modo').not.toBeNull();
    expect(new Set(literalesDe(guarda![1]))).toEqual(new Set(['foto', 'video']));
  });
});
