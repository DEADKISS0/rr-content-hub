/**
 * Los pilares de estrategia de un cliente: el dato que escribe una persona.
 *
 * POR QUÉ EXISTE ESTE MÓDULO
 *
 * La pantalla de estrategia de Fase 0 mide PROCESO y no dice nada de pilares,
 * público objetivo ni metas —no las inventa— porque no había tabla que las
 * tuviera. Fase 2 agrega `rr_hub_strategy_pillars`, y con la tabla aparece el
 * problema contrario: qué se acepta, qué se recorta y qué se rechaza antes de
 * escribir una fila. Estas dos funciones son la única respuesta:
 *
 *   `validarPilar`  la frontera de escritura. La ruta corre con service role,
 *                   que salta el RLS, así que esta validación es lo único que
 *                   hay entre un cuerpo de petición y la base.
 *   `pilarDeFila`   la frontera de lectura. Normaliza lo que viene de la base
 *                   (espacios, metas imposibles) sin inventar valores.
 *
 * LO QUE NO HACE: no hay estrategia automática. Ninguna función de aquí deriva
 * un pilar, un público ni una meta de las piezas del banco; si una persona no lo
 * escribió, no existe, y la pantalla lo dice con `SIN_PILARES`. Es la misma
 * regla que ya sostiene `estrategia-map.ts`.
 *
 * Los límites viven aquí y en ningún otro sitio: la ruta, el formulario y la
 * base no repiten los números.
 */

/** Tope de caracteres por campo de texto. */
export const LIMITES_PILAR = {
  pilar: 80,
  audiencia: 120,
  funnel_stage: 60,
  cadence: 60,
  notas: 1000,
} as const;

/** El entero más grande que cabe en la columna `integer` de Postgres. */
const META_MAXIMA = 2147483647;

/** Lo que la pantalla dice cuando el cliente no tiene ninguna fila. */
export const SIN_PILARES = 'sin pilares cargados';

export type EntradaPilar = {
  pilar?: unknown;
  audiencia?: unknown;
  funnel_stage?: unknown;
  cadence?: unknown;
  target_count?: unknown;
  notas?: unknown;
};

/** Los campos tal como se guardan: los opcionales vacíos son `null`. */
export type PilarNormalizado = {
  pilar: string;
  audiencia: string | null;
  funnel_stage: string | null;
  cadence: string | null;
  target_count: number | null;
  notas: string | null;
};

/** Una fila de `rr_hub_strategy_pillars`, normalizada. */
export type PilarEstrategia = PilarNormalizado & {
  id: string;
  project_id: string;
  created_at: string;
  updated_at: string;
};

export type ResultadoPilar = { ok: true; pilar: PilarNormalizado } | { ok: false; error: string };

/**
 * Lo que la pantalla necesita de un pilar.
 *
 * Los nombres no coinciden con las columnas a propósito: la pantalla los rotula
 * en castellano («para quién», «etapa», «meta») y `estrategia-map.test.ts` tiene
 * un cerrojo que prohíbe escribir la palabra del público objetivo en el
 * componente del mapa, para que nadie vuelva a inventarlo ahí. El mapeo vive
 * aquí, en un solo sitio, y no se repite en el componente.
 */
export type PilarEnPantalla = {
  id: string;
  nombre: string;
  paraQuien: string | null;
  etapa: string | null;
  cadencia: string | null;
  meta: number | null;
  notas: string | null;
};

/**
 * Texto recortado, o `null` si no hay texto.
 *
 * `undefined` (campo que no vino), `null`, `''` y `'   '` significan lo mismo en
 * la base: no hay dato. Un `''` guardado se leería como «hay algo» en cualquier
 * comparación floja.
 */
export function textoONull(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  const texto = valor.trim();
  return texto.length ? texto : null;
}

/**
 * Un entero de la base, o `null` si la columna no tiene uno usable.
 *
 * Del lado de la lectura no se lanza nada: una fila vieja o tocada a mano con
 * `-2` en la meta se enseña sin meta, no como `NaN` en pantalla.
 */
function enteroDeLaBase(valor: unknown): number | null {
  const numero = typeof valor === 'number' ? valor : typeof valor === 'string' && /^-?\d+$/.test(valor.trim()) ? Number(valor.trim()) : NaN;
  if (!Number.isInteger(numero) || numero < 0 || numero > META_MAXIMA) return null;
  return numero;
}

/** Un campo de texto del cuerpo, con su tipo, su tope y su mensaje. */
function campoTexto(
  valor: unknown,
  nombre: string,
  maximo: number,
): { ok: true; valor: string | null } | { ok: false; error: string } {
  if (valor === null || valor === undefined) return { ok: true, valor: null };
  if (typeof valor !== 'string') return { ok: false, error: `${nombre} tiene que ser texto.` };
  const texto = valor.trim();
  if (!texto) return { ok: true, valor: null };
  if (texto.length > maximo) return { ok: false, error: `${nombre} no puede pasar de ${maximo} caracteres.` };
  return { ok: true, valor: texto };
}

/**
 * La meta de volumen: entero, cero o más, o vacía.
 *
 * Se acepta como número y como el texto que entrega el formulario, porque el
 * `input` de un formulario manda `'4'`. Se rechaza el decimal en vez de
 * redondearlo: redondear una meta es cambiar lo que la persona escribió.
 */
function validarMeta(valor: unknown): { ok: true; valor: number | null } | { ok: false; error: string } {
  if (valor === null || valor === undefined) return { ok: true, valor: null };
  const bruto = typeof valor === 'string' ? valor.trim() : valor;
  if (bruto === '') return { ok: true, valor: null };

  const numero =
    typeof bruto === 'number' ? bruto : typeof bruto === 'string' && /^-?\d+$/.test(bruto) ? Number(bruto) : NaN;
  if (!Number.isInteger(numero)) return { ok: false, error: 'La meta de volumen tiene que ser un número entero.' };
  if (numero < 0) return { ok: false, error: 'La meta de volumen no puede ser negativa.' };
  if (numero > META_MAXIMA) return { ok: false, error: `La meta de volumen no puede pasar de ${META_MAXIMA}.` };
  return { ok: true, valor: numero };
}

/**
 * Valida y normaliza el cuerpo del alta de un pilar.
 *
 * Devuelve el mensaje exacto que la API responde como 400: un texto que quien
 * llena el formulario pueda corregir sin adivinar cuál de los siete campos
 * falló.
 */
export function validarPilar(entrada: EntradaPilar | null | undefined): ResultadoPilar {
  const pilar = campoTexto(entrada?.pilar, 'pilar', LIMITES_PILAR.pilar);
  if (!pilar.ok) return pilar;
  // El único campo obligatorio: un pilar sin nombre no es un pilar.
  if (!pilar.valor) return { ok: false, error: 'Falta el pilar.' };

  const audiencia = campoTexto(entrada?.audiencia, 'audiencia', LIMITES_PILAR.audiencia);
  if (!audiencia.ok) return audiencia;
  const funnelStage = campoTexto(entrada?.funnel_stage, 'funnel_stage', LIMITES_PILAR.funnel_stage);
  if (!funnelStage.ok) return funnelStage;
  const cadence = campoTexto(entrada?.cadence, 'cadence', LIMITES_PILAR.cadence);
  if (!cadence.ok) return cadence;
  const notas = campoTexto(entrada?.notas, 'notas', LIMITES_PILAR.notas);
  if (!notas.ok) return notas;

  const meta = validarMeta(entrada?.target_count);
  if (!meta.ok) return meta;

  return {
    ok: true,
    pilar: {
      pilar: pilar.valor,
      audiencia: audiencia.valor,
      funnel_stage: funnelStage.valor,
      cadence: cadence.valor,
      target_count: meta.valor,
      notas: notas.valor,
    },
  };
}

/**
 * Una fila de `rr_hub_strategy_pillars`, normalizada, o `null`.
 *
 * `null` cuando la fila no tiene nombre de pilar. `pilar` es `not null` en la
 * tabla, pero `'   '` también lo es, y una tarjeta sin título en el mapa se lee
 * como un error de la pantalla. Esa fila no se pinta; no se rellena con un texto
 * de reserva, que sería inventarlo.
 */
export function pilarDeFila(fila: Record<string, unknown> | null | undefined): PilarEstrategia | null {
  const pilar = textoONull(fila?.pilar);
  if (!pilar) return null;
  return {
    id: String(fila?.id ?? ''),
    project_id: String(fila?.project_id ?? ''),
    pilar,
    audiencia: textoONull(fila?.audiencia),
    funnel_stage: textoONull(fila?.funnel_stage),
    cadence: textoONull(fila?.cadence),
    target_count: enteroDeLaBase(fila?.target_count),
    notas: textoONull(fila?.notas),
    created_at: String(fila?.created_at ?? ''),
    updated_at: String(fila?.updated_at ?? ''),
  };
}

/**
 * El mapa los pinta tal cual: lo que hay en la base, en el orden en que llega.
 * Un cliente sin filas da una lista vacía y la pantalla dice `SIN_PILARES`.
 */
export function pilaresEnPantalla(pilares: readonly PilarEstrategia[]): PilarEnPantalla[] {
  return pilares.map((pilar) => ({
    id: pilar.id,
    nombre: pilar.pilar,
    paraQuien: pilar.audiencia,
    etapa: pilar.funnel_stage,
    cadencia: pilar.cadence,
    meta: pilar.target_count,
    notas: pilar.notas,
  }));
}
