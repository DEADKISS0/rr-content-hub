'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createPortal } from 'react-dom';
import { daysSince, statusMeta } from '@/lib/flow';
import { cuantoPara, fechaEs } from '@/lib/fecha-salida';
import { StatusBadge } from './status-badge';
import { ActorChip, Chip } from './ui/chips';
import { Icon } from './ui/icons';
import { IdeaActions } from './idea-actions';
import { VoteQuick } from './vote-quick';
import { formatOf } from './ui/cover';

/** Lo mínimo que la ficha lateral necesita de una pieza. */
export type PiezaFicha = {
  id: string;
  code?: string | null;
  title: string;
  status: string;
  description?: string | null;
  objective?: string | null;
  category?: string | null;
  content_type?: string | null;
  priority?: string | null;
  due_at?: string | null;
  updated_at?: string | null;
  created_at?: string | null;
  aFavor?: number;
  enContra?: number;
};

/**
 * `?pieza=<id>` en la URL. Abrir empuja una entrada al historial, así que el
 * botón atrás del celular cierra la ficha en vez de sacarte del tablero, y el
 * enlace se puede compartir con la ficha abierta.
 */
export function usePiezaAbierta(): [string | null, (id: string) => void, () => void] {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    const leer = () => setId(new URL(window.location.href).searchParams.get('pieza'));
    leer();
    window.addEventListener('popstate', leer);
    return () => window.removeEventListener('popstate', leer);
  }, []);
  const abrir = useCallback((nuevo: string) => {
    const url = new URL(window.location.href);
    const yaAbierta = url.searchParams.has('pieza');
    url.searchParams.set('pieza', nuevo);
    // Pasar de una pieza a otra (J/K) no apila historial: atrás cierra la ficha.
    if (yaAbierta) window.history.replaceState(window.history.state, '', url);
    else window.history.pushState(window.history.state, '', url);
    setId(nuevo);
  }, []);
  const cerrar = useCallback(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete('pieza');
    window.history.replaceState(window.history.state, '', url);
    setId(null);
  }, []);
  return [id, abrir, cerrar];
}

/** Click normal abre la ficha; Ctrl/Cmd/Shift/rueda siguen abriendo la página. */
export function clickAbreFicha(e: React.MouseEvent): boolean {
  return !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);
}

/**
 * Ficha como panel lateral (Fase 2, auditoría 2).
 *
 * Antes, para mover una pieza había que salir del tablero, esperar la ficha
 * completa y volver: tres cargas por pieza y el contexto perdido cada vez. El
 * panel trae lo que hace falta para decidir —estado, quién actúa, salida, la
 * siguiente acción— sin salir de la lista. La ficha completa sigue a un toque.
 */
export function FichaLateral({ pieza, projectSlug, role = 'owner', onCerrar, onMover }: {
  pieza: PiezaFicha;
  projectSlug: string;
  role?: string;
  onCerrar: () => void;
  /** -1 anterior, +1 siguiente. Sin esto no se pintan las flechas. */
  onMover?: (paso: -1 | 1) => void;
}) {
  const router = useRouter();
  const cerrarRef = useRef<HTMLButtonElement>(null);
  const meta = statusMeta(pieza.status);
  const formato = formatOf(pieza.category, pieza.content_type);
  const salida = fechaEs(pieza.due_at);
  const cuanto = cuantoPara(pieza.due_at);
  const quieta = daysSince(pieza.updated_at ?? pieza.created_at);

  const cerrar = useCallback(() => {
    onCerrar();
    // Lo que se movió dentro del panel tiene que verse en el tablero al cerrar.
    router.refresh();
  }, [onCerrar, router]);

  useEffect(() => {
    cerrarRef.current?.focus();
    const tecla = (e: KeyboardEvent) => {
      const escribiendo = (e.target as HTMLElement)?.closest('input, textarea, select, [contenteditable="true"]');
      if (e.key === 'Escape') { e.preventDefault(); cerrar(); return; }
      if (escribiendo || !onMover) return;
      if (e.key === 'j' || e.key === 'ArrowDown') { e.preventDefault(); onMover(1); }
      if (e.key === 'k' || e.key === 'ArrowUp') { e.preventDefault(); onMover(-1); }
    };
    window.addEventListener('keydown', tecla);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', tecla);
      document.body.style.overflow = overflow;
    };
  }, [cerrar, onMover]);

  // Portal al <body>: el tablero vive dentro de secciones animadas con
  // `transform`, y eso convierte a `fixed` en relativo a la sección. MEDIDO en
  // 1440 px: sin portal el panel empezaba a 415 px del borde de arriba.
  return createPortal(
    <div className="fixed inset-0 z-50" role="presentation">
      <button aria-label="Cerrar la ficha" onClick={cerrar} className="panel-velo absolute inset-0 bg-negro/70 backdrop-blur-[2px]" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="ficha-lateral-titulo"
        data-testid="ficha-lateral"
        className="panel-lado absolute flex flex-col border-blanco-20 bg-negro shadow-2xl max-md:inset-x-0 max-md:bottom-0 max-md:max-h-[88dvh] max-md:border-t md:inset-y-0 md:right-0 md:w-[min(520px,100vw)] md:border-l"
      >
        <header className="flex items-center gap-2 border-b border-blanco-20 px-4 py-3">
          <span className="font-mono text-xs text-blanco-60">{pieza.code ?? 'PIEZA'}</span>
          <StatusBadge status={pieza.status} compact />
          <div className="ml-auto flex items-center gap-1">
            {onMover && (
              <>
                <button onClick={() => onMover(-1)} aria-label="Pieza anterior (K)" title="Anterior (K)" className="grid h-11 w-11 place-items-center text-blanco-60 hover:bg-blanco-05 hover:text-blanco">
                  <Icon name="chevron" className="-rotate-90" />
                </button>
                <button onClick={() => onMover(1)} aria-label="Pieza siguiente (J)" title="Siguiente (J)" className="grid h-11 w-11 place-items-center text-blanco-60 hover:bg-blanco-05 hover:text-blanco">
                  <Icon name="chevron" className="rotate-90" />
                </button>
              </>
            )}
            <button ref={cerrarRef} onClick={cerrar} aria-label="Cerrar (Esc)" title="Cerrar (Esc)" className="grid h-11 w-11 place-items-center text-blanco-60 hover:bg-blanco-05 hover:text-blanco">
              <Icon name="close" />
            </button>
          </div>
        </header>

        <div key={pieza.id} className="view-in flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
          <div>
            <h2 id="ficha-lateral-titulo" className="font-display text-2xl font-bold leading-tight text-blanco">{pieza.title}</h2>
            <p className="mt-2 text-sm leading-6 text-blanco-70">{meta.blurb}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ActorChip who={meta.who} />
            {salida && <Chip icon="calendar" tone={cuanto?.vencido ? 'mostaza' : 'neutro'}>SALIDA {salida}{cuanto ? ` · ${cuanto.texto}` : ''}</Chip>}
            {quieta !== null && <Chip icon="clock" tone={quieta >= 7 ? 'mostaza' : 'neutro'} title="Días desde la última actividad">{quieta}D SIN MOVERSE</Chip>}
            {pieza.priority === 'high' && <Chip icon="bolt" tone="blanco">ALTA</Chip>}
            <Chip icon={formato.icon} tone="neutro">{formato.label}</Chip>
          </div>

          {(pieza.description || pieza.objective) && (
            <dl className="space-y-3 border-l-2 border-blanco-20 pl-3 text-sm leading-6">
              {pieza.description && (<div><dt className="font-mono text-xs text-blanco-50">QUÉ ES</dt><dd className="text-blanco-80">{pieza.description}</dd></div>)}
              {pieza.objective && (<div><dt className="font-mono text-xs text-blanco-50">PARA QUÉ</dt><dd className="text-blanco-80">{pieza.objective}</dd></div>)}
            </dl>
          )}

          {pieza.status === 'voting' && (
            <VoteQuick ideaId={pieza.id} slug={projectSlug} inicial={{ aFavor: pieza.aFavor ?? 0, enContra: pieza.enContra ?? 0 }} />
          )}

          <section aria-label="Siguiente acción">
            <p className="eyebrow">[TU SIGUIENTE ACCIÓN]</p>
            <div className="mt-3"><IdeaActions key={pieza.id} projectSlug={projectSlug} ideaId={pieza.id} currentStatus={pieza.status} role={role} /></div>
          </section>
        </div>

        <footer className="flex items-center gap-3 border-t border-blanco-20 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <Link href={`/${projectSlug}/ideas/${pieza.id}`} className="btn-brutal inline-flex min-h-[44px] flex-1 items-center justify-center gap-2">
            ABRIR FICHA COMPLETA <Icon name="arrow" size={14} />
          </Link>
          {onMover && <span className="hidden font-mono text-xs text-blanco-50 md:inline">J/K para moverte</span>}
        </footer>
      </aside>
    </div>,
    document.body,
  );
}
