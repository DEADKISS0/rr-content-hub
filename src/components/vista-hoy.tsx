'use client';

import Link from 'next/link';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { FUNCIONES, LLAVE_FUNCION, esFuncion, planDeHoy, type Funcion, type ItemHoy } from '@/lib/hoy';
import { StatusBadge } from './status-badge';
import { Chip } from './ui/chips';
import { Icon } from './ui/icons';
import { FichaLateral, usePiezaAbierta, clickAbreFicha, type PiezaFicha } from './ficha-lateral';

/*
 * La función elegida vive en el navegador (como el perfil de voto) y en la URL
 * (`?como=camara`), para que un enlace «mira lo tuyo» abra ya filtrado. La URL
 * manda sobre lo guardado.
 */
const EVENTO = 'rr-funcion';
function leerFuncion(): Funcion {
  try {
    const url = new URL(window.location.href).searchParams.get('como');
    if (esFuncion(url)) return url;
    const guardada = window.localStorage.getItem(LLAVE_FUNCION);
    if (esFuncion(guardada)) return guardada;
  } catch { /* almacenamiento bloqueado: se queda en TODO */ }
  return 'todo';
}
function suscribir(aviso: () => void) {
  window.addEventListener(EVENTO, aviso);
  window.addEventListener('popstate', aviso);
  return () => { window.removeEventListener(EVENTO, aviso); window.removeEventListener('popstate', aviso); };
}
function guardarFuncion(f: Funcion) {
  try { window.localStorage.setItem(LLAVE_FUNCION, f); } catch { /* sin almacenamiento */ }
  const url = new URL(window.location.href);
  if (f === 'todo') url.searchParams.delete('como'); else url.searchParams.set('como', f);
  window.history.replaceState(window.history.state, '', url);
  window.dispatchEvent(new Event(EVENTO));
}

function hoyEnBogota(): string {
  return new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
}

export function VistaHoy({ ideas, projectSlug, projectName, role }: {
  ideas: PiezaFicha[];
  projectSlug: string;
  projectName: string;
  role: string;
}) {
  const funcion = useSyncExternalStore(suscribir, leerFuncion, () => 'todo' as Funcion);
  const fecha = useSyncExternalStore(() => () => {}, hoyEnBogota, () => '');
  // El reloj se lee una vez por montaje; `planDeHoy` es puro y lo recibe.
  const [ahora] = useState(() => new Date());
  const plan = useMemo(() => planDeHoy(ideas, funcion, ahora), [ideas, funcion, ahora]);
  const [piezaId, abrirPieza, cerrarPieza] = usePiezaAbierta();

  const orden = [...plan.primero, ...plan.teToca, ...plan.esperando].map((i) => i.pieza);
  const abierta = piezaId ? ideas.find((i) => i.id === piezaId) ?? null : null;
  const mover = (paso: -1 | 1) => {
    const lista = orden.length ? orden : ideas;
    const i = lista.findIndex((p) => p.id === piezaId);
    const sig = lista[(i + paso + lista.length) % lista.length];
    if (sig) abrirPieza(sig.id);
  };
  const ayuda = FUNCIONES.find((f) => f.key === funcion)?.ayuda;

  // Lo que espera a otros se agrupa por quién tiene la pelota: así se ve a
  // quién hay que empujar, no una lista plana.
  const porQuien = useMemo(() => {
    const grupos = new Map<string, ItemHoy<PiezaFicha>[]>();
    for (const item of plan.esperando) grupos.set(item.espera, [...(grupos.get(item.espera) ?? []), item]);
    return [...grupos.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [plan.esperando]);

  const fila = (item: ItemHoy<PiezaFicha>, i: number, urgente = false) => (
    <li key={item.pieza.id} className="cascade" style={{ ['--delay' as string]: `${Math.min(i, 10) * 35}ms` }}>
      <Link
        href={`/${projectSlug}/ideas/${item.pieza.id}`}
        onClick={(e) => { if (clickAbreFicha(e)) { e.preventDefault(); abrirPieza(item.pieza.id); } }}
        data-testid="item-hoy"
        className={`group flex min-h-[64px] items-center gap-3 border border-l-[3px] bg-negro px-3 py-3 transition-colors hover:border-blanco-40 hover:bg-blanco-05 ${urgente ? 'border-l-mostaza' : 'border-l-blanco-30'} border-blanco-20`}
      >
        <span className="w-10 shrink-0 font-mono text-xs text-blanco-60">{item.pieza.code ?? '·'}</span>
        <span className="min-w-0 flex-1">
          <b className="block truncate font-display text-base font-bold text-blanco group-hover:underline">{item.pieza.title}</b>
          <span className="mt-1 flex flex-wrap items-center gap-1.5">
            <StatusBadge status={item.pieza.status} compact />
            {item.motivos.map((m) => (
              <Chip key={m} tone={/Venció|hoy|mañana/.test(m) ? 'mostaza' : 'neutro'}>{m.toUpperCase()}</Chip>
            ))}
          </span>
        </span>
        <Icon name="chevron" size={16} className="shrink-0 text-blanco-40 transition-transform group-hover:translate-x-0.5" />
      </Link>
    </li>
  );

  return (
    <main className="min-h-screen bg-negro">
      <div className="mx-auto max-w-[960px] px-5 py-8 md:px-10 md:py-12">
        <header className="anim-rise mb-6 md:mb-8">
          <p className="eyebrow">[{projectName.toUpperCase()} · HOY]</p>
          <h1 className="display-title" style={{ fontSize: 'clamp(2.4rem, 11vw, 5rem)' }}>Lo que te toca.</h1>
          <p className="mt-3 font-mono text-xs uppercase tracking-[0.08em] text-blanco-60" suppressHydrationWarning>{fecha}</p>
        </header>

        <section aria-label="Tu función" className="mb-6 md:mb-8">
          <p className="mb-2 font-mono text-xs text-blanco-60">¿QUÉ HACES TÚ EN ESTE PROYECTO?</p>
          <div role="radiogroup" aria-label="Tu función" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 md:mx-0 md:flex-wrap md:px-0">
            {FUNCIONES.map((f) => (
              <button
                key={f.key}
                role="radio"
                aria-checked={funcion === f.key}
                onClick={() => guardarFuncion(f.key)}
                className={`min-h-[44px] shrink-0 border px-4 font-mono text-xs tracking-[0.06em] transition-colors ${funcion === f.key ? 'border-blanco bg-blanco text-negro' : 'border-blanco-30 text-blanco-70 hover:border-blanco-60 hover:text-blanco'}`}
              >
                {f.label}
              </button>
            ))}
          </div>
          {ayuda && <p className="mt-2 text-sm text-blanco-60">{ayuda} Queda guardado en este dispositivo.</p>}
        </section>

        <div className="mb-8 grid grid-cols-3 border border-blanco-20">
          {[
            { n: plan.primero.length, l: 'PRIMERO', tono: plan.primero.length ? 'text-mostaza' : 'text-blanco' },
            { n: plan.teToca.length, l: 'TE TOCA', tono: 'text-blanco' },
            { n: plan.esperando.length, l: 'EN OTRAS MANOS', tono: 'text-blanco-70' },
          ].map((c, i) => (
            <div key={c.l} className={`px-2 py-3 text-center md:py-4 ${i ? 'border-l border-blanco-20' : ''}`}>
              <b key={`${funcion}-${c.n}`} className={`anim-count block font-display text-2xl md:text-3xl font-bold ${c.tono}`}>{c.n}</b>
              <span className="font-mono text-xs text-blanco-60">{c.l}</span>
            </div>
          ))}
        </div>

        <div key={funcion} className="view-in space-y-10">
          {plan.primero.length > 0 && (
            <section aria-labelledby="hoy-primero" data-testid="hoy-primero">
              <h2 id="hoy-primero" className="mb-3 flex items-center gap-2 font-mono text-sm tracking-[0.06em] text-mostaza">
                <Icon name="bolt" size={14} /> PRIMERO ESTO
              </h2>
              <ul className="space-y-2">{plan.primero.map((item, i) => fila(item, i, true))}</ul>
            </section>
          )}

          <section aria-labelledby="hoy-tuyas" data-testid="hoy-te-toca">
            <h2 id="hoy-tuyas" className="mb-3 font-mono text-sm tracking-[0.06em] text-blanco">TE TOCA</h2>
            {plan.teToca.length ? (
              <ul className="space-y-2">{plan.teToca.map((item, i) => fila(item, i))}</ul>
            ) : (
              <p className="border border-dashed border-blanco-20 px-4 py-6 text-sm text-blanco-60">
                {plan.primero.length ? 'Nada más aparte de lo de arriba.' : 'No tienes nada pendiente. Mira lo que espera a otros o '}
                {!plan.primero.length && <Link href={`/${projectSlug}/ideas/nueva`} className="underline underline-offset-4 hover:text-blanco">propón una pieza nueva</Link>}
                {!plan.primero.length && '.'}
              </p>
            )}
          </section>

          {porQuien.length > 0 && (
            <section aria-labelledby="hoy-otros" data-testid="hoy-esperando">
              <h2 id="hoy-otros" className="mb-1 font-mono text-sm tracking-[0.06em] text-blanco-70">EN OTRAS MANOS</h2>
              <p className="mb-4 text-sm text-blanco-60">No dependen de ti. Si alguna lleva días quieta, ábrela y avísale a quien le toca.</p>
              <div className="space-y-3">
                {porQuien.map(([quien, items]) => (
                  <details key={quien} className="group/d border border-blanco-20" open={porQuien.length === 1}>
                    <summary className="flex min-h-[48px] cursor-pointer list-none items-center gap-3 px-3 font-mono text-xs text-blanco-70 hover:bg-blanco-05">
                      <Icon name="chevron" size={14} className="transition-transform group-open/d:rotate-90" />
                      ESPERA A <b className="text-blanco">{quien}</b>
                      <span className="ml-auto text-blanco-50">{items.length}</span>
                    </summary>
                    <ul className="space-y-2 p-2">{items.map((item, i) => fila(item, i))}</ul>
                  </details>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
      {abierta && <FichaLateral pieza={abierta} projectSlug={projectSlug} role={role} onCerrar={cerrarPieza} onMover={mover} />}
    </main>
  );
}
