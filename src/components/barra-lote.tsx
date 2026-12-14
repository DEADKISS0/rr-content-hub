'use client';

import { createPortal } from 'react-dom';
import { movimientosComunes } from '@/lib/mover-en-lote';
import type { RoleKey } from '@/lib/flow';
import { Icon } from './ui/icons';

/**
 * Barra de acciones en lote (Fase 2). Solo ofrece los movimientos que TODAS
 * las piezas elegidas pueden hacer; si no hay ninguno en común lo dice, en vez
 * de enseñar botones que la API va a rechazar.
 */
export function BarraLote({ elegidas, visibles, rol, moviendo, onTodas, onLimpiar, onSalir, onMover }: {
  elegidas: { id: string; status: string }[];
  visibles: string[];
  rol: RoleKey;
  moviendo: boolean;
  onTodas: (ids: string[]) => void;
  onLimpiar: () => void;
  onSalir: () => void;
  onMover: (to: string) => void;
}) {
  const comunes = movimientosComunes(rol, elegidas.map((e) => e.status));
  const n = elegidas.length;
  // Portal: dentro del tablero `fixed` queda atado a la sección animada.
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      role="region"
      aria-label="Acciones en lote"
      data-testid="barra-lote"
      className="anim-slide-down fixed inset-x-3 bottom-[calc(64px+env(safe-area-inset-bottom))] z-40 border border-blanco-40 bg-negro/95 p-3 shadow-2xl backdrop-blur md:inset-x-auto md:bottom-6 md:left-1/2 md:w-[min(760px,calc(100vw-3rem))] md:-translate-x-1/2"
    >
      <div className="flex flex-wrap items-center gap-2">
        <b key={n} className="anim-count font-display text-2xl font-bold text-blanco">{n}</b>
        <span className="font-mono text-xs text-blanco-60">{n === 1 ? 'ELEGIDA' : 'ELEGIDAS'}</span>
        <button type="button" onClick={() => onTodas(visibles)} className="min-h-[44px] px-2 font-mono text-xs text-blanco-60 underline underline-offset-4 hover:text-blanco">
          TODAS ({visibles.length})
        </button>
        {n > 0 && (
          <button type="button" onClick={onLimpiar} className="min-h-[44px] px-2 font-mono text-xs text-blanco-60 underline underline-offset-4 hover:text-blanco">LIMPIAR</button>
        )}
        <button type="button" onClick={onSalir} aria-label="Salir de la selección" className="ml-auto grid h-11 w-11 place-items-center text-blanco-60 hover:bg-blanco-05 hover:text-blanco">
          <Icon name="close" />
        </button>
      </div>
      <div className="mt-2 flex gap-2 overflow-x-auto">
        {n === 0 && <p className="py-2 text-sm text-blanco-60">Toca las tarjetas para elegirlas.</p>}
        {n > 0 && !comunes.length && (
          <p className="py-2 text-sm text-blanco-60">Estas piezas no tienen un movimiento en común. Elige piezas que estén en la misma fase.</p>
        )}
        {comunes.map((m) => (
          <button
            key={m.to}
            type="button"
            disabled={moviendo}
            onClick={() => onMover(m.to)}
            title={m.note}
            className="btn-brutal inline-flex min-h-[44px] shrink-0 items-center gap-2 disabled:opacity-50"
          >
            {moviendo ? 'MOVIENDO…' : m.label.toUpperCase()} <Icon name="arrow" size={14} />
          </button>
        ))}
      </div>
    </div>,
    document.body,
  );
}
