'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { actGroup, daysSince, statusMeta, ROLE_KEYS, TONE_CLASS, type RoleKey, type WorkflowStatus } from '@/lib/flow';
import { boardMove, canMoveBoard, isBoardDestination, type BoardDestination } from '@/lib/board-move';
import { postWorkspaceAction } from '@/lib/workspace-client';
import { fechaEs, cuantoPara } from '@/lib/fecha-salida';
import { VoteQuick } from './vote-quick';
import { BOARD_COLUMNS } from '@/lib/queues';
import { posicionDeColumna, proximoPaso } from '@/lib/flujos-simples';
import { BoardControls, type BoardFilters } from './board-controls';
import { FlowGuide } from './flow-guide';
import { StartHere } from './start-here';
import { ContentTypeTabs } from './content-type-tabs';
import { OrigenTabs, type OrigenTab } from './origen-tabs';
import { IdeaOrigenTag } from '@/components/idea-origen';
import { StatusBadge } from './status-badge';
import { ActorChip, Chip } from './ui/chips';
import { EmptyState } from './ui/empty-state';
import { Icon } from './ui/icons';
import { BriefRail, briefState, SegMeter } from './ui/meter';
import { formatOf } from './ui/cover';
import { PublicationPreview } from './ui/preview';
import { KIND_ICON, referenceSource } from '@/lib/reference';
import { IdeaCoverFrame } from './ui/idea-cover-frame';
import type { IdeaCover as IdeaCoverAsset } from '@/lib/idea-cover';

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
};

type ContentTypeFilter = 'all' | 'organic' | 'paid';
function matches(idea: BoardIdea, filters: BoardFilters, contentType: ContentTypeFilter, origen: OrigenTab): boolean {
  const query = filters.query.trim().toLowerCase();
  if (query) {
    const haystack = [idea.code, idea.title, idea.category, idea.description, idea.objective]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (!haystack.includes(query)) return false;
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
export function ProjectMap({ ideas, projectSlug, role, focused = false, onMove }: {
  ideas: BoardIdea[]; projectSlug: string; role: string; focused?: boolean;
  onMove?: (input: { ideaId: string; fromStatus: string; target: BoardDestination; confirmSkip: boolean }) => Promise<Record<string, unknown> | null>;
}) {
  const router = useRouter();
  const [filters, setFilters] = useState<BoardFilters>({ query: '', phase: 'all', act: 'all', view: 'map', category: 'all' });
  const [mobileStage, setMobileStage] = useState<string | null>(null);
  const [contentType, setContentType] = useState<ContentTypeFilter>('all');
  const [origen, setOrigen] = useState<OrigenTab>('all');
  const onChange = (next: Partial<BoardFilters>) => setFilters((current) => ({ ...current, ...next, ...(onMove ? { view: 'map' } : {}) }));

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
  const [dragging, setDragging] = useState<BoardIdea | null>(null);
  const [hovered, setHovered] = useState<BoardDestination | null>(null);
  const [menu, setMenu] = useState<BoardIdea | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [confirmation, setConfirmation] = useState<{ idea: BoardIdea; target: BoardDestination; votes: number; minimum: number } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const suppressClick = useRef(false);
  const drag = useRef<{ id: number; idea: BoardIdea; x: number; y: number; active: boolean; timer?: number } | null>(null);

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
  const visible = useMemo(() => conPendiente.filter((idea) => matches(idea, filters, contentType, origen)), [conPendiente, filters, contentType, origen]);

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

  useEffect(() => {
    if (confirmation && !dialog.current?.open) dialog.current?.showModal();
    if (!confirmation && dialog.current?.open) dialog.current.close();
  }, [confirmation]);

  useEffect(() => () => window.clearTimeout(drag.current?.timer), []);

  function destination(x: number, y: number) {
    const key = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-board-destination]')?.dataset.boardDestination;
    return key && isBoardDestination(key) ? key : null;
  }

  async function movePiece(idea: BoardIdea, target: BoardDestination, confirmSkip = false) {
    if (!canMoveBoard(activeRole) || enVuelo.current.has(idea.id) || enMovimiento[idea.id] || !boardMove(idea.status, target)) return;
    enVuelo.current.add(idea.id);
    setMenu(null);
    setConfirmation(null);
    setSaving(true);
    setMessage('');
    try {
      const input = { ideaId: idea.id, fromStatus: idea.status, target, confirmSkip };
      const result = onMove ? await onMove(input) : await postWorkspaceAction('board-move', input);
      if (result?.requiresConfirmation) {
        setConfirmation({ idea, target, votes: Number(result.votes), minimum: Number(result.minimum) });
      } else if (result?.success && typeof result.status === 'string') {
        const status = result.status;
        setPendiente(current => ({ ...current, [idea.id]: { from: idea.status, to: status } }));
        setMobileStage(target);
        setFilters(current => ({ ...current, phase: 'all', act: 'all' }));
        setMessage(`«${idea.title}» se movió a ${BOARD_COLUMNS.find(column => column.key === target)?.label ?? target}.`);
        if (!onMove) router.refresh();
      } else {
        setMessage(typeof result?.error === 'string' ? result.error : 'No se pudo mover la pieza.');
        if (!onMove) router.refresh();
      }
    } catch {
      setMessage('No se pudo comprobar el movimiento. Recarga el tablero antes de volver a intentar.');
    } finally {
      enVuelo.current.delete(idea.id);
      setSaving(false);
    }
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>, idea: BoardIdea) {
    if (!event.isPrimary || event.button !== 0 || saving) return;
    suppressClick.current = false;
    setMenu(null);
    const state = { id: event.pointerId, idea, x: event.clientX, y: event.clientY, active: false, timer: undefined as number | undefined };
    drag.current = state;
    // Capture keeps touch tracking on the handle while the finger crosses columns.
    event.currentTarget.setPointerCapture(event.pointerId);
    if (event.pointerType !== 'mouse') {
      state.timer = window.setTimeout(() => {
        if (drag.current !== state) return;
        state.active = true;
        setDragging(idea);
      }, 250);
    }
  }

  function trackDrag(event: PointerEvent<HTMLButtonElement>) {
    const state = drag.current;
    if (!state || state.id !== event.pointerId) return;
    if (!state.active && event.pointerType === 'mouse' && Math.hypot(event.clientX - state.x, event.clientY - state.y) >= 6) {
      state.active = true;
      setDragging(state.idea);
    }
    if (state.active) setHovered(destination(event.clientX, event.clientY));
  }

  function endDrag(event: PointerEvent<HTMLButtonElement>, cancelled = false) {
    const state = drag.current;
    if (!state || state.id !== event.pointerId) return;
    window.clearTimeout(state.timer);
    drag.current = null;
    setDragging(null);
    setHovered(null);
    if (state.active) {
      suppressClick.current = true;
      const key = cancelled ? null : destination(event.clientX, event.clientY);
      if (key) void movePiece(state.idea, key);
      window.setTimeout(() => { suppressClick.current = false; }, 0);
    }
  }

  const maxColumn = Math.max(1, ...BOARD_COLUMNS.map((column) => visible.filter((idea) => (column.statuses as readonly string[]).includes(idea.status)).length));
  /**
   * Las columnas que se pintan de verdad.
   *
   * Con una fase elegida queda UNA; con todo a la vista, las de `BOARD_COLUMNS`.
   * El encabezado de cada columna cuenta sobre esta lista y no sobre el total
   * del tablero a propósito: decía `/ 04` fijo mientras se pintaban cinco
   * columnas, y al filtrar una fase seguía diciendo cuatro.
   */
  const columnas = BOARD_COLUMNS.filter((column) => filters.phase === 'all' || column.key === filters.phase);
  const mobileColumn = columnas.some(c => c.key === mobileStage)
    ? mobileStage
    : columnas.find(c => visible.some(idea => (c.statuses as readonly string[]).includes(idea.status)))?.key ?? columnas[0]?.key;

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
  const [todasAbiertas, setTodasAbiertas] = useState<boolean | undefined>(
    ideas.some((idea) => idea.status === 'voting') ? true : undefined
  );
  const dirty = filters.query !== '' || filters.phase !== 'all' || filters.act !== 'all' || contentType !== 'all' || origen !== 'all';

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
      <div className={focused ? "mb-4 hidden md:block" : "mb-4"}>
        <p className="eyebrow">[MAPA DE OPERACIÓN]</p>
        <h2 id="board-title" className="section-heading mt-2">Todo el flujo, en una vista.</h2>
      </div>

      {/* Lo primero ya no son 25 tarjetas: es lo que necesita respuesta. */}
      {!onMove && <div className={focused ? "hidden md:block" : undefined}><StartHere ideas={ideas} projectSlug={projectSlug} /></div>}

      {/* División orgánico / pauta: tabs limpias con conteo real. */}
      <div className="mb-6">
        <ContentTypeTabs value={contentType} onChange={setContentType} counts={counts} />
        <div className="mt-2">
          <OrigenTabs value={origen} onChange={setOrigen} counts={origenCounts} />
        </div>
      </div>

      <div className={focused ? "hidden md:block" : undefined}><FlowGuide ideas={ideas} phase={filters.phase} onPhase={(phase) => onChange({ phase, act: 'all' })} /></div>

      {/* La barra va FUERA del desplegable a propósito, y NO es sticky. El
          buscador tiene que estar a la vista antes de que nadie abra nada
          (medido 2026-09-27: escondido en un <details> cerrado, quien buscaba
          "O1" tenía que descubrir primero que existía un filtro). Y sin
          `sticky`, escribir no deja un contador flotando sobre un tablero
          cerrado: `dirty` abre el <details> en el mismo gesto. */}
      {!onMove && <BoardControls filters={filters} onChange={onChange} total={ideas.length} shown={visible.length} waiting={waitingClient} aristas={aristas} />}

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
        open={focused || dirty || todasAbiertas}
        onToggle={(e) => setTodasAbiertas((e.currentTarget as HTMLDetailsElement).open)}
        className="group/todas border border-blanco-20"
        data-tablero-ideas="si"
      >
        <summary className={focused ? "sr-only" : "inline-flex w-full cursor-pointer list-none items-center gap-2 px-4 py-3 font-mono text-sm text-blanco-60 transition-colors hover:bg-blanco-05 hover:text-blanco"} onClick={focused ? event => event.preventDefault() : undefined}>
          <Icon name="chevron" size={13} className="transition-transform group-open/todas:rotate-180" />
          VER TODAS LAS {ideas.length} PIEZAS Y EL MAPA COMPLETO
          {enVotacion > 0 && (
            <span className="ml-auto bg-mostaza px-2 py-0.5 font-mono text-[11px] font-bold text-negro">
              ABRILO: {enVotacion} PARA VOTAR
            </span>
          )}
        </summary>
        <div className={focused ? "min-w-0 p-2 sm:p-4" : "p-4 pt-0"}>
        {focused && (
          <div className="mb-3 space-y-3">
            <p className="text-sm text-blanco-80">
              {canMoveBoard(activeRole)
                ? 'Mantén pulsado Mover y arrastra, o tócalo para elegir la etapa.'
                : 'Estás en modo lectura. Entra con tu perfil del equipo para mover piezas.'}
            </p>
            {filters.view === 'map' && (
              <div role="group" aria-label="Etapas de Piezas" className="grid min-w-0 grid-cols-2 gap-1.5 md:hidden">
                {BOARD_COLUMNS.map(column => (
                  <button key={column.key} type="button"
                    aria-pressed={column.key === mobileColumn}
                    onClick={() => { setMobileStage(column.key); setFilters(current => ({ ...current, phase: 'all' })); }}
                    className={`flex min-h-[44px] min-w-0 items-center justify-between gap-1 border px-2 py-2 text-left text-xs ${column.key === mobileColumn ? 'border-mostaza bg-mostaza text-negro' : 'border-blanco-40 text-blanco'}`}>
                    <span className="break-words">{column.label}</span>
                    <span aria-label="piezas">{visible.filter(idea => (column.statuses as readonly string[]).includes(idea.status)).length}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

      <dialog ref={dialog} aria-labelledby="vote-skip-title" onCancel={() => setConfirmation(null)}
        className="m-auto max-w-[calc(100%-2rem)] border border-blanco-40 bg-negro p-5 text-blanco backdrop:bg-black/70">
        {confirmation && <>
          <h3 id="vote-skip-title" className="font-display text-lg font-bold">¿Saltar la votación?</h3>
          <p className="mt-2">«{confirmation.idea.title}» tiene {confirmation.votes} de {confirmation.minimum} votos a favor. El salto y tu perfil quedarán en el historial.</p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button type="button" className="border border-blanco-40 px-3 py-2" onClick={() => setConfirmation(null)}>Cancelar</button>
            <button type="button" className="btn-brutal" onClick={() => void movePiece(confirmation.idea, confirmation.target, true)}>Saltar votación</button>
          </div>
        </>}
      </dialog>
      <p role="status" aria-live="polite" className={saving || message
        ? 'sticky top-2 z-30 mb-2 border border-blanco-40 bg-negro px-3 py-2 text-sm text-blanco'
        : 'sr-only'}>{saving ? 'Guardando movimiento…' : message}</p>
      {(dragging || menu) && createPortal(
        <div className="fixed inset-x-2 bottom-4 z-[100] mx-auto max-w-4xl border border-blanco-40 bg-negro p-2 shadow-lg">
          <p className="mb-2 text-sm text-blanco">{dragging ? 'Suelta la pieza en una etapa' : `Mover «${menu?.title}» a:`}</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {BOARD_COLUMNS.map(column => {
              const key = column.key;
              const idea = dragging ?? menu;
              if (!idea || !isBoardDestination(key) || !boardMove(idea.status, key)) return null;
              const classes = `min-h-[44px] border px-2 py-2 text-center text-sm text-blanco ${hovered === key ? 'border-mostaza' : 'border-blanco-40'}`;
              return dragging
                ? <div key={key} data-board-destination={key} className={classes}>{column.label}</div>
                : <button key={key} type="button" className={classes} onClick={() => void movePiece(idea, key)}>{column.label}</button>;
            })}
          </div>
          {!dragging && <button type="button" className="mt-2 min-h-[44px] px-2 text-blanco" onClick={() => setMenu(null)}>Cancelar</button>}
        </div>,
        document.body,
      )}
      {filters.view === 'map' ? (
        <div key={`map-${filters.phase}`} className={`view-in grid gap-px border border-blanco-20 bg-blanco-10 ${filters.phase === 'all' ? 'lg:grid-cols-2 xl:grid-cols-4' : 'xl:grid-cols-2'}`}>
          {columnas.map((column, index) => {
            const items = visible.filter((idea) => (column.statuses as readonly string[]).includes(idea.status));
            const originalIndex = BOARD_COLUMNS.findIndex((item) => item.key === column.key);
            const filtered = filters.query !== '' || filters.phase !== 'all' || filters.act !== 'all';
            return (
              <section key={column.key} aria-label={column.label} data-board-destination={column.key} className={`min-w-0 flex-col bg-negro p-3 md:min-h-[22rem] md:p-4 ${focused && column.key !== mobileColumn ? 'hidden md:flex' : 'flex'} ${hovered === column.key ? 'ring-2 ring-inset ring-mostaza' : ''}`}>
                                <header className="mb-4 border-b border-blanco-10 pb-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-[10px] text-blanco-40">{posicionDeColumna(index, columnas.length)}</span>
                    <b key={items.length} className="anim-count font-display text-xl font-bold leading-none text-blanco">{items.length}</b>
                  </div>
                  <h3 className="mt-1 font-display text-lg font-bold text-blanco">{column.label}</h3>
                  <p className="mt-1 text-[11px] leading-4 text-blanco-50">{column.plain}</p>
                  <div className="mt-2"><SegMeter filled={items.length} total={maxColumn} tone="blanco" label="CARGA" /></div>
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
                    /* El siguiente paso del flujo para ESTE rol en ESTE estado.
                       Sale del helper, que pregunta al motor: una sola
                       transición, o `null` y la tarjeta no dice nada. Es
                       lectura, no una acción más — los botones de mover siguen
                       siendo los únicos que mueven. `idea.status` es el estado
                       que la tarjeta pinta, incluido el optimista. */
                    const paso = proximoPaso(activeRole, idea.status);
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
                        style={{ ['--delay' as string]: `${cardIndex * 45}ms` }}
                        className={`idea-card cascade sheen group relative block border border-l-[3px] bg-negro transition-all duration-200 hover:border-blanco-40 ${tono.borderLeft}`}
                      >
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
                        <div className="flex min-w-0 items-center justify-between gap-2 border-b border-blanco-10 px-3 py-1">
                          <StatusBadge status={idea.status} compact />
                            {canMoveBoard(activeRole) && BOARD_COLUMNS.some(({ key }) => isBoardDestination(key) && boardMove(idea.status, key)) && (
                              <button type="button" disabled={saving || Boolean(enMovimiento[idea.id])} aria-label={`Mover ${idea.title}`}
                                className="relative z-20 inline-flex min-h-[44px] shrink-0 cursor-grab select-none items-center border border-blanco-40 px-3 text-sm font-semibold text-blanco active:cursor-grabbing disabled:opacity-50"
                                style={{ touchAction: 'none' }}
                                onPointerDown={event => startDrag(event, idea)}
                                onPointerMove={trackDrag}
                                onPointerUp={event => endDrag(event)}
                                onPointerCancel={event => endDrag(event, true)}
                                onLostPointerCapture={event => endDrag(event, true)}
                                onClick={() => { if (!suppressClick.current) setMenu(menu?.id === idea.id ? null : idea); }}>
                                ↕ Mover
                              </button>
                            )}
                        </div>
                        <IdeaCoverFrame
                          code={idea.code}
                          title={idea.title}
                          asset={idea.cover_asset}
                          format={format.icon}
                          reference={rotuloReferencia}
                        />
                        <div className="space-y-3 p-3">
                          <div className="flex flex-wrap items-center gap-1.5">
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
                            {idea.category && (
                              <span className="font-mono text-[10px] uppercase tracking-wider text-blanco-40">
                                {idea.category}
                              </span>
                            )}
                          </div>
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
                            {onMove ? idea.title : (
                              <Link
                                href={`/${projectSlug}/ideas/${idea.id}`}
                                className="outline-none after:absolute after:inset-0 after:content-[''] hover:underline"
                              >
                                {idea.title}
                              </Link>
                            )}
                          </h4>
                          <BriefRail states={briefState(idea)} />
                          {paso && (
                            <p className="flex flex-wrap items-baseline gap-x-2 border border-blanco-10 bg-blanco-05 px-2 py-1">
                              <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-blanco-40">PRÓXIMO PASO</span>
                              <span className="font-mono text-[10px] uppercase tracking-wider text-blanco-60">{paso.label}</span>
                            </p>
                          )}
                          <div className="flex items-center gap-3 border-t border-blanco-10 pt-3">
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
                          {idea.status === 'voting' && onMove && <p className="text-xs text-blanco-60">{idea.aFavor ?? 0} de 3 votos a favor</p>}
                          {!onMove && idea.status === 'voting' && (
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
                      action={filtered || onMove ? undefined : { href: `/${projectSlug}/ideas/nueva`, label: 'CREAR LA PRIMERA' }}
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
            <span>CÓDIGO</span><span>PIEZA</span><span>INFO</span><span>ESPERA A</span><span /><span>ESTADO</span>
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
                style={{ ['--delay' as string]: `${Math.min(rowIndex, 12) * 28}ms` }}
                className="idea-row cascade grid grid-cols-1 items-center gap-3 px-4 py-3 transition-colors hover:bg-blanco-05 lg:grid-cols-[6rem_1fr_auto_auto_2px_auto] lg:gap-4"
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
    </section>
  );
}
