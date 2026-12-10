'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { actGroup, daysSince, statusMeta, TONE_CLASS, ROLE_KEYS, type RoleKey, type WorkflowStatus } from '@/lib/flow';
import { movimientosComunes, movimientosHaciaColumna, resumenLote } from '@/lib/mover-en-lote';
import { transitionIdeaStatus } from '@/lib/workspace-client';
import { avisar } from '@/lib/toast';
import { fechaEs, cuantoPara } from '@/lib/fecha-salida';
import { VoteQuick } from './vote-quick';
import { BOARD_COLUMNS } from '@/lib/queues';
import { BoardControls, type BoardFilters } from './board-controls';
import { normalizar } from '@/lib/buscar';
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
};

type ContentTypeFilter = 'all' | 'organic' | 'paid';
function matches(idea: BoardIdea, filters: BoardFilters, contentType: ContentTypeFilter, origen: OrigenTab): boolean {
  // Auditoría 2, I2: sin tildes («guion» encuentra «guión») y cada palabra cuenta.
  const palabras = normalizar(filters.query).split(/\s+/).filter(Boolean);
  if (palabras.length) {
    const haystack = normalizar([idea.code, idea.title, idea.category, idea.description, idea.objective]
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
/**
 * `vista="banco"` (Fase 1, 2026-12-10): el banco de piezas era la MISMA pantalla
 * que el tablero (mismo «Empieza por aquí», misma guía, y la lista cerrada en un
 * desplegable). En el banco lo que se viene a buscar es la lista: va abierta y
 * sin el resumen de esperas, que ya vive en el tablero.
 */
export function ProjectMap({ ideas: ideasServidor, projectSlug, vista = 'tablero', role = 'owner' }: { ideas: BoardIdea[]; projectSlug: string; vista?: 'tablero' | 'banco'; role?: string }) {
  const esBanco = vista === 'banco';
  const router = useRouter();
  const rol: RoleKey = (ROLE_KEYS as readonly string[]).includes(role) ? (role as RoleKey) : 'client_viewer';
  /*
   * Fase 2: arrastrar y mover en lote. El cambio se pinta al instante
   * (`estados` pisa el estado del servidor) y se deshace si la API dice que no.
   */
  const [estados, setEstados] = useState<Record<string, string>>({});
  const ideas = useMemo(
    () => ideasServidor.map((idea) => (estados[idea.id] && estados[idea.id] !== idea.status ? { ...idea, status: estados[idea.id] } : idea)),
    [ideasServidor, estados],
  );
  const [modoLote, setModoLote] = useState(false);
  const [seleccion, setSeleccion] = useState<string[]>([]);
  const [arrastrando, setArrastrando] = useState<string | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [moviendo, setMoviendo] = useState(false);
  const alternar = (id: string) => setSeleccion((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const salirDelLote = () => { setModoLote(false); setSeleccion([]); };

  async function mover(ids: string[], to: string) {
    const origen = new Map(ideas.filter((i) => ids.includes(i.id)).map((i) => [i.id, i.status]));
    setMoviendo(true);
    setEstados((e) => ({ ...e, ...Object.fromEntries(ids.map((id) => [id, to])) }));
    const resultados = await Promise.all(ids.map((id) =>
      transitionIdeaStatus({ ideaId: id, fromStatus: origen.get(id), toStatus: to, note: '', role: rol })
        .then((r) => ({ id, ok: !r.error }))
        .catch(() => ({ id, ok: false })),
    ));
    const fallidas = resultados.filter((r) => !r.ok);
    if (fallidas.length) {
      setEstados((e) => ({ ...e, ...Object.fromEntries(fallidas.map((r) => [r.id, origen.get(r.id) ?? ''])) }));
    }
    const { texto, tono } = resumenLote(resultados.length - fallidas.length, fallidas.length);
    avisar(texto, tono);
    setMoviendo(false);
    router.refresh();
    return fallidas.length === 0;
  }
  // Fase 2: la pieza se abre en un panel lateral sin salir del tablero.
  const [piezaId, abrirPieza, cerrarPieza] = usePiezaAbierta();
  // Auditoría 2, I3: búsqueda, fase, tipo y origen viven en la URL
  // (`?q=&fase=&tipo=&origen=`). Se puede compartir la vista y el botón atrás
  // la conserva. Se lee una vez al montar y se escribe con `replaceState`, que
  // no navega ni vuelve a pedir datos al servidor.
  const inicial = useSearchParams();
  const [filters, setFilters] = useState<BoardFilters>({
    query: inicial.get('q') ?? '', phase: inicial.get('fase') ?? 'all', act: 'all', view: 'map', category: 'all',
  });
  const [contentType, setContentType] = useState<ContentTypeFilter>(
    (['organic', 'paid'] as const).find((t) => t === inicial.get('tipo')) ?? 'all',
  );
  const [origen, setOrigen] = useState<OrigenTab>(
    (['manual', 'asistente'] as const).find((o) => o === inicial.get('origen')) ?? 'all',
  );
  useEffect(() => {
    const url = new URL(window.location.href);
    const poner = (clave: string, valor: string, vacio: string) => {
      if (valor && valor !== vacio) url.searchParams.set(clave, valor); else url.searchParams.delete(clave);
    };
    poner('q', filters.query.trim(), '');
    poner('fase', filters.phase, 'all');
    poner('tipo', contentType, 'all');
    poner('origen', origen, 'all');
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
  }, [filters.query, filters.phase, contentType, origen]);
  const onChange = (next: Partial<BoardFilters>) => setFilters((current) => ({ ...current, ...next }));

  const visible = useMemo(() => ideas.filter((idea) => matches(idea, filters, contentType, origen)), [ideas, filters, contentType, origen]);
  const arrastrandoIdea = arrastrando ? ideas.find((idea) => idea.id === arrastrando) ?? null : null;
  const allowedHay = (status: string) => movimientosComunes(rol, [status]).length > 0;
  const piezaAbierta = piezaId ? ideas.find((idea) => idea.id === piezaId) ?? null : null;
  const moverPieza = (paso: -1 | 1) => {
    const lista = visible.length ? visible : ideas;
    const i = lista.findIndex((idea) => idea.id === piezaId);
    const siguiente = lista[(i + paso + lista.length) % lista.length];
    if (siguiente) abrirPieza(siguiente.id);
  };
  const maxColumn = Math.max(1, ...BOARD_COLUMNS.map((column) => visible.filter((idea) => (column.statuses as readonly string[]).includes(idea.status)).length));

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
  // MEDIDO 2026-12-10 (auditoría 2): el tablero llegaba cerrado detrás de «VER
  // TODAS LAS N PIEZAS» salvo con votaciones abiertas. Era lo peor de la
  // pantalla principal: el trabajo existía y había que descubrirlo. Ahora llega
  // abierto siempre; se puede plegar.
  const [todasAbiertas, setTodasAbiertas] = useState<boolean | undefined>(true);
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
      <div className="mb-4">
        <p className="eyebrow">{esBanco ? '[TODAS LAS PIEZAS]' : '[MAPA DE OPERACIÓN]'}</p>
        <h2 id="board-title" className="section-heading mt-2">{esBanco ? 'Busca, filtra y abre cualquier pieza.' : 'Todo el flujo, en una vista.'}</h2>
      </div>

      {/* Lo primero ya no son 25 tarjetas: es lo que necesita respuesta. */}
      {!esBanco && <StartHere ideas={ideas} projectSlug={projectSlug} />}

      {/* División orgánico / pauta: tabs limpias con conteo real. */}
      <div className="mb-6">
        <ContentTypeTabs value={contentType} onChange={setContentType} counts={counts} />
        <div className="mt-2">
          <OrigenTabs value={origen} onChange={setOrigen} counts={origenCounts} />
        </div>
      </div>

      <FlowGuide ideas={ideas} phase={filters.phase} onPhase={(phase) => onChange({ phase, act: 'all' })} />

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
        className="group/todas border border-blanco-20"
        data-tablero-ideas="si"
      >
        <summary className="inline-flex w-full cursor-pointer list-none items-center gap-2 px-4 py-3 font-mono text-sm text-blanco-60 transition-colors hover:bg-blanco-05 hover:text-blanco">
          <Icon name="chevron" size={13} className="transition-transform group-open/todas:rotate-180" />
          {todasAbiertas ? 'PLEGAR' : 'VER'} LAS {ideas.length} PIEZAS DEL MAPA
          {enVotacion > 0 && !todasAbiertas && (
            <span className="ml-auto bg-mostaza px-2 py-0.5 font-mono text-[11px] font-bold text-negro">
              ABRILO: {enVotacion} PARA VOTAR
            </span>
          )}
        </summary>
        <div className="p-4 pt-0">

      {filters.view === 'map' ? (
        <div key={`map-${filters.phase}`} className={`view-in grid gap-px border border-blanco-20 bg-blanco-10 ${filters.phase === 'all' ? 'lg:grid-cols-2 xl:grid-cols-4' : 'xl:grid-cols-2'}`}>
          {BOARD_COLUMNS.filter((column) => filters.phase === 'all' || column.key === filters.phase).map((column, index) => {
            const items = visible.filter((idea) => (column.statuses as readonly string[]).includes(idea.status));
            const originalIndex = BOARD_COLUMNS.findIndex((item) => item.key === column.key);
            const filtered = filters.query !== '' || filters.phase !== 'all' || filters.act !== 'all';
            return (
              <section
                key={column.key}
                aria-label={column.label}
                data-columna={column.key}
                onDragOver={(e) => {
                  if (!arrastrandoIdea) return;
                  if (movimientosHaciaColumna(rol, arrastrandoIdea.status, column.statuses).length) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (sobre !== column.key) setSobre(column.key);
                  }
                }}
                onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setSobre(null); }}
                onDrop={(e) => {
                  e.preventDefault();
                  const idea = arrastrandoIdea;
                  setSobre(null); setArrastrando(null);
                  if (!idea) return;
                  const opciones = movimientosHaciaColumna(rol, idea.status, column.statuses);
                  if (opciones.length === 1) void mover([idea.id], opciones[0].to);
                  else if (opciones.length > 1) { abrirPieza(idea.id); avisar('Hay varios caminos: elige el movimiento en la ficha.', 'info'); }
                }}
                className={`flex min-h-[22rem] flex-col bg-negro p-4 transition-[opacity,box-shadow] duration-150 ${
                  arrastrandoIdea
                    ? movimientosHaciaColumna(rol, arrastrandoIdea.status, column.statuses).length
                      ? sobre === column.key ? 'shadow-[inset_0_0_0_2px_var(--color-mostaza)]' : 'shadow-[inset_0_0_0_1px_var(--color-mostaza)]'
                      : 'opacity-40'
                    : ''
                }`}
              >
                <header className="mb-4 border-b border-blanco-10 pb-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-[10px] text-blanco-40">0{originalIndex + 1} / 04</span>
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
                            <Link
                              href={`/${projectSlug}/ideas/${idea.id}`}
                              className="outline-none after:absolute after:inset-0 after:content-[''] hover:underline"
                              onClick={(e) => { if (clickAbreFicha(e)) { e.preventDefault(); abrirPieza(idea.id); } }}
                              draggable={false}
                            >
                              {idea.title}
                            </Link>
                          </h4>
                          <BriefRail states={briefState(idea)} />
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
