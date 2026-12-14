'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useMemo, useRef, useState } from 'react';
import { actGroup, daysSince, statusMeta, ROLE_KEYS, STATUS_LABEL, TONE_CLASS, type RoleKey, type WorkflowStatus } from '@/lib/flow';
import { destinoDelDrop } from '@/lib/board-drag';
import { transitionIdeaStatus } from '@/lib/workspace-client';
import { fechaEs, cuantoPara } from '@/lib/fecha-salida';
import { VoteQuick } from './vote-quick';
import { BOARD_COLUMNS } from '@/lib/queues';
import { BoardControls, type BoardFilters } from './board-controls';
import { StartHere } from './start-here';
import { ContentTypeTabs } from './content-type-tabs';
import { OrigenTabs, type OrigenTab } from './origen-tabs';
import { IdeaOrigenTag } from '@/components/idea-origen';
import { StatusBadge } from './status-badge';
import { ActorChip, Chip } from './ui/chips';
import { EmptyState } from './ui/empty-state';
import { Icon } from './ui/icons';
import { briefState } from './ui/meter';
import { formatOf } from './ui/cover';
import { PublicationPreview } from './ui/preview';
import { KIND_ICON, referenceSource } from '@/lib/reference';
import { IdeaCoverFrame } from './ui/idea-cover-frame';
import type { IdeaCover as IdeaCoverAsset } from '@/lib/idea-cover';
import { FichaLateral, usePiezaAbierta, clickAbreFicha } from './ficha-lateral';
import { BarraLote } from './barra-lote';

export type BoardIdea = {
  /** MEDIDO 2026-10-01: la fecha de salida llega del servidor desde el PR #18;
   *  sin declararla aquí, este componente no podía leerla. */
  due_at?: string | null;
  /**
   * Conteo de la votación, MEDIDO lo mismo: el botón de la tarjeta tiene que
   * mostrar "faltan 2 de 3", y para eso necesita el número al pintar. Si no
   * viene, el botón saldría en cero y la tarjeta mentiría más de lo que ya
   * mentía.
   */
  aFavor?: number;
  enContra?: number;
  id: string;
  code?: string | null;
  title: string;
  description?: string | null;
  objective?: string | null;
  content_type?: string | null;
  category?: string | null;
  /** `manual` la escribio una persona, `asistente` la genero Hermes. */
  origen?: string | null;
  status: string;
  priority?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  reference_url?: string | null;
  reference_urls?: unknown;
  /**
   * Portada real de la pieza (`rr_hub_assets` con `asset_stage = 'reference_brief'`,
   * elegida por `cover_asset_id`). Llega desde `getIdeas`; si es `null` la tarjeta
   * pinta el marco de marca con el título.
   */
  cover_asset?: IdeaCoverAsset;
  camera_brief?: string | null;
  talent_brief?: string | null;
  edit_brief?: string | null;
  script_content?: string | null;
  /** Cómo se produce: `grabado` (cámara y rodaje) o `ia` (se genera). Sin dato = grabado. */
  production_mode?: string | null;
};

/** Filtro de la portada y del tablero: se graba, con IA o todo. */
export type ModoFiltro = 'all' | 'grabado' | 'ia';
const MODOS: { key: ModoFiltro; label: string; icono: string }[] = [
  { key: 'all', label: 'Todo', icono: '◎' },
  { key: 'grabado', label: 'Se graba', icono: '🎥' },
  { key: 'ia', label: 'Con IA', icono: '✨' },
];
const modoDe = (idea: BoardIdea): 'grabado' | 'ia' => (idea.production_mode === 'ia' ? 'ia' : 'grabado');

type ContentTypeFilter = 'all' | 'organic' | 'paid';
function matches(idea: BoardIdea, filters: BoardFilters, contentType: ContentTypeFilter, origen: OrigenTab, modo: ModoFiltro = 'all'): boolean {
  if (modo !== 'all' && modoDe(idea) !== modo) return false;
  const query = filters.query.trim().toLowerCase();
  if (query) {
    const haystack = [idea.code, idea.title, idea.category, idea.description, idea.objective]
      .filter(Boolean)
      .join(' '));
    if (!palabras.every((palabra) => haystack.includes(palabra))) return false;
  }
  if (filters.phase !== 'all') {
    const column = BOARD_COLUMNS.find((item) => item.key === filters.phase);
    if (!column || !(column.statuses as readonly string[]).includes(idea.status)) return false;
  }
  if (filters.act !== 'all' && actGroup(idea.status as WorkflowStatus) !== filters.act) return false;
  // MEDIDO 2026-10-02: filtro por arista. La categoría ya venía en la idea y
  // en el buscador de texto, pero no se podía filtrar por ella.
  if (filters.category !== 'all' && idea.category !== filters.category) return false;
  if (contentType !== 'all' && idea.content_type !== contentType) return false;
  // Santiago, 2026-09-30: separar de un vistazo lo que monta el equipo de lo que
  // monta Hermes. `undefined` se cuenta como manual: lo que no declara origen es
  // de una persona, que es como lo trata la base.
  if (origen !== 'all' && (idea.origen ?? 'manual') !== origen) return false;
  return true;
}

/**
 * Mapa de producción del proyecto.
 *
 * Jerarquía de la pantalla, de arriba a abajo: guía del flujo (dónde estoy y
 * qué sigue) → controles (buscar, filtrar, ver) → las piezas. Los botones se
 * recortaron a lo mínimo: crear vive en el header del shell y en los estados
 * vacíos, no repetido en cada sección. Cada filtro tiene un solo lugar.
 */
export function ProjectMap({ ideas, projectSlug, role, inicial }: { ideas: BoardIdea[]; projectSlug: string; role: string; inicial?: { modo?: ModoFiltro; etapa?: string } }) {
  const router = useRouter();
  // La portada manda `?modo=…&etapa=…`: el tablero abre ya filtrado por lo que
  // se eligió allí (cliente → tipo → etapa).
  const etapaInicial = BOARD_COLUMNS.some((c) => c.key === inicial?.etapa) ? (inicial!.etapa as string) : 'all';
  const [filters, setFilters] = useState<BoardFilters>({ query: '', phase: etapaInicial, act: 'all', view: 'map', category: 'all' });
  const [modo, setModo] = useState<ModoFiltro>(inicial?.modo ?? 'all');
  const [contentType, setContentType] = useState<ContentTypeFilter>('all');
  const [origen, setOrigen] = useState<OrigenTab>('all');
  const onChange = (next: Partial<BoardFilters>) => setFilters((current) => ({ ...current, ...next }));

  /**
   * El rol con el que se puede arrastrar.
   *
   * Llega del servidor y NO se inventa acá: es el mismo `rolEnProyecto` que
   * resuelve la API, así que el arrastre ofrece exactamente lo que la transición
   * va a aceptar. Se normaliza con `ROLE_KEYS` (la lista real de `flow.ts`) en
   * vez de con una lista de roles escrita a mano; fuera de esa lista, solo
   * lectura. Es el mismo narrowing que hace la ficha (`idea-actions.tsx`).
   */
  const activeRole = (ROLE_KEYS.includes(role as RoleKey) ? role : 'client_viewer') as RoleKey;

  /**
   * Estado optimista del movimiento.
   *
   * `pendiente[idea.id]` es el destino que se pidió. Mientras esté ahí, la
   * tarjeta se pinta en la columna destino como si ya se hubiera movido: soltar
   * una pieza y esperar dos segundos a que vuelva el servidor se siente roto.
   *
   * Guarda las DOS puntas (`from` y `to`). Se borra cuando el servidor deja de
   * mostrar `from` —llegó el destino, u otro movimiento de otra persona— y de
   * inmediato si la petición falla. El `from` es lo que permite distinguir un
   * servidor todavío viejo de un servidor que ya cambió de estado.
   */
  const [pendiente, setPendiente] = useState<Record<string, { from: string; to: string }>>({});
  const [aviso, setAviso] = useState('');
  /**
   * La pieza que se está arrastrando.
   *
   * Hace falta en estado porque `onDragOver` NO puede leer `dataTransfer` (el
   * navegador lo esconde durante el arrastre, por seguridad). Y es lo que deja
   * iluminar solo las columnas que de verdad aceptan esta pieza.
   */
  const [arrastrando, setArrastrando] = useState<{ id: string; status: string } | null>(null);
  /**
   * Las piezas con un movimiento en vuelo.
   *
   * Un `Set` en un `ref` y no en estado: no se pinta, y un segundo drop de la
   * misma tarjeta tiene que verlo en el acto, sin esperar un render. El servidor
   * vuelve a cortar el doble movimiento con el 409 de estado.
   */
  const enVuelo = useRef(new Set<string>());

  // La tarjeta se pinta con el estado que pidió el usuario, no con el de la
  // última lectura del servidor. Un solo punto de override: el resto del
  // componente sigue leyendo `idea.status` y ve el estado optimista.
  //
  // Se aplica SOLO mientras el servidor siga en el estado del que salió: en
  // cuanto llega otro (el destino, u otro movimiento de otra persona) el pedido
  // ya no describe nada y no se pinta.
  const enMovimiento = useMemo(() => {
    const vigentes: Record<string, string> = {};
    for (const idea of ideas) {
      const pedido = pendiente[idea.id];
      if (pedido && idea.status === pedido.from) vigentes[idea.id] = pedido.to;
    }
    return vigentes;
  }, [ideas, pendiente]);
  const conPendiente = useMemo(
    () => ideas.map((idea) => (enMovimiento[idea.id] ? { ...idea, status: enMovimiento[idea.id] } : idea)),
    [ideas, enMovimiento],
  );
  const visible = useMemo(() => conPendiente.filter((idea) => matches(idea, filters, contentType, origen, modo)), [conPendiente, filters, contentType, origen, modo]);

  /** Borra el pedido de una pieza. */
  const olvidar = useCallback((ideaId: string) => {
    setPendiente((actual) => { const copia = { ...actual }; delete copia[ideaId]; return copia; });
  }, []);

  /**
   * Descarta los pedidos que el servidor ya resolvió.
   *
   * Un pedido vale mientras `ideas` siga mostrando el estado del que salió.
   * Cuando llega cualquier otro —el destino esperado, o un movimiento de otra
   * persona— se borra: dejarlo vivo lo volvería a aplicar más adelante sobre
   * datos que ya no son los suyos.
   */
  const podarPedidos = useCallback((lista: BoardIdea[]) => {
    setPendiente((actual) => {
      let limpio: Record<string, { from: string; to: string }> | null = null;
      for (const idea of lista) {
        const pedido = actual[idea.id];
        if (pedido && idea.status !== pedido.from) {
          limpio = limpio ?? { ...actual };
          delete limpio[idea.id];
        }
      }
      return limpio ?? actual;
    });
  }, []);
  // Ajuste en render, no en un efecto: es el patrón que React documenta para
  // «estado que depende de una prop que cambió», y un `setState` dentro de un
  // efecto dispara renders en cascada (la regla `set-state-in-effect` del repo
  // lo prohíbe). Cuando `ideas` cambia —otro estado del servidor— los pedidos
  // que ya no salen del viejo se descartan antes de pintar.
  const [ideasPrevias, setIdeasPrevias] = useState(ideas);
  if (ideas !== ideasPrevias) {
    setIdeasPrevias(ideas);
    podarPedidos(ideas);
  }

  /**
   * Los movimientos que esta tarjeta puede hacer, por columna.
   *
   * Es la MISMA lista para el arrastre y para los botones táctiles: el drop es
   * válido si la columna aparece aquí, y los botones son estos. Una sola regla
   * (`destinoDelDrop` → `allowedTransitions`), dos formas de dispararla.
   *
   * Se excluye la columna donde la pieza YA está: soltar sobre tu propia columna
   * no es un movimiento, y en una columna de varios estados `destinoDelDrop`
   * podría devolver un estado hermano que nadie pidió.
   */
  const destinosValidos = (idea: BoardIdea) =>
    BOARD_COLUMNS
      .filter((column) => !(column.statuses as readonly string[]).includes(idea.status))
      .map((column) => ({ column, to: destinoDelDrop(activeRole, idea.status, column.statuses) }))
      .filter((destino): destino is { column: (typeof BOARD_COLUMNS)[number]; to: WorkflowStatus } => destino.to !== null);

  /**
   * Mueve una pieza y deja el tablero coherente pase lo que pase.
   *
   * El cuerpo va sin perfiles: desde T1 la identidad y el rol salen de la cookie
   * firmada, y `role` aquí es solo la comprobación local de la interfaz. El
   * servidor decide de nuevo con la suya.
   */
  const mover = useCallback(async (idea: BoardIdea, toStatus: WorkflowStatus) => {
    if (enVuelo.current.has(idea.id)) return;
    const desde = idea.status as WorkflowStatus;
    if (desde === toStatus) return;
    enVuelo.current.add(idea.id);
    setPendiente((actual) => ({ ...actual, [idea.id]: { from: desde, to: toStatus } }));
    setAviso('');
    const { error } = await transitionIdeaStatus({
      ideaId: idea.id,
      fromStatus: desde,
      toStatus,
      // La nota queda en el historial: es lo que explica después que el
      // movimiento salió del tablero y no de la ficha.
      note: `Movimiento desde el tablero: ${STATUS_LABEL[desde]} → ${STATUS_LABEL[toStatus]}.`,
      role: activeRole,
    }).catch(() => ({ error: 'No se pudo contactar al servidor.' })).finally(() => {
      enVuelo.current.delete(idea.id);
    });
    if (error) {
      // Error: la tarjeta vuelve YA a su columna, sin esperar al refresh.
      olvidar(idea.id);
      setAviso(`No se movió · ${error}`);
      return;
    }
    // Éxito: el override se queda hasta que `ideas` traiga otro estado. Así la
    // tarjeta no vuelve a la columna vieja ni se puede arrastrar de nuevo con un
    // `fromStatus` que el servidor ya no tiene.
    router.refresh();
    setAviso(`✓ ${STATUS_LABEL[toStatus]}.`);
  }, [activeRole, olvidar, router]);

  const waitingClient = ideas.filter((idea) => actGroup(idea.status as WorkflowStatus) === 'cliente').length;
  // MEDIDO 2026-10-01: `waitingClient` son las que esperan al CLIENTE, que no es
  // lo mismo que las que se votan. Las de `<details>` son las de `voting`, y son
  // las unicas que traen el boton A FAVOR. Contarlas bien es lo que hace que el
  // desplegable abra solo y el contador diga la verdad.
  const enVotacion = ideas.filter((idea) => idea.status === 'voting').length;
  // MEDIDO 2026-10-02: el conteo de cada arista, para que los botones de la
  // barra digan cuántas hay y no solo el nombre. Se cuenta sobre TODO el banco,
  // no sobre lo ya filtrado: si no, al elegir una arista las demásuzzarían a 0
  // y el filtro quedaría sin salida.
  const aristas = useMemo(() => {
    const cuenta = new Map<string, number>();
    for (const idea of ideas) {
      if (!idea.category) continue;
      cuenta.set(idea.category, (cuenta.get(idea.category) ?? 0) + 1);
    }
    return [...cuenta.entries()]
      .map(([valor, n]) => ({ valor, n }))
      .sort((a, b) => b.n - a.n || a.valor.localeCompare(b.valor));
  }, [ideas]);
  // MEDIDO 2026-10-01: con `open={...}` SOLO como prop, el primer render abre
  // pero despues React deja de respetarlo (el <details> ya quedo "tocado" por el
  // usuario o por el navegador). Con estado propio el desplegable se puede
  // abrir solo de verdad y ademas el usuario lo puede cerrar a voluntad.
  // 2026-12-14, Santiago: el tablero escondido detrás de una línea de texto
  // hacía la pantalla «súper difícil de navegar». Ahora llega abierto siempre y
  // se puede plegar a mano.
  const [todasAbiertas, setTodasAbiertas] = useState<boolean | undefined>(true);
  const dirty = filters.query !== '' || filters.phase !== 'all' || filters.act !== 'all' || contentType !== 'all' || origen !== 'all' || modo !== 'all';
  const modoCounts = { all: ideas.length, grabado: ideas.filter((i) => modoDe(i) === 'grabado').length, ia: ideas.filter((i) => modoDe(i) === 'ia').length };

  const counts = {
    all: ideas.length,
    organic: ideas.filter((i) => i.content_type === 'organic').length,
    paid: ideas.filter((i) => i.content_type === 'paid').length,
  };

  // Los conteos de origen salen de `ideas`, no de `visible`: si salieran de
  // `visible`, al elegir "del equipo" el botón de Hermes mostraría 0 y el filtro
  // parecería roto en vez de vacío.Lo que importa es que los dos
  // numeros esten siempre a la vista, se este filtrando o no.
  const origenCounts = {
    all: ideas.length,
    manual: ideas.filter((i) => (i.origen ?? 'manual') === 'manual').length,
    asistente: ideas.filter((i) => i.origen === 'asistente').length,
  };

  return (
    <section aria-labelledby="board-title" className="anim-rise">
      {/* Encabezado puro: solo dice qué es esta zona. Los controles y sus
          conteos viven en UN bloque, la barra de abajo. Antes aquí había un
          botón de cliente y un contador de info faltante que repetían lo que
          la barra y cada tarjeta ya dicen. */}
      <h2 id="board-title" className="sr-only">Tablero de piezas</h2>

      {/* El resultado de un movimiento, en una región viva: es el mensaje del
          servidor el que dice qué pasó (o por qué no), no un texto inventado. */}
      {aviso && (
        <div role="status" className="mb-4 border border-blanco-20 bg-blanco-05 p-3 font-mono text-xs leading-5 text-blanco">
          {aviso}
        </div>
      )}

      {/* Lo primero ya no son 25 tarjetas: es lo que necesita respuesta. */}
      {!esBanco && <StartHere ideas={ideas} projectSlug={projectSlug} />}

      {/* División orgánico / pauta: tabs limpias con conteo real. */}
      {/* 2026-12-14: una sola fila de filtros. La guía de cinco pasos se quitó
          del tablero: las columnas YA son los pasos, con su nombre y su conteo,
          y repetirlas arriba empujaba el tablero fuera de la pantalla. */}
      <div className="rr-filtros mb-4 flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Cómo se produce" className="rr-modo">
          {MODOS.map((m) => (
            <button key={m.key} type="button" role="tab" aria-selected={modo === m.key}
              onClick={() => setModo(m.key)} className="rr-modo-btn">
              <span aria-hidden="true">{m.icono}</span> {m.label} <span className="rr-modo-n">{modoCounts[m.key]}</span>
            </button>
          ))}
        </div>
        <ContentTypeTabs value={contentType} onChange={setContentType} counts={counts} />
        <OrigenTabs value={origen} onChange={setOrigen} counts={origenCounts} />
      </div>

      {/* La barra va FUERA del desplegable a propósito, y NO es sticky. El
          buscador tiene que estar a la vista antes de que nadie abra nada
          (medido 2026-09-27: escondido en un <details> cerrado, quien buscaba
          "O1" tenía que descubrir primero que existía un filtro). Y sin
          `sticky`, escribir no deja un contador flotando sobre un tablero
          cerrado: `dirty` abre el <details> en el mismo gesto. */}
      <BoardControls filters={filters} onChange={onChange} total={ideas.length} shown={visible.length} waiting={waitingClient} aristas={aristas} />
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => (modoLote ? salirDelLote() : setModoLote(true))}
          aria-pressed={modoLote}
          data-testid="modo-lote"
          className={`inline-flex min-h-[44px] items-center gap-2 border px-4 font-mono text-xs tracking-[0.06em] transition-colors ${modoLote ? 'border-blanco bg-blanco text-negro' : 'border-blanco-30 text-blanco-70 hover:border-blanco-60 hover:text-blanco'}`}
        >
          <Icon name="check" size={14} /> {modoLote ? 'SALIR DE LA SELECCIÓN' : 'SELECCIONAR VARIAS'}
        </button>
        <p className="hidden font-mono text-xs text-blanco-50 md:block">
          {modoLote ? 'Toca las piezas que quieras mover juntas.' : 'En escritorio puedes arrastrar una tarjeta a la siguiente columna.'}
        </p>
      </div>

      {/* El trabajo completo sigue aquí, a una línea de distancia. Si alguien
          filtra o busca, se abre solo: no hay que hacer dos gestos.

          MEDIDO 2026-10-01, Santiago: «no esta funcionando muy bien el tema de
          el como se usa». Medido en el navegador: este <details> es el CUARTO
          desplegable de la pantalla y llega cerrado. Los otros tres son «VER
          MÁS», el nombre arriba a la derecha y «VISTA Y RESPONSABLE». Las
          tarjetas con botón de voto quedan dentro, así que quien abre por
          primera vez ve un tablero sin un solo botón de A FAVOR y no sabe que
          tiene que buscar esta línea de texto para votarle a una idea.

          Ahora abre solo cuando hay ideas EN VOTACIÓN, que es exactamente
          cuando la persona fue a mirar qué puede hacer. En cualquier otro
          momento se sigue igual de cerrado, que para el resto del trabajo el
          resumen de arriba es lo que se lee. */}
      <details
        open={dirty || todasAbiertas}
        onToggle={(e) => setTodasAbiertas((e.currentTarget as HTMLDetailsElement).open)}
        className="group/todas rr-tablero"
        data-tablero-ideas="si"
      >
        <summary className="rr-tablero-toggle">
          <Icon name="chevron" size={13} className="transition-transform group-open/todas:rotate-180" />
          Tablero · {ideas.length} piezas
          {enVotacion > 0 && (
            <span className="rr-pill-mostaza ml-auto">
              {enVotacion} para votar
            </span>
          )}
        </summary>
        <div className="pt-1">

      {filters.view === 'map' ? (
        <div key={`map-${filters.phase}`} className={`view-in rr-kanban grid gap-3 ${filters.phase === 'all' ? 'lg:grid-cols-2 xl:grid-cols-4' : 'xl:grid-cols-2'}`}>
          {BOARD_COLUMNS.filter((column) => filters.phase === 'all' || column.key === filters.phase).map((column, index) => {
            const items = visible.filter((idea) => (column.statuses as readonly string[]).includes(idea.status));
            const originalIndex = BOARD_COLUMNS.findIndex((item) => item.key === column.key);
            const filtered = filters.query !== '' || filters.phase !== 'all' || filters.act !== 'all';
            return (
              <section
                key={column.key}
                aria-label={column.label}
                className={`rr-columna flex min-h-[22rem] flex-col p-3 ${
                  arrastrando && destinoDelDrop(activeRole, arrastrando.status, column.statuses)
                    ? 'outline outline-2 -outline-offset-2 outline-mostaza'
                    : ''
                }`}
                onDragOver={(event) => {
                  // `onDragOver` es el ÚNICO sitio donde el navegador decide si
                  // una columna acepta el drop: sin `preventDefault` aquí,
                  // `onDrop` no llega nunca. Y solo se acepta si el helper da un
                  // destino: 0 candidatos o dos no son un movimiento.
                  if (!arrastrando) return;
                  if (!destinoDelDrop(activeRole, arrastrando.status, column.statuses)) return;
                  event.preventDefault();
                  event.dataTransfer.dropEffect = 'move';
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  const ideaId = event.dataTransfer.getData('text/plain');
                  const idea = conPendiente.find((item) => item.id === ideaId);
                  setArrastrando(null);
                  if (!idea) return;
                  // Soltar en la columna donde ya está no es mover: en una
                  // columna de varios estados el helper podría devolver un
                  // estado hermano que nadie pidió.
                  if ((column.statuses as readonly string[]).includes(idea.status)) return;
                  const destino = destinoDelDrop(activeRole, idea.status, column.statuses);
                  if (!destino) return;
                  void mover(idea, destino);
                }}
              >
                <header className="rr-columna-head mb-3" title={column.plain} data-col={originalIndex + 1}>
                  <h3 className="font-display text-base font-bold text-blanco">{column.label}</h3>
                  <b key={items.length} className="anim-count rr-contador">{items.length}</b>
                </header>

                <div className="space-y-3">
                  {items.map((idea, cardIndex) => {
                    const meta = statusMeta(idea.status);
                    const format = formatOf(idea.category, idea.content_type);
                    const days = daysSince(idea.updated_at ?? idea.created_at);
                    const fecha = fechaEs(idea.due_at);
                    const vencido = cuantoPara(idea.due_at)?.vencido ?? false;
                    const tono = TONE_CLASS[meta.tone];
                    /* MEDIDO 2026-10-05: rótulo de red unificado. La regla de
                       qué red es (Instagram, TikTok, Drive…) vive en
                       `@/lib/reference`, con test; acá solo se pasa el resultado.
                       `reference_urls` es un array y `reference_url` un string: la
                       idea puede traer cualquiera de los dos. */
                    const refUrl = idea.reference_url
                      ?? (Array.isArray(idea.reference_urls) && idea.reference_urls.length
                        ? String(idea.reference_urls[0])
                        : null);
                    const ref = referenceSource(refUrl);
                    const rotuloReferencia = ref
                      ? { icon: KIND_ICON[ref.kind], label: ref.label }
                      : null;
                    // Los destinos de ESTA pieza con ESTE rol: la misma lista
                    // para el arrastre y para los botones táctiles.
                    const destinos = destinosValidos(idea);
                    return (
                      /*
                       * MEDIDO 2026-10-01: esto era un `<Link>` que envolvía toda
                       * la tarjeta. Meterle un botón de voto dentro sería HTML
                       * inválido —no se puede anidar un `<button>` en un `<a>`— y
                       * el navegador lo sube de nivel y rompe la tarjeta entera.
                       *
                       * Por eso ahora la tarjeta es un `<article>`: el enlace se
                       * queda en el código y en el título, que es donde se espera
                       * pinchar para abrir la ficha, y el voto vive abajo como lo
                       * que es: un botón.
                       */
                      <article
                        key={idea.id}
                        className={`idea-card cascade sheen group relative block border border-l-[3px] bg-negro transition-all duration-200 hover:border-blanco-40 ${tono.borderLeft} ${arrastrando === idea.id ? 'opacity-40' : ''} ${seleccion.includes(idea.id) ? 'ring-2 ring-mostaza ring-offset-2 ring-offset-negro' : ''}`}
                        data-pieza={idea.id}
                        draggable={!modoLote && allowedHay(idea.status)}
                        onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', idea.id); setArrastrando(idea.id); }}
                        onDragEnd={() => { setArrastrando(null); setSobre(null); }}
                        style={{ ['--delay' as string]: `${cardIndex * 45}ms` }}
                        className={`idea-card rr-card cascade group relative block border-l-[3px] ${tono.borderLeft}`}
                      >
                        {modoLote && (
                          <button
                            type="button"
                            onClick={() => alternar(idea.id)}
                            aria-pressed={seleccion.includes(idea.id)}
                            aria-label={`Seleccionar ${idea.title}`}
                            data-testid="elegir-pieza"
                            className="absolute inset-0 z-20 flex items-start justify-end p-2"
                          >
                            <span className={`grid h-7 w-7 place-items-center border-2 ${seleccion.includes(idea.id) ? 'anim-pop border-mostaza bg-mostaza text-negro' : 'border-blanco-60 bg-negro/80'}`}>
                              {seleccion.includes(idea.id) && <Icon name="check" size={16} strokeWidth={3} />}
                            </span>
                          </button>
                        )}
                        {/* La portada real mandada sobre la referencia: si la idea
                            tiene un brief que es imagen, se ve; si no, el marco
                            de marca. `PublicationPreview` no se reemplaza, se
                            queda como segunda opción para cuando hay una URL
                            de referencia pero ningún asset de portada. */}
                        {/*
                            MEDIDO 2026-10-05 (feedback de Santiago: «unifica
                            todas las cards, para que todas tengan portada,
                            labels de instagram y el botón de reproducción»).

                            Antes la tarjeta elegía entre DOS componentes: si había
                            asset de portada, `IdeaCoverFrame`, que NO pintaba el
                            rótulo de red; si no, `PublicationPreview`, que sí. En el
                            mismo tablero se veían las dos: unas con «IG» arriba a
                            la izquierda y otras con la foto pelada.

                            Ahora las dos van por el mismo componente. La imagen
                            real manda cuando existe; cuando no, el marco de marca
                            con el rótulo puesto. El rótulo, el aviso de miniatura
                            y el pie son los mismos en las dos rutas.
                          */}
                        <IdeaCoverFrame
                          code={idea.code}
                          title={idea.title}
                          asset={idea.cover_asset}
                          format={format.icon}
                          reference={rotuloReferencia}
                        />
                        <div className="space-y-3 p-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusBadge status={idea.status} compact />
                            {idea.priority === 'high' && <Chip icon="bolt" tone="blanco">ALTA</Chip>}
                            {days !== null && <Chip icon="clock" tone="neutro" title={`Última actividad hace ${days} días`}>{days}D</Chip>}
                            {/* MEDIDO 2026-10-01: la fecha de salida ya llegaba
                                aquí (getIdeas la pide, mapIdea la copia) pero la
                                tarjeta no la pintaba. Este chip es de "hace
                                cuánto NO se mueve", que es otra cosa: por eso va
                                al lado y no encima, para que no se confundan. */}
                            {fecha && <Chip icon="calendar" tone={vencido ? 'mostaza' : 'neutro'} title={`Salida ${fecha}`}>SALIDA {fecha}</Chip>}
                            <Chip icon={format.icon} tone="neutro">{format.label}</Chip>
                            {idea.origen === 'asistente' && <IdeaOrigenTag origen={idea.origen} />}
                          </div>
                          {/* MOVER: el agarre para arrastrar y, para el dedo,
                              los botones con los MISMOS destinos válidos.

                              Va aparte del `<article>` y del `<a>` estirable a
                              propósito: poner `draggable` en la tarjeta o en el
                              enlace convertiría cada intento de abrir la ficha
                              en un arrastre. El agarre es chico y lleva
                              `relative z-10`, como la zona de voto, para quedar
                              por encima del pseudo-elemento del título. */}
                          {destinos.length > 0 && (
                            <div className="relative z-10 flex flex-wrap items-center gap-1.5">
                              <span
                                draggable
                                aria-label="Arrastrar para mover la pieza"
                                title="Arrastra esta pieza a otra columna"
                                onDragStart={(event) => {
                                  event.dataTransfer.setData('text/plain', idea.id);
                                  event.dataTransfer.effectAllowed = 'move';
                                  setArrastrando({ id: idea.id, status: idea.status });
                                }}
                                onDragEnd={() => setArrastrando(null)}
                                className="rr-agarre hidden md:inline-flex"
                              >
                                <span aria-hidden>⋮⋮</span>
                              </span>
                              {destinos.map(({ column, to }) => (
                                <button
                                  key={column.key}
                                  type="button"
                                  onClick={() => void mover(idea, to)}
                                  disabled={enMovimiento[idea.id] !== undefined}
                                  title={`Mover a ${column.label}: ${STATUS_LABEL[to]}`}
                                  // 44 px de alto: es la alternativa TÁCTIL del
                                  // arrastre, y por debajo de eso el dedo la roza
                                  // (la misma medida que se aplicó a las pestañas).
                                  className="rr-mover md:hidden"
                                >
                                  → {column.label}
                                </button>
                              ))}
                            </div>
                          )}
                          {/* MEDIDO 2026-10-04 en 390 px con dedo real: el
                              `after:absolute after:inset-0` de este patron es un
                              *stretched link*: el titulo se estira a toda la
                              tarjeta. En una tarjeta SIN botones es un Patron
                              bonito — toda la caja abre la ficha. En una tarjeta
                              CON BOTONES se come los botones: los 16 «A FAVOR» y
                              «EN CONTRA» de Wundeer tienen encima el enlace del
                              titulo de su propia tarjeta, asi que en el celular
                              no se puede votar. En escritorio el hover lo
                              disimula; con el dedo no hay hover.

                              La correccion NO es quitar el `after`: sin el, la
                              tarjeta entera deja de ser pulsable y se pierde
                              mucho mas de lo que se gana. Es dejar de estirar
                              SOBRE lo que hay botones: `pointer-events-none` en
                              el pseudo-elemento, y `relative z-10` en la zona de
                              voto. El pseudo sigue pintando el hover y el foco,
                              pero deja pasar el dedo a lo que hay debajo. */}
                          <h4 className="font-display text-base font-bold leading-tight text-blanco group-hover:text-blanco-90">
                            <Link
                              href={`/${projectSlug}/ideas/${idea.id}`}
                              className="outline-none after:absolute after:inset-0 after:content-[''] hover:underline"
                              onClick={(e) => { if (clickAbreFicha(e)) { e.preventDefault(); abrirPieza(idea.id); } }}
                              draggable={false}
                            >
                              {idea.title}
                            </Link>
                          </h4>
                          <div className="flex items-center gap-3 pt-1">
                            <ActorChip who={meta.who} />
                          </div>

                          {/* MEDIDO 2026-10-01: 19 ideas carrying `voting` con
                              CERO votos, y el botón de votar solo existía dentro
                              de la ficha. Cero menciones de "votar" en el tablero,
                              en el banco y en aprobaciones. El sistema funcionaba
                              y nadie lo tocaba. */}
                          {/* MEDIDO 2026-10-04: sin `relative z-10` esta zona
                              queda DEBAJO del pseudo-elemento del título, que es
                              `inset-0` sobre toda la tarjeta. Con el dedo,
                              `elementFromPoint` en el botón devuelve el `<a>`
                              del título: el voto se puede VER y no se puede
                              TOCAR. `pointer-events-none` en el pseudo ya deja
                              pasar el dedo; esto pone los botones por encima
                              para que además se vean por encima del hover. */}
                          {idea.status === 'voting' && (
                            <VoteQuick
                              ideaId={idea.id}
                              slug={projectSlug}
                              contenedorClase="relative z-10"
                              inicial={{ aFavor: idea.aFavor ?? 0, enContra: idea.enContra ?? 0 }}
                            />
                          )}
                        </div>
                      </article>
                    );
                  })}
                  {!items.length && (
                    <EmptyState
                      icon={originalIndex === 2 ? 'camera' : originalIndex === 3 ? 'publish' : 'pieces'}
                      title={filtered ? 'Sin piezas con ese filtro.' : 'Todavía no hay piezas aquí.'}
                      hint={filtered ? 'Prueba limpiando los filtros o busca otro código.' : column.plain}
                      action={filtered ? undefined : { href: `/${projectSlug}/ideas/nueva`, label: 'CREAR LA PRIMERA' }}
                    />
                  )}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div key="list-view" className="view-in border border-blanco-20">
          <div className="hidden grid-cols-[6rem_1fr_auto_auto_2px_auto] gap-4 border-b border-blanco-20 px-4 py-2 font-mono text-[10px] uppercase tracking-[0.08em] text-blanco-60 lg:grid">
            <span>Código</span><span>Pieza</span><span>Info</span><span>Espera a</span><span /><span>Estado</span>
          </div>
          {visible.map((idea, rowIndex) => {
            const meta = statusMeta(idea.status);
            const format = formatOf(idea.category, idea.content_type);
            const days = daysSince(idea.updated_at ?? idea.created_at);
            const states = briefState(idea);
            return (
              <Link
                key={idea.id}
                href={`/${projectSlug}/ideas/${idea.id}`}
                onClick={(e) => { if (clickAbreFicha(e)) { e.preventDefault(); if (modoLote) alternar(idea.id); else abrirPieza(idea.id); } }}
                aria-pressed={modoLote ? seleccion.includes(idea.id) : undefined}
                style={{ ['--delay' as string]: `${Math.min(rowIndex, 12) * 28}ms` }}
                className={`idea-row cascade grid grid-cols-1 items-center gap-3 px-4 py-3 transition-colors hover:bg-blanco-05 lg:grid-cols-[6rem_1fr_auto_auto_2px_auto] lg:gap-4 ${seleccion.includes(idea.id) ? 'bg-blanco-05 shadow-[inset_3px_0_0_var(--color-mostaza)]' : ''}`}
              >
                <span className="w-24 shrink-0 overflow-hidden">
                  <PublicationPreview url={idea.reference_url} code={null} title={idea.title} format={format.icon} size="sm" />
                </span>
                <span className="min-w-0">
                  <b className="block truncate font-display text-base font-bold text-blanco">{idea.code ?? 'IDEA'} · {idea.title}</b>
                  <small className="flex flex-wrap items-center gap-x-2 font-mono text-[10px] uppercase tracking-[0.06em] text-blanco-60">
                    <span>{format.label}{days !== null ? ` · ${days}D` : ''}{idea.priority === 'high' ? ' · ALTA' : ''}</span>
                    {idea.origen === 'asistente' && <IdeaOrigenTag origen={idea.origen} />}
                  </small>
                </span>
                <span className="flex items-center gap-1" title="Qué información clave tiene cargada">
                  {states.map((state) => (
                    <span key={state.key} title={state.label} className={`h-4 w-4 border ${state.done ? 'border-blanco-50 bg-blanco-30' : 'border-blanco-30 bg-negro'}`} />
                  ))}
                </span>
                <span className="font-mono text-[10px] text-blanco-60">{meta.who}</span>
                <span className={`block h-4 w-1 shrink-0 ${TONE_CLASS[meta.tone].dot}`} aria-hidden />
                <StatusBadge status={idea.status} compact />
              </Link>
            );
          })}
          {!visible.length && <div className="p-5"><EmptyState icon="search" title="Nada coincide con la búsqueda." hint="Prueba con otro código (O1, P7), título o categoría." /></div>}
        </div>
      )}
        </div>
      </details>
      {modoLote && (
        <BarraLote
          elegidas={ideas.filter((i) => seleccion.includes(i.id))}
          visibles={visible.map((i) => i.id)}
          rol={rol}
          moviendo={moviendo}
          onTodas={(ids) => setSeleccion(ids)}
          onLimpiar={() => setSeleccion([])}
          onSalir={salirDelLote}
          onMover={async (to) => { if (await mover(seleccion, to)) setSeleccion([]); }}
        />
      )}
      {piezaAbierta && !modoLote && (
        <FichaLateral pieza={piezaAbierta} projectSlug={projectSlug} role={role} onCerrar={cerrarPieza} onMover={moverPieza} />
      )}
    </section>
  );
}
