'use client';

import { useSyncExternalStore } from 'react';
import { ProjectMap, type BoardIdea } from './project-map';
import { boardMove, type BoardDestination } from '@/lib/board-move';

const STORAGE = 'rr-hub-piezas-prueba-v1';
const EVENT = 'rr-hub-piezas-prueba-actualizada';
const starter: BoardIdea[] = [
  { id: 'prueba-1', code: 'P01', title: 'Reel: detrás de cámaras', status: 'voting', aFavor: 1, content_type: 'organic' },
  { id: 'prueba-2', code: 'P02', title: 'Carrusel: preguntas frecuentes', status: 'pending_approval', aFavor: 3, content_type: 'organic' },
  { id: 'prueba-3', code: 'P03', title: 'Guion: un día con el equipo', status: 'script_in_progress', content_type: 'organic' },
  { id: 'prueba-4', code: 'P04', title: 'Entrevista corta', status: 'editing', content_type: 'organic' },
  { id: 'prueba-5', code: 'P05', title: 'Resumen del mes', status: 'ready_to_publish', content_type: 'organic' },
];
type Event = { id: string; title: string; from: string; to: string; skip: boolean; at: string };
type Snapshot = { ideas: BoardIdea[]; history: Event[] };
const initial = JSON.stringify({ ideas: starter, history: [] } satisfies Snapshot);
function subscribe(fn: () => void) {
  window.addEventListener(EVENT, fn);
  window.addEventListener('storage', fn);
  return () => { window.removeEventListener(EVENT, fn); window.removeEventListener('storage', fn); };
}
function read() { try { return localStorage.getItem(STORAGE) ?? initial; } catch { return initial; } }
function parse(raw: string): Snapshot {
  try { return JSON.parse(raw) as Snapshot; } catch { return JSON.parse(initial) as Snapshot; }
}

export function PiezasDePrueba() {
  const raw = useSyncExternalStore(subscribe, read, () => initial);
  const { ideas, history } = parse(raw);
  async function onMove(input: { ideaId: string; fromStatus: string; target: BoardDestination; confirmSkip: boolean }) {
    const state = parse(read());
    const idea = state.ideas.find(i => i.id === input.ideaId);
    if (!idea || idea.status !== input.fromStatus) return { error: 'La pieza ya cambió. Inténtalo de nuevo.' };
    const move = boardMove(idea.status, input.target);
    if (!move) return { error: 'Ese movimiento no está disponible.' };
    const votes = idea.aFavor ?? 0;
    const skip = votes < move.minimumYes;
    if (skip && !input.confirmSkip) return { requiresConfirmation: true, votes, minimum: move.minimumYes };
    const at = new Date().toISOString();
    const next: Snapshot = {
      ideas: state.ideas.map(i => i.id === idea.id ? { ...i, status: move.to, updated_at: at } : i),
      history: [{ id: at, title: idea.title, from: idea.status, to: move.to, skip, at }, ...state.history].slice(0, 30),
    };
    localStorage.setItem(STORAGE, JSON.stringify(next));
    window.dispatchEvent(new window.Event(EVENT));
    return { success: true, status: move.to };
  }
  return (
    <main className="mx-auto min-w-0 max-w-7xl px-3 py-5 text-blanco md:px-8">
      <div className="mb-6 space-y-3 border border-blanco-20 p-3">
        <h1 className="font-display text-2xl font-bold">Piezas · Prueba táctil</h1>
        <p className="text-sm">Son piezas ficticias. Tus movimientos se guardan solo en este navegador y no afectan a ningún cliente.</p>
        <button className="min-h-[44px] border border-blanco-40 px-3 text-sm" onClick={() => {
          localStorage.removeItem(STORAGE);
          window.dispatchEvent(new window.Event(EVENT));
        }}>Reiniciar prueba</button>
      </div>
      <ProjectMap ideas={ideas} projectSlug="prueba-piezas" role="owner" focused onMove={onMove} />
      <section aria-label="Historial de prueba" className="mt-6 min-w-0 border border-blanco-20 p-3">
        <h2 className="font-display text-lg font-bold">Historial de prueba</h2>
        {!history.length && <p className="text-sm">Todavía no hay movimientos.</p>}
        <ul className="space-y-2 text-sm">
          {history.map(e => <li key={e.id} className="break-words">{e.title}: {e.from} → {e.to}{e.skip ? ' · Saltó la votación' : ''} · {new Date(e.at).toLocaleTimeString('es-CO')} · Perfil de prueba</li>)}
        </ul>
      </section>
    </main>
  );
}
