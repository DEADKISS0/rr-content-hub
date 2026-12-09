/**
 * El mapa estratégico de un cliente: qué hay en el proceso, por dónde va y
 * dónde están las brechas.
 *
 * POR QUE EXISTE
 *
 * La pantalla de MÉTRICAS ya cuenta el banco (`graficas.ts`), pero cuenta lo
 * mismo para todo el que la abre: no dice "de este cliente, este tramo está
 * parado y estas piezas no tienen fecha". El encargo pidió un diagrama por
 * cliente con los datos reales de proceso. Este módulo es el armador puro: le
 * entran ideas y votos, salen las cifras; no toca la base, no toca Drive y no
 * inventa nada.
 *
 * LO QUE NO HACE, A PROPOSITO
 *
 * No hay pilares, ni audiencia, ni metas, ni KPIs. No hay tabla que los tenga y
 * escribirlos aquí sería inventar la estrategia del cliente. `metrics` tampoco
 * se lee: MEDIDO 2026-10-03, las 61 ideas la tienen en `{}`, así que graficarla
 * sería pintar ceros como si fueran alcance y conversión. Esto mide PROCESO, y
 * la pantalla lo dice en voz alta.
 *
 * Los repartos reutilizan las series de `graficas.ts` tal cual (arista y tipo de
 * contenido): si se recalcularan aquí, la pantalla de estrategia y la de
 * métricas podrían decir cosas distintas del mismo cliente.
 */
import { PHASES } from './flow';
import {
  graficaOrganicoPauta,
  graficaPorArista,
  type Grafica,
  type IdeaParaGraficas,
} from './graficas';

/**
 * Lo que el mapa necesita de una pieza. Estructural, como `IdeaParaGraficas`:
 * cualquier idea del hub sirve, y los campos que solo usa esta pantalla son
 * opcionales para que un tablero más pobre no rompa el tipo.
 */
export type IdeaParaEstrategia = IdeaParaGraficas & {
  /** `manual` la escribió una persona; `asistente` la montó el asistente. */
  origen?: string | null;
  /** Fecha de salida. Vacía o en blanco cuenta como brecha. */
  due_at?: string | null;
  /** URL de la publicación. Vacía cuenta como brecha si la pieza ya salió. */
  published_url?: string | null;
  reference_urls?: unknown;
};

/** El mismo conteo que devuelve `getVotosDeVarias`: indexado por id de pieza. */
export type VotosParaEstrategia = Readonly<Record<string, { aFavor: number; enContra: number }>>;

export type FaseEstrategia = {
  clave: string;
  etiqueta: string;
  /** Qué pasa en este tramo, tal como lo explica `flow.ts`. */
  detalle: string;
  valor: number;
};

/**
 * Una brecha evidente. `de` es el denominador: "3 sin fecha" no se lee si no se
 * sabe si el banco tiene 4 piezas o 61.
 */
export type Brecha = {
  clave: 'sin-referencia' | 'sin-fecha' | 'sin-enlace';
  etiqueta: string;
  valor: number;
  de: number;
  /** Qué mide exactamente, para que el hueco no se confunda con un fallo. */
  mide: string;
};

export type MapaEstrategia = {
  total: number;
  /** Los tramos del flujo, en su orden, incluidos los que están en cero. */
  fases: FaseEstrategia[];
  /** Repartos: reutiliza las series de `graficas.ts` y suma origen y votos. */
  series: Grafica[];
  votos: { aFavor: number; enContra: number; cambio: number };
  piezas: {
    conFecha: number;
    sinFecha: number;
    publicadas: number;
    conEnlace: number;
    sinEnlace: number;
  };
  brechas: Brecha[];
};

const tieneTexto = (valor: unknown): boolean => typeof valor === 'string' && valor.trim().length > 0;

/**
 * Las referencias de una pieza, sin las que están en blanco.
 *
 * `getIdeas` normaliza `reference_urls` a array, pero el tipo es estructural:
 * una fila que llegue con un string suelto se lee igual en vez de contar como
 * "sin referencia" por un detalle de forma.
 */
function referencias(idea: IdeaParaEstrategia): string[] {
  const bruto = idea.reference_urls;
  if (Array.isArray(bruto)) return bruto.filter(tieneTexto).map(String);
  return tieneTexto(bruto) ? [String(bruto)] : [];
}

/**
 * Los tramos del flujo, en el orden de `PHASES` y con sus rótulos.
 *
 * Se pintan todos, también los que valen cero: MEDIDO 2026-10-03 había CERO
 * piezas publicadas y la pantalla de métricas se veía vacía. Una fase que
 * desaparece se lee como "no aplica"; una fase en cero dice "aquí no hay nada".
 */
function fasesDelMapa(ideas: readonly IdeaParaEstrategia[]): FaseEstrategia[] {
  const cuenta = new Map<string, number>();
  for (const idea of ideas) cuenta.set(idea.status, (cuenta.get(idea.status) ?? 0) + 1);

  return PHASES.map((fase) => ({
    clave: fase.key,
    etiqueta: fase.label,
    detalle: fase.detail,
    valor: (fase.statuses as readonly string[]).reduce((suma, status) => suma + (cuenta.get(status) ?? 0), 0),
  }));
}

/**
 * Quién propuso cada pieza.
 *
 * Misma lectura conservadora que `mapIdea` en `data.ts` y `origenMeta` en
 * `idea-origen.tsx`: solo el valor exacto `asistente` cuenta como asistente.
 * Atribuirle una pieza al asistente sin dato es inventar autoría.
 */
function graficaOrigen(ideas: readonly IdeaParaEstrategia[]): Grafica {
  const asistente = ideas.filter((idea) => idea.origen === 'asistente').length;
  const manual = ideas.length - asistente;
  return {
    clave: 'origen',
    titulo: 'QUIÉN LA PROPUSO',
    mide: 'Piezas por origen: las escribió una persona del equipo o las montó el asistente.',
    vacia: 'Sin piezas todavía.',
    barras: [
      { etiqueta: 'DEL EQUIPO', valor: manual, tono: 'fucsia' },
      { etiqueta: 'POR ASISTENTE', valor: asistente, tono: 'mostaza' },
    ],
    total: ideas.length,
  };
}

/** Los votos por decisión. `cambio` va aparte: frena la pieza, no la aprueba. */
function graficaVotos(votos: MapaEstrategia['votos']): Grafica {
  return {
    clave: 'votos',
    titulo: 'QUÉ DICE LA VOTACIÓN',
    mide: 'Votos emitidos por decisión: a favor, en contra y los que pidieron un cambio. Es lo que decidió el equipo, no cómo rindió la pieza.',
    vacia: 'Nadie ha votado todavía.',
    barras: [
      { etiqueta: 'A FAVOR', valor: votos.aFavor, tono: 'fucsia' },
      { etiqueta: 'EN CONTRA', valor: votos.enContra, tono: 'mostaza' },
      { etiqueta: 'PIDEN CAMBIO', valor: votos.cambio, tono: 'neutro' },
    ],
    total: votos.aFavor + votos.enContra + votos.cambio,
  };
}

/**
 * El mapa completo de un cliente.
 *
 * `votosDeCambio` llega como número suelto porque así lo entrega
 * `getVotosDeCambio` (cuenta los votos de `change` del proyecto cruzando por
 * idea, no por pieza). Los demás votos vienen indexados por id.
 */
export function mapaEstrategia(
  ideas: readonly IdeaParaEstrategia[],
  votos: VotosParaEstrategia,
  votosDeCambio: number,
): MapaEstrategia {
  let aFavor = 0;
  let enContra = 0;
  for (const conteo of Object.values(votos)) {
    aFavor += conteo?.aFavor ?? 0;
    enContra += conteo?.enContra ?? 0;
  }
  const conteoVotos = { aFavor, enContra, cambio: votosDeCambio };

  const conFecha = ideas.filter((idea) => tieneTexto(idea.due_at)).length;
  const publicadas = ideas.filter((idea) => idea.status === 'published');
  const conEnlace = publicadas.filter((idea) => tieneTexto(idea.published_url)).length;
  const sinReferencia = ideas.filter((idea) => referencias(idea).length === 0).length;

  return {
    total: ideas.length,
    fases: fasesDelMapa(ideas),
    series: [
      graficaPorArista(ideas),
      graficaOrganicoPauta(ideas),
      graficaOrigen(ideas),
      graficaVotos(conteoVotos),
    ],
    votos: conteoVotos,
    piezas: {
      conFecha,
      sinFecha: ideas.length - conFecha,
      publicadas: publicadas.length,
      conEnlace,
      sinEnlace: publicadas.length - conEnlace,
    },
    brechas: [
      {
        clave: 'sin-referencia',
        etiqueta: 'SIN REFERENCIA',
        valor: sinReferencia,
        de: ideas.length,
        mide: 'Piezas del banco sin ninguna referencia guardada. Sin referencia no hay de dónde agarrarse para producirla.',
      },
      {
        clave: 'sin-fecha',
        etiqueta: 'SIN FECHA DE SALIDA',
        valor: ideas.length - conFecha,
        de: ideas.length,
        mide: 'Piezas sin fecha de salida (`due_at`). Una pieza sin fecha no se puede planear ni atrasar.',
      },
      {
        clave: 'sin-enlace',
        etiqueta: 'PUBLICADAS SIN ENLACE',
        valor: publicadas.length - conEnlace,
        de: publicadas.length,
        mide: 'Piezas marcadas como publicadas sin la URL de salida. Se dice que salieron, pero no hay dónde verlas.',
      },
    ],
  };
}
