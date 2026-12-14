'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';

/**
 * La entrada del hub en tres pasos: cliente → cómo se produce → etapa.
 *
 * Santiago, 2026-12-14: «que pusieras muchas cosas al comienzo para ir
 * filtrando el flujo». Antes la portada era un hero, tres cifras, cuatro pasos
 * explicados y seis tarjetas largas: había que leer todo para llegar a una
 * pieza. Ahora se elige y se llega, y cada opción trae su conteo real para que
 * nadie abra un hueco vacío.
 *
 * El último paso es un enlace normal (`/slug/ideas?modo=…&etapa=…`), así que el
 * tablero abre ya filtrado y el enlace se puede compartir.
 */
export type Etapa = 'ideas' | 'scripts' | 'production' | 'published';
export type Modo = 'all' | 'grabado' | 'ia';
export type ClienteFlujo = {
  slug: string;
  name: string;
  logo: string | null;
  color: string | null;
  interno: boolean;
  esActual: boolean;
  porVotar: number;
  /** conteo[modo][etapa] y conteo[modo].todas */
  conteo: Record<Modo, Record<Etapa | 'todas', number>>;
};

const MODOS: { key: Modo; icono: string; titulo: string; texto: string }[] = [
  { key: 'grabado', icono: '🎥', titulo: 'Se graba', texto: 'Con cámara, talento y rodaje. Guion, crudo y montaje.' },
  { key: 'ia', icono: '✨', titulo: 'Con IA', texto: 'Se genera: prompts, Google Flow, RR Imagen y RR Motion.' },
  { key: 'all', icono: '◎', titulo: 'Todo', texto: 'Las dos formas juntas, en un solo tablero.' },
];

const ETAPAS: { key: Etapa; num: string; titulo: string; texto: string }[] = [
  { key: 'ideas', num: '01', titulo: 'Ideas', texto: 'Se proponen y se votan' },
  { key: 'scripts', num: '02', titulo: 'Guiones', texto: 'Se escriben y se aprueban' },
  { key: 'production', num: '03', titulo: 'Producción', texto: 'Rodaje, generación y edición' },
  { key: 'published', num: '04', titulo: 'Publicado', texto: 'Ya salió a la cuenta' },
];

const PASOS = ['Cliente', 'Tipo', 'Etapa'] as const;

export function EntradaFlujo({ clientes }: { clientes: ClienteFlujo[] }) {
  const [paso, setPaso] = useState(0);
  const [dir, setDir] = useState<'adelante' | 'atras'>('adelante');
  const [cliente, setCliente] = useState<ClienteFlujo | null>(null);
  const [modo, setModo] = useState<Modo | null>(null);

  const caja = useRef<HTMLElement>(null);
  // Al cambiar de paso, el panel sube a la vista: en pantallas bajas el paso
  // siguiente quedaba debajo del borde y parecía que el clic no hacía nada.
  const ir = (n: number) => {
    setDir(n >= paso ? 'adelante' : 'atras');
    setPaso(n);
    requestAnimationFrame(() => {
      const el = caja.current;
      if (!el || el.getBoundingClientRect().top < 80) return;
      const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ behavior: quieto ? 'auto' : 'smooth', block: 'start' });
    });
  };
  const elegirCliente = (c: ClienteFlujo) => { setCliente(c); setModo(null); ir(1); };
  const elegirModo = (m: Modo) => { setModo(m); ir(2); };

  const elegido = [cliente?.name, modo ? MODOS.find((m) => m.key === modo)?.titulo : undefined, undefined];
  const href = (etapa?: Etapa) => {
    const q = new URLSearchParams();
    if (modo && modo !== 'all') q.set('modo', modo);
    if (etapa) q.set('etapa', etapa);
    const s = q.toString();
    return `/${cliente?.slug}/ideas${s ? `?${s}` : ''}`;
  };

  return (
    <section ref={caja} className="rr-flujo" aria-label="Elige qué vas a trabajar">
      {/* Pasos arriba: dónde estoy, qué elegí y cómo volver. */}
      <ol className="rr-stepper" style={{ ['--rr-avance' as string]: `${(paso / 2) * 100}%` }}>
        {PASOS.map((nombre, i) => {
          const hecho = i < paso;
          return (
            <li key={nombre} data-estado={i === paso ? 'actual' : hecho ? 'hecho' : 'pendiente'}>
              <button type="button" disabled={!hecho} onClick={() => ir(i)} aria-current={i === paso ? 'step' : undefined}>
                <span className="rr-stepper-num">{hecho ? '✓' : i + 1}</span>
                <span className="rr-stepper-txt">
                  <span>{nombre}</span>
                  {hecho && elegido[i] && <strong>{elegido[i]}</strong>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <div key={paso} className={`rr-flujo-panel rr-flujo-${dir}`}>
        {paso === 0 && (
          <>
            <h2 className="rr-flujo-titulo">¿Para quién es?</h2>
            <div className="rr-opciones rr-opciones-clientes">
              {clientes.map((c, i) => (
                <button key={c.slug} type="button" onClick={() => elegirCliente(c)}
                  className="rr-opcion rr-opcion-cliente" style={{ ['--i' as string]: i, ['--marca' as string]: c.color ?? '#be076d' }}>
                  <span className="rr-opcion-luz" aria-hidden="true" />
                  {c.logo
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={c.logo} alt="" className="rr-opcion-logo" />
                    : <span aria-hidden="true" className="rr-opcion-logo rr-opcion-inicial">{c.name.slice(0, 1)}</span>}
                  <span className="rr-opcion-cuerpo">
                    <span className="rr-opcion-meta">{c.interno ? 'Contenido propio de RR' : 'Cliente'}{c.esActual ? ' · Aquí estás' : ''}</span>
                    <span className="rr-opcion-nombre">{c.name}</span>
                    <span className="rr-opcion-datos">
                      <span><b>{c.conteo.all.todas}</b> piezas</span>
                      {c.porVotar > 0 && <span className="rr-chip-mostaza">{c.porVotar} por votar</span>}
                    </span>
                    <span className="rr-mini-etapas" aria-hidden="true">
                      {ETAPAS.map((e) => (
                        <span key={e.key} style={{ flexGrow: Math.max(c.conteo.all[e.key], 0.15) }} data-etapa={e.key} />
                      ))}
                    </span>
                  </span>
                  <span className="rr-opcion-flecha" aria-hidden="true">→</span>
                </button>
              ))}
            </div>
          </>
        )}

        {paso === 1 && cliente && (
          <>
            <h2 className="rr-flujo-titulo">¿Cómo se produce?</h2>
            <div className="rr-opciones rr-opciones-modo">
              {MODOS.map((m, i) => (
                <button key={m.key} type="button" onClick={() => elegirModo(m.key)}
                  className="rr-opcion rr-opcion-modo" data-modo={m.key} style={{ ['--i' as string]: i }}>
                  <span className="rr-opcion-luz" aria-hidden="true" />
                  <span className="rr-modo-icono" aria-hidden="true">{m.icono}</span>
                  <span className="rr-opcion-nombre">{m.titulo}</span>
                  <span className="rr-opcion-texto">{m.texto}</span>
                  <span className="rr-opcion-cuenta"><b>{cliente.conteo[m.key].todas}</b> piezas</span>
                </button>
              ))}
            </div>
          </>
        )}

        {paso === 2 && cliente && modo && (
          <>
            <h2 className="rr-flujo-titulo">¿En qué etapa?</h2>
            <div className="rr-opciones rr-opciones-etapa">
              {ETAPAS.map((e, i) => {
                const n = cliente.conteo[modo][e.key];
                return (
                  <Link key={e.key} href={href(e.key)} className="rr-opcion rr-opcion-etapa" data-etapa={e.key}
                    data-vacia={n === 0 ? 'si' : undefined} style={{ ['--i' as string]: i }}>
                    <span className="rr-opcion-luz" aria-hidden="true" />
                    <span className="rr-etapa-num">{e.num}</span>
                    <span className="rr-opcion-nombre">{e.titulo}</span>
                    <span className="rr-opcion-texto">{e.texto}</span>
                    <span className="rr-etapa-cuenta">{n}</span>
                  </Link>
                );
              })}
            </div>
            <div className="rr-flujo-pie">
              <Link href={href()} className="rr-btn-primario">Ver todo el tablero · {cliente.conteo[modo].todas}</Link>
              <Link href={`/${cliente.slug}/ideas/nueva`} className="rr-btn-suave">+ Nueva pieza</Link>
              <Link href={`/${cliente.slug}/herramientas`} className="rr-btn-suave">Herramientas</Link>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
