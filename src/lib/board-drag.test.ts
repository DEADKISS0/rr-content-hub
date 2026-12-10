import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { allowedTransitions, STATUS_ORDER, type RoleKey } from '@/lib/flow';
import { BOARD_COLUMNS } from '@/lib/queues';
import { destinoDelDrop } from '@/lib/board-drag';
import { transitionIdeaStatus } from '@/lib/workspace-client';

/**
 * Arrastrar una tarjeta a otra columna del tablero.
 *
 * El riesgo de esta función no es que no mueva nada: es que invente un destino.
 * Una columna agrupa VARIOS estados (`IDEAS` son cinco), así que "soltar en
 * IDEAS" no dice a qué estado va la pieza. El destino solo es honesto cuando
 * `allowedTransitions(role, from)` produce EXACTAMENTE UN estado que viva en esa
 * columna. Con cero candidatos el movimiento no existe; con dos, la columna no
 * sabe qué pedir y elegir uno sería decidir por la persona — y la decisión que
 * se tomara no sería la que el motor permite.
 *
 * La autoridad de qué movimientos existen es `allowedTransitions` (`flow.ts`), y
 * las columnas son `BOARD_COLUMNS` (`queues.ts`). Aquí no se escribe ninguna
 * lista de estados: si se escribiera, el tablero y la API podrían contar
 * historias distintas, que es el fallo que este repo ya pagó varias veces.
 */

const columna = (key: string) => {
  const encontrada = BOARD_COLUMNS.find((c) => c.key === key);
  if (!encontrada) throw new Error(`No existe la columna ${key}`);
  return encontrada.statuses as readonly string[];
};

describe('el destino del drop sale del motor de flujo', () => {
  it('cruza de columna cuando hay un solo estado posible', () => {
    // `script_approved` solo puede ir a `in_production`, y ese estado vive en
    // PRODUCCIÓN. Es el caso normal: una pieza que avanza de columna.
    //
    // Los estados se nombran en constantes, uno por línea: `verify:states`
    // prohíbe dos literales de estado en la misma línea porque así es como
    // aparecen las listas escritas a mano. Acá no hay lista: hay casos.
    const guionAprobado = 'script_approved';
    const rodaje = 'in_production';
    expect(destinoDelDrop('owner', guionAprobado, columna('production'))).toBe(rodaje);
    // La misma pieza, soltada en su propia columna, no tiene destino ahí.
    expect(destinoDelDrop('owner', guionAprobado, columna('scripts'))).toBeNull();
  });

  it('el cliente también arrastra lo que el cliente puede mover', () => {
    // `client_approver` es quien aprueba: `pending_approval → approved`. Si esto
    // devolviera null, el cliente vería el arrastre y el servidor lo aceptaría
    // (o al revés), que es el «botón que responde 403» de siempre.
    const alCliente = 'pending_approval';
    const aprobada = 'approved';
    expect(destinoDelDrop('client_approver', alCliente, columna('scripts'))).toBe(aprobada);
    // Y el atajo de descartar, que también es suyo.
    const descartada = 'closed';
    expect(destinoDelDrop('client_approver', alCliente, columna('closed'))).toBe(descartada);
  });

  it('cerrar una pieza publicada tiene destino; una cerrada no tiene ninguno', () => {
    const publicada = 'published';
    const cerrada = 'closed';
    expect(destinoDelDrop('owner', publicada, columna('closed'))).toBe(cerrada);
    // `closed` es terminal: la columna de descartadas no acepta nada más.
    expect(destinoDelDrop('owner', cerrada, columna('ideas'))).toBeNull();
  });

  it('un rol de solo lectura no arrastra nada', () => {
    // `client_viewer` no está en ninguna lista del motor. Devolver un destino
    // aquí sería prometer un movimiento que la API rechaza con 403.
    const alCliente = 'pending_approval';
    for (const column of BOARD_COLUMNS) {
      expect(destinoDelDrop('client_viewer', alCliente, column.statuses)).toBeNull();
    }
  });

  it('una columna sin candidatos no es un destino', () => {
    // `voting` solo sale a `pending_approval` o `internal_review`, los dos en
    // IDEAS. Soltarla en GUIONES no mueve nada, y no puede inventarse `approved`.
    const enVotacion = 'voting';
    expect(destinoDelDrop('creator', enVotacion, columna('scripts'))).toBeNull();
    expect(destinoDelDrop('owner', enVotacion, columna('production'))).toBeNull();
  });

  it('con DOS candidatos en la misma columna no hay drop: es ambiguo', () => {
    // `internal_review` puede ir a `voting` o a `pending_approval`, y las dos
    // viven en IDEAS. Elegir una sería decidir por la persona: el tablero tiene
    // que pedir el movimiento concreto (los botones de la ficha) en vez de
    // adivinar.
    const enRevision = 'internal_review';
    const movimientos = allowedTransitions('owner', enRevision).map((m) => m.to);
    expect(movimientos).toContain('voting');
    expect(movimientos).toContain('pending_approval');
    expect(destinoDelDrop('owner', enRevision, columna('ideas'))).toBeNull();
  });

  it('un estado o una columna que no existen no devuelven destino', () => {
    // `draft` sigue en la base aunque ya no sea el arranque del flujo, así que
    // el tablero puede recibir estados que no están en la tabla. Un `null` es la
    // respuesta honesta: no se mueve.
    expect(destinoDelDrop('owner', 'estado_que_no_existe', columna('ideas'))).toBeNull();
    const guionAprobado = 'script_approved';
    expect(destinoDelDrop('owner', guionAprobado, [])).toBeNull();
  });

  it('nunca devuelve un estado que no esté en la columna destino', () => {
    // Propiedad sobre TODO el tablero real: el resultado, cuando existe, es un
    // estado de esa columna y un movimiento que el rol tiene permitido. Es la
    // regla que impide que una columna mueva una pieza a un estado que no le
    // corresponde, sin repetir la tabla de transiciones en el test.
    let validos = 0;
    for (const col of BOARD_COLUMNS) {
      for (const from of STATUS_ORDER) {
        for (const role of ['owner', 'creator', 'editor', 'publisher', 'client_approver', 'client_viewer'] as RoleKey[]) {
          const destino = destinoDelDrop(role, from, col.statuses as readonly string[]);
          if (destino === null) continue;
          validos += 1;
          expect(col.statuses as readonly string[], `${role}: ${from} → ${destino}`).toContain(destino);
          expect(allowedTransitions(role, from).map((m) => m.to), `${role}: ${from} → ${destino}`).toContain(destino);
        }
      }
    }
    // Y el tablero SÍ tiene drops posibles: si el recorrido no encontrara
    // ninguno, el aserto de arriba pasaría sin haber comprobado nada.
    expect(validos).toBeGreaterThan(0);
  });
});

/**
 * El cableado del tablero.
 *
 * La regla de arriba no sirve de nada si `ProjectMap` no la usa: un helper
 * perfecto que nadie importa es un archivo, no una función. Estos asertos miran
 * el código del tablero porque lo que hay que fijar es una CADENA —rol del
 * servidor → helper → `transitionIdeaStatus` → rollback— y un eslabón que se
 * caiga no rompe el render: simplemente deja de mover cosas, en silencio.
 */
const RAIZ = join(__dirname, '..', '..');
/** El código sin comentarios: acá sobran explicaciones del porqué. */
const codigo = (rel: string) =>
  readFileSync(join(RAIZ, rel), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');

/** Del `<article>` a su cierre: la tarjeta, sin contar caracteres. */
const tarjeta = (fuente: string) => {
  const desde = fuente.indexOf('<article');
  const hasta = fuente.indexOf('</article>', desde);
  return desde < 0 ? '' : fuente.slice(desde, hasta > 0 ? hasta : undefined);
};

describe('el tablero usa el helper y el rol del servidor', () => {
  const mapa = codigo('src/components/project-map.tsx');

  it('ProjectMap recibe `role` OBLIGATORIO y no lo inventa', () => {
    // Sin rol no hay drag: el rol lo resuelve el servidor (`rolEnProyecto`) y
    // una prop opcional dejaría que alguien montara el tablero sin él y el
    // arrastre desapareciera sin avisar.
    expect(mapa).toMatch(/ProjectMap\(\{[^}]*\brole\b[^}]*\}\s*:\s*\{[^}]*\brole:\s*string/);
    expect(mapa).not.toMatch(/role\?:\s*string/);
    // Y se normaliza con `ROLE_KEYS`, que es la lista real de `flow.ts`.
    expect(mapa).toMatch(/ROLE_KEYS\.includes/);
  });

  it('las dos entradas le pasan el rol resuelto por el servidor', () => {
    expect(codigo('src/components/project-dashboard.tsx'))
      .toMatch(/<ProjectMap[^>]*role=\{role\}/);
    // `/ideas` no habla con `ProjectMap` directo: pasa por `IdeasBoard`, que es
    // un passthrough. Las dos piezas tienen que reenviarlo.
    expect(codigo('src/components/ideas-board.tsx'))
      .toMatch(/role: string[\s\S]{0,200}role=\{role\}/);
    const pagina = codigo('src/app/[projectSlug]/ideas/page.tsx');
    expect(pagina).toContain('rolEnProyecto');
    expect(pagina).toMatch(/role=\{veredicto\.rol\}/);
  });

  it('la columna valida el drop con el helper, no con una lista propia', () => {
    expect(mapa).toContain('destinoDelDrop(activeRole');
    // El estado de la tarjeta NO se escribe a mano: sale de `allowedTransitions`
    // por dentro del helper. Si apareciera acá una lista de estados, habría dos.
    expect(mapa).not.toMatch(/\.to ===|statuses\.includes\('\w+'\)/);
    // El destino que se manda al servidor es el que devolvió el helper.
    expect(mapa).toMatch(/transitionIdeaStatus\(/);
    expect(mapa).toMatch(/toStatus/);
    expect(mapa).toMatch(/fromStatus/);
  });

  it('el drag vive en un agarre pequeño, no en la tarjeta ni en el enlace', () => {
    // Arrastrar el `<article>` entero (o el `<a>` estirable) rompe el clic que
    // abre la ficha: el navegador convierte cada intento de tocar en un drag.
    expect(mapa).toMatch(/onDragStart=/);
    expect(mapa).toContain("dataTransfer.setData('text/plain', idea.id)");
    const laTarjeta = tarjeta(mapa);
    expect(laTarjeta.length).toBeGreaterThan(0);
    // La etiqueta de apertura del `<article>` —lo que se arrastraría si el drag
    // viviera en la tarjeta— no puede tener `draggable`. El agarre SÍ vive
    // dentro de la tarjeta: por eso se mira la etiqueta, no el bloque entero.
    const apertura = laTarjeta.match(/^<article[\s\S]{0,600}?>/)?.[0] ?? '';
    expect(apertura, 'no se encuentra la etiqueta <article>').toBeTruthy();
    expect(apertura).not.toMatch(/draggable|onDragStart/);
    // El enlace del título tampoco se arrastra.
    const enlace = mapa.match(/href=\{`\/\$\{projectSlug\}\/ideas\/\$\{idea\.id\}`\}[\s\S]{0,400}?>/)?.[0] ?? '';
    expect(enlace).toBeTruthy();
    expect(enlace).not.toMatch(/draggable|onDragStart/);
  });

  it('el optimismo se revierte con el mensaje del servidor', () => {
    expect(mapa).toMatch(/setPendiente/);
    // El mensaje va en una región `role="status"`, que es lo que lo anuncia.
    expect(mapa).toMatch(/role="status"/);
    // Y el error del servidor se pinta tal cual: es el que dice POR QUÉ no se
    // movió (409 por estado viejo, 403 por rol).
    expect(mapa).toMatch(/error/);
    // Éxito = el servidor manda: nada de quedarse con el estado local.
    expect(mapa).toMatch(/router\.refresh\(\)/);
  });

  it('no se puede soltar dos veces la misma pieza', () => {
    // Doble drop = dos eventos en el historial y una transición que ya no
    // existe. El set de «en vuelo» lo corta en el cliente; el servidor lo
    // vuelve a cortar con el 409 de estado.
    expect(mapa).toMatch(/enVuelo\.current\.has\(/);
    expect(mapa).toMatch(/enVuelo\.current\.add\(/);
    expect(mapa).toMatch(/enVuelo\.current\.delete\(/);
  });

  it('hay una alternativa táctil con los MISMOS destinos', () => {
    // En un celular no hay drag nativo. Los botones salen de la misma lista
    // (`destinosValidos`) que hace válido el drop, así que no pueden ofrecer un
    // movimiento que el arrastre no permita, ni al revés.
    expect(mapa).toMatch(/destinosValidos/);
    expect(mapa).toMatch(/<button[\s\S]{0,300}onClick=\{\(\) => void mover\(/);
  });

  it('los campos de perfil no vuelven a los componentes', () => {
    // El servidor los ignora desde T1 (S2), pero mandarlos otra vez volvería a
    // sugerir que el navegador elige la identidad. Se prohíben en el cuerpo.
    for (const rel of [
      'src/components/project-map.tsx',
      'src/components/idea-actions.tsx',
      'src/components/collaboration-enhanced.tsx',
      'src/components/vote-quick.tsx',
    ]) {
      const fuente = codigo(rel);
      expect(fuente, rel).not.toMatch(/\b(actorProfile|voterProfile|authorProfile)\s*:/);
    }
  });
});

describe('el override vive hasta que el servidor lo confirma', () => {
  const mapa = codigo('src/components/project-map.tsx');
  const mover = mapa.slice(mapa.indexOf('const mover'), mapa.indexOf('}, [activeRole'));

  it('guarda `from` y `to`, y solo se aplica mientras el servidor siga en `from`', () => {
    // Sin el `from` no se puede saber si el estado del servidor es el viejo
    // (todavía no llegó el refresh) o uno nuevo de otra persona.
    expect(mapa).toMatch(/useState<Record<string, \{ from: string; to: string \}>>/);
    expect(mover).toMatch(/\{ from: desde, to: toStatus \}/);
    expect(mapa).toMatch(/idea\.status === pedido\.from/);
  });

  it('el éxito NO lo borra: lo borra el ajuste cuando `ideas` trae otro estado', () => {
    // Borrarlo en el `finally` devolvía la tarjeta a la columna vieja antes del
    // refresh y dejaba arrastrarla otra vez con un `fromStatus` que ya no existe.
    expect(mover).not.toMatch(/delete copia\[idea\.id\]/);
    expect(mapa).toMatch(/if \(ideas !== ideasPrevias\) \{[\s\S]{0,120}podarPedidos\(ideas\)/);
    expect(mapa).toMatch(/idea\.status !== pedido\.from[\s\S]{0,160}delete limpio\[idea\.id\]/);
  });

  it('el error lo borra de inmediato, con mensaje, y el `finally` libera el in-flight', () => {
    const ramaError = mover.slice(mover.indexOf('if (error)'));
    expect(ramaError).toMatch(/olvidar\(idea\.id\)/);
    expect(ramaError).toMatch(/setAviso\(`No se movió/);
    expect(mover).toMatch(/\.finally\(\(\) => \{[\s\S]{0,200}enVuelo\.current\.delete\(idea\.id\)/);
  });
});

/**
 * Una sola regla de drop para todo el tablero.
 *
 * El tablero excluía la columna donde la pieza ya estaba, en DOS sitios
 * (`destinosValidos` y `onDrop`), aunque `destinoDelDrop` ya devuelve `null`
 * cuando no hay exactamente un candidato. Esa exclusión no protegía de nada
 * —el helper no inventa destinos— y sí borraba movimientos reales: una columna
 * agrupa VARIOS estados, así que pasar de uno a otro SIN cambiar de columna es
 * un movimiento que el motor permite. La tarjeta quedaba sin agarre y sin
 * botón táctil, y el resaltado prometía un drop que `onDrop` después
 * descartaba en silencio (S1, S2).
 */
describe('una sola regla de drop para todo el tablero', () => {
  const mapa = codigo('src/components/project-map.tsx');
  /** `destinosValidos`: de su declaración a la de `mover`. */
  const destinos = mapa.slice(mapa.indexOf('const destinosValidos'), mapa.indexOf('const mover'));
  /** El cuerpo de `onDrop`: del manejador al movimiento que dispara. */
  const alSoltar = (() => {
    const desde = mapa.indexOf('onDrop={(event)');
    const hasta = mapa.indexOf('void mover(idea, destino)', desde);
    return desde < 0 || hasta < 0 ? '' : mapa.slice(desde, hasta);
  })();

  it('mover dentro de la MISMA columna con un solo candidato sí da destino', () => {
    // `draft` e `internal_review` los dos viven en IDEAS y el motor ofrece un
    // único destino: soltar ahí ES un movimiento. Excluir la columna de origen
    // dejaba esta tarjeta sin agarre ni botones, que es lo que se reportó como
    // «no me deja cambiar el estado arrastrando» (S1, S2).
    const borrador = 'draft';
    const revision = 'internal_review';
    expect(destinoDelDrop('owner', borrador, columna('ideas'))).toBe(revision);
  });

  it('la lista de destinos de la tarjeta no excluye la columna de origen', () => {
    expect(destinos, 'no se encuentra `destinosValidos`').toContain('destinoDelDrop(activeRole');
    // Un `.filter` por `statuses.includes(idea.status)` sobre `BOARD_COLUMNS` es
    // la exclusión redundante: dejaba la tarjeta sin agarre, sin resaltado y
    // sin botón para los movimientos intra-columna que el motor permite.
    expect(destinos, '`destinosValidos` sigue descartando la columna donde ya está la pieza')
      .not.toMatch(/includes\(idea\.status\)/);
  });

  it('el drop tampoco vuelve a excluir la columna de origen', () => {
    expect(alSoltar, 'no se encuentra el cuerpo de `onDrop`').toContain('setArrastrando(null)');
    // Este guard era la segunda copia de la misma exclusión: si la lista de
    // destinos y el drop no comparten regla, el navegador acepta el drop y el
    // movimiento se pierde sin decir nada (S2).
    expect(alSoltar, '`onDrop` repite la exclusión que `destinoDelDrop` ya resuelve')
      .not.toMatch(/includes\(idea\.status\)/);
  });

  it('la MISMA regla decide agarre, resaltado, onDragOver, onDrop y botones', () => {
    // Cuatro sitios, una función: `destinosValidos` (agarre + botones),
    // resaltado de la columna, `onDragOver` y `onDrop`. Si alguno dejara de
    // preguntarle al helper, habría otra vez dos reglas para el mismo gesto.
    const llamadas = mapa.match(/destinoDelDrop\(activeRole/g) ?? [];
    expect(llamadas.length).toBeGreaterThanOrEqual(4);
  });

  it('la ambigüedad sigue sin destino: dos estados en la columna, ni drop ni botón', () => {
    // Quitar la exclusión de la columna propia NO puede convertir un ambiguo en
    // un destino elegido por el tablero: elegir uno sería decidir por la
    // persona, y no necesariamente el que el motor permite.
    const enRevision = 'internal_review';
    const movimientos = allowedTransitions('owner', enRevision).map((m) => m.to);
    expect(movimientos).toContain('voting');
    expect(movimientos).toContain('pending_approval');
    expect(destinoDelDrop('owner', enRevision, columna('ideas'))).toBeNull();
    // Y el componente no elige por su cuenta entre los candidatos: el único que
    // decide es el helper.
    expect(destinos).not.toMatch(/allowedTransitions|\[0\]/);
  });

  it('el arrastre lleva solo el id y el servidor revalida', () => {
    // El navegador manda la intención, no la autoridad: un solo `setData`, con
    // el id de la pieza y nada más (S4).
    expect(mapa.match(/dataTransfer\.setData\(/g) ?? []).toHaveLength(1);
    expect(mapa).toContain("dataTransfer.setData('text/plain', idea.id)");
    // Y la API vuelve a comprobar el rol y el destino con `allowedTransitions`
    // y relee el estado real de la fila: si cambió, 409 (S4).
    const api = codigo('src/app/api/workspace/[action]/route.ts');
    expect(api).toMatch(/allowedTransitions\(role, from\)\.some\(/);
    expect(api).toMatch(/\.select\('status'\)[\s\S]{0,300}current\.status !== from[\s\S]{0,120}409/);
  });
});

describe('el movimiento se cierra pase lo que pase', () => {
  // Los dos estados salen del motor (`allowedTransitions` sobre `STATUS_ORDER`).
  // Escribirlos a mano era una segunda tabla de transiciones, y `verify:states`
  // prohíbe dos literales de estado en la misma línea por esa misma razón.
  const pares = STATUS_ORDER.flatMap((from) => allowedTransitions('owner', from).map((movimiento) => ({ from, to: movimiento.to })));
  const par = pares[0];
  const mover = () => transitionIdeaStatus({ ideaId: 'idea-1', fromStatus: par.from, toStatus: par.to, note: '', role: 'owner' });
  afterEach(() => vi.unstubAllGlobals());
  it('`mover` atrapa el rechazo y no suelta el in-flight antes de tiempo', () => {
    const mapa = codigo('src/components/project-map.tsx');
    const cuerpo = mapa.slice(mapa.indexOf('const mover'), mapa.indexOf('}, [activeRole'));
    expect(cuerpo).toMatch(/\.catch\(/);
    expect(cuerpo).toMatch(/\.finally\(\(\) => \{[\s\S]{0,200}enVuelo\.current\.delete\(idea\.id\)/);
  });
  it('ni `{}` ni un rechazo son un éxito; `success: true` sí', async () => {
    expect(pares.length, 'el motor no ofrece ningún movimiento de owner').toBeGreaterThan(0);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })));
    expect((await mover()).error).toBeTruthy();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    expect((await mover()).error).toBeTruthy();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"success":true}', { status: 200 })));
    expect((await mover()).error).toBeUndefined();
  });
});
