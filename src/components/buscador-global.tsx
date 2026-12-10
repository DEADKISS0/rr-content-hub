'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from './ui/icons';
import type { Resultado, TipoResultado } from '@/lib/buscar';

const GRUPO: Record<TipoResultado, string> = { pieza: 'PIEZAS', comentario: 'COMENTARIOS', ir: 'IR A' };
const ORDEN: TipoResultado[] = ['pieza', 'ir', 'comentario'];

/**
 * Buscador global (Auditoría 2, I1, 2026-12-10). Cmd+K o Ctrl+K desde cualquier
 * pantalla; en celular, el botón de la lupa. Busca piezas de todos los clientes
 * visibles (también en guion y briefs), comentarios y atajos, sin importar tildes.
 * Flechas para moverse, Enter para abrir, Escape para cerrar.
 */
export function BuscadorGlobal() {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [q, setQ] = useState('');
  const [resultados, setResultados] = useState<Resultado[]>([]);
  const [activo, setActivo] = useState(0);
  const [cargando, setCargando] = useState(false);
  const campo = useRef<HTMLInputElement>(null);

  const cerrar = useCallback(() => { setAbierto(false); setQ(''); setResultados([]); setActivo(0); }, []);

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setAbierto((v) => !v); }
    };
    const alPedir = () => setAbierto(true);
    window.addEventListener('keydown', alTeclear);
    window.addEventListener('rr-hub-buscar', alPedir);
    return () => { window.removeEventListener('keydown', alTeclear); window.removeEventListener('rr-hub-buscar', alPedir); };
  }, []);

  useEffect(() => { if (abierto) window.setTimeout(() => campo.current?.focus(), 0); }, [abierto]);

  useEffect(() => {
    if (!abierto) return;
    const consulta = q.trim();
    if (!consulta) return;
    const control = new AbortController();
    const t = window.setTimeout(() => {
      setCargando(true);
      fetch(`/api/buscar?q=${encodeURIComponent(consulta)}`, { signal: control.signal, cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : { resultados: [] }))
        .then((cuerpo) => { setResultados(cuerpo.resultados ?? []); setActivo(0); })
        .catch(() => {})
        .finally(() => setCargando(false));
    }, 140);
    return () => { window.clearTimeout(t); control.abort(); };
  }, [q, abierto]);

  // Orden de pintado = orden de navegación con flechas.
  const visibles = q.trim() ? resultados : [];
  const ordenados = ORDEN.flatMap((tipo) => visibles.filter((r) => r.tipo === tipo));

  function abrir(r: Resultado | undefined) {
    if (!r) return;
    cerrar();
    router.push(r.href);
  }

  function alTeclearCampo(e: React.KeyboardEvent) {
    if (e.key === 'Escape') { e.preventDefault(); cerrar(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActivo((i) => Math.min(i + 1, ordenados.length - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActivo((i) => Math.max(i - 1, 0)); }
    if (e.key === 'Enter') { e.preventDefault(); abrir(ordenados[activo]); }
  }

  if (!abierto) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center bg-negro/80 p-3 pt-[10vh] backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget) cerrar(); }}>
      <div role="dialog" aria-modal="true" aria-label="Buscar en el hub" className="anim-pop w-full max-w-xl border border-blanco-30 bg-negro shadow-2xl">
        <div className="flex items-center gap-3 border-b border-blanco-20 px-4">
          <Icon name="search" size={16} className="text-blanco-60" />
          <input
            ref={campo}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={alTeclearCampo}
            role="combobox"
            aria-expanded={ordenados.length > 0}
            aria-controls="buscador-resultados"
            aria-activedescendant={ordenados[activo] ? `res-${activo}` : undefined}
            placeholder="Busca piezas, guiones, comentarios o pantallas…"
            className="min-h-[52px] w-full bg-transparent text-base text-blanco placeholder:text-blanco-50 focus:outline-none"
          />
          <kbd className="hidden border border-blanco-20 px-1.5 font-mono text-xs text-blanco-60 sm:inline">ESC</kbd>
        </div>
        <ul id="buscador-resultados" role="listbox" className="max-h-[60vh] overflow-y-auto py-2">
          {!q.trim() && <li className="px-4 py-3 text-sm text-blanco-60">Escribe un código (O1), una palabra del guion o el nombre de una pantalla. No importan las tildes.</li>}
          {q.trim() && !cargando && ordenados.length === 0 && <li className="px-4 py-3 text-sm text-blanco-60">Nada coincide con «{q.trim()}».</li>}
          {ORDEN.map((tipo) => {
            const grupo = ordenados.filter((r) => r.tipo === tipo);
            if (!grupo.length) return null;
            return (
              <li key={tipo} role="presentation">
                <p className="px-4 pb-1 pt-3 font-mono text-xs text-blanco-50">{GRUPO[tipo]}</p>
                <ul role="presentation">
                  {grupo.map((r) => {
                    const i = ordenados.indexOf(r);
                    return (
                      <li
                        key={`${r.href}-${i}`}
                        id={`res-${i}`}
                        role="option"
                        aria-selected={i === activo}
                        onMouseEnter={() => setActivo(i)}
                        onClick={() => abrir(r)}
                        className={`flex cursor-pointer items-start gap-3 border-l-2 px-4 py-2.5 transition-colors ${i === activo ? 'border-mostaza bg-blanco-10' : 'border-transparent'}`}
                      >
                        <span className="mt-0.5 shrink-0 text-blanco-60"><Icon name={r.tipo === 'pieza' ? 'pieces' : r.tipo === 'ir' ? 'arrow' : 'list'} size={14} /></span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm text-blanco">{r.codigo ? <b className="mr-2 font-mono">{r.codigo}</b> : null}{r.titulo}</span>
                          <span className="block truncate font-mono text-xs text-blanco-60">{r.detalle}</span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/** Pide abrir el buscador desde cualquier botón. */
export function abrirBuscador() {
  window.dispatchEvent(new Event('rr-hub-buscar'));
}
