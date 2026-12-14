'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { FichaIa } from '@/lib/data';
import { updateIdea } from '@/lib/workspace-client';

/**
 * 2026-12-14, Santiago: «diferenciación desde el comienzo entre contenido que se
 * va a grabar y contenido que se va a generar con inteligencia artificial».
 *
 * Dice cómo se produce la pieza y, si es con IA, muestra los cinco huecos de la
 * ficha (análisis de la referencia, guion y los tres prompts para Google Flow,
 * separados para variar solo el fondo, solo el personaje o solo el texto). Se
 * guarda en `production_mode` y `ai_brief` (migración 20261214, aplicada). El
 * análisis y los prompts automáticos los diseña el canal Redes RR Aliados;
 * mientras tanto el equipo los pega a mano.
 */
const HUECOS: { key: keyof FichaIa; titulo: string; ayuda: string }[] = [
  { key: 'analisis', titulo: 'Análisis de la referencia', ayuda: 'Qué pasa en el video, escena por escena.' },
  { key: 'guion', titulo: 'Guion', ayuda: 'Lo que se dice y se ve.' },
  { key: 'prompt_fondo', titulo: 'Prompt · fondo', ayuda: 'Para variar solo el escenario.' },
  { key: 'prompt_personaje', titulo: 'Prompt · personaje', ayuda: 'Para variar solo quién aparece.' },
  { key: 'prompt_texto', titulo: 'Prompt · texto', ayuda: 'Para variar solo el texto en pantalla.' },
];

export function FichaProduccion({
  ideaId,
  puedeEditar,
  modo: modoInicial,
  ficha: fichaInicial,
  referencias,
}: {
  ideaId: string;
  puedeEditar: boolean;
  modo: 'grabado' | 'ia';
  ficha?: FichaIa;
  referencias: string[];
}) {
  const router = useRouter();
  const [modo, setModo] = useState(modoInicial);
  const [ficha, setFicha] = useState<Record<string, string>>({ ...(fichaInicial ?? {}) } as Record<string, string>);
  const [estado, setEstado] = useState<'' | 'guardando' | 'guardado'>('');
  const [error, setError] = useState('');
  const conIa = modo === 'ia';

  async function cambiarModo(nuevo: 'grabado' | 'ia') {
    if (!puedeEditar || nuevo === modo) return;
    const antes = modo;
    setModo(nuevo);
    setError('');
    const r = await updateIdea(ideaId, { productionMode: nuevo });
    if (r.error) {
      setModo(antes);
      setError(r.error);
    } else router.refresh();
  }

  async function guardar() {
    setEstado('guardando');
    setError('');
    const r = await updateIdea(ideaId, { aiBrief: ficha });
    if (r.error) {
      setEstado('');
      setError(r.error);
    } else {
      setEstado('guardado');
      setTimeout(() => setEstado(''), 1800);
    }
  }

  return (
    <section className="rr-ficha-ia anim-rise mb-8" aria-labelledby="ficha-produccion">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="ficha-produccion" className="font-display text-xl font-bold text-blanco">Cómo se produce</h2>
        <div className="rr-segmento" role="group" aria-label="Tipo de producción">
          <button type="button" disabled={!puedeEditar} aria-pressed={!conIa} aria-current={!conIa ? 'true' : undefined} onClick={() => void cambiarModo('grabado')}>🎥 Se graba</button>
          <button type="button" disabled={!puedeEditar} aria-pressed={conIa} aria-current={conIa ? 'true' : undefined} onClick={() => void cambiarModo('ia')}>✨ Con IA</button>
        </div>
      </header>
      {conIa ? (
        <>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {HUECOS.map((h) => {
              const valor = ficha[h.key] ?? '';
              return (
                <article key={h.key} className={`rr-hueco ${h.key === 'analisis' || h.key === 'guion' ? 'md:col-span-2' : ''}`}>
                  <label htmlFor={`ia-${h.key}`} className="font-display text-sm font-bold text-blanco">{h.titulo}</label>
                  {puedeEditar ? (
                    <textarea
                      id={`ia-${h.key}`}
                      value={valor}
                      onChange={(e) => setFicha((f) => ({ ...f, [h.key]: e.target.value }))}
                      placeholder={h.ayuda}
                      rows={h.key === 'analisis' || h.key === 'guion' ? 5 : 3}
                      className="rr-textarea mt-2"
                    />
                  ) : valor ? (
                    <pre className="mt-2 whitespace-pre-wrap font-sans text-sm leading-6 text-blanco-80">{valor}</pre>
                  ) : (
                    <p className="mt-1 text-sm text-blanco-50">{h.ayuda} Pendiente.</p>
                  )}
                </article>
              );
            })}
          </div>
          {puedeEditar && (
            <div className="mt-4 flex items-center gap-3">
              <button type="button" onClick={() => void guardar()} disabled={estado === 'guardando'} className="rr-btn-primario">
                {estado === 'guardando' ? 'Guardando…' : 'Guardar ficha'}
              </button>
              {estado === 'guardado' && <span className="text-sm text-blanco-60">Guardada</span>}
            </div>
          )}
        </>
      ) : (
        <p className="mt-3 text-sm leading-6 text-blanco-60">
          Se graba con el equipo: guion, rodaje, crudo y edición.
          {referencias.length > 0 ? ` ${referencias.length} referencia${referencias.length === 1 ? '' : 's'} cargada${referencias.length === 1 ? '' : 's'}.` : ''}
        </p>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-mostaza">{error}</p>}
    </section>
  );
}
