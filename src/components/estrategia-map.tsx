import type { MapaEstrategia } from '@/lib/estrategia-map';
import { GraficasBanco } from './graficas-banco';

/**
 * El mapa estratégico de un cliente, en pantalla.
 *
 * Qué es y qué NO es: es un diagrama del PROCESO —en qué tramo está cada pieza,
 * cómo se reparte y qué le falta— armado con columnas que hoy tienen filas. No
 * es un tablero de rendimiento: alcance, interacción y conversión no se pintan
 * porque ninguna tabla los registra, y las metas no aparecen porque no hay
 * ninguna escrita. La leyenda lo dice en la primera línea para que nadie lea
 * estas cifras como resultados.
 *
 * Los repartos vienen armados de `lib/estrategia-map.ts` y se pintan con
 * `GraficasBanco`, que ya es la pieza que dibuja barras en el hub: dos maneras
 * de dibujar la misma barra terminan midiendo distinto.
 *
 * Componente de servidor: no hay estado ni animación propia. Las barras de los
 * repartos animan dentro de `GraficasBanco`; las del flujo son estáticas, que
 * es lo que se quiere en un diagrama que se lee de un vistazo.
 */
export function EstrategiaMapa({ proyecto, mapa }: { proyecto: string; mapa: MapaEstrategia }) {
  // El máximo de las fases es el largo de la barra más alta. Con cero piezas el
  // divisor queda en 1 para no dividir por cero: todas las barras salen vacías.
  const maximo = Math.max(...mapa.fases.map((fase) => fase.valor), 1);
  const cifras: { etiqueta: string; valor: number; ayuda: string }[] = [
    { etiqueta: 'PIEZAS EN EL BANCO', valor: mapa.total, ayuda: 'Todo lo que este cliente tiene registrado, en cualquier fase.' },
    { etiqueta: 'CON FECHA DE SALIDA', valor: mapa.piezas.conFecha, ayuda: 'Piezas con `due_at`: se pueden planear y atrasar.' },
    { etiqueta: 'PUBLICADAS', valor: mapa.piezas.publicadas, ayuda: 'Piezas marcadas como publicadas en el flujo.' },
    { etiqueta: 'PUBLICADAS CON ENLACE', valor: mapa.piezas.conEnlace, ayuda: 'Publicadas que además tienen la URL de salida guardada.' },
  ];

  return (
    <main className="min-h-screen bg-negro">
      <div className="mx-auto max-w-7xl px-5 py-10 md:px-10">
        <p className="eyebrow">[{proyecto.toUpperCase()} · MAPA ESTRATÉGICO]</p>
        <h1 className="display-title">El proceso,<br />en un mapa.</h1>

        {/* La leyenda va antes que cualquier cifra: es la condición para leerlas. */}
        <div className="mt-6 border-l-4 border-mostaza bg-blanco-05 p-4">
          <p className="font-mono text-sm font-bold tracking-[0.08em] text-blanco">PROCESO, NO RENDIMIENTO</p>
          <p className="mt-2 max-w-3xl font-mono text-[11px] leading-5 text-blanco-70">
            Cada número sale de una columna que hoy tiene filas: la fase de cada pieza, su
            arista, su tipo de contenido, quién la propuso, los votos y las fechas. El
            rendimiento —alcance, interacción, conversión— no se muestra porque ninguna tabla
            lo registra todavía. Y no hay metas ni objetivos escritos aquí: si un dato no está
            en la base de este cliente, no aparece.
          </p>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {cifras.map((cifra) => (
            <div key={cifra.etiqueta} className="border border-blanco-20 p-4">
              <p className="font-mono text-[10px] text-blanco-60">{cifra.etiqueta}</p>
              <p className="mt-1 font-display text-3xl font-bold tabular-nums text-blanco">{cifra.valor}</p>
              <p className="mt-2 text-[11px] leading-4 text-blanco-50">{cifra.ayuda}</p>
            </div>
          ))}
        </div>

        {/* El diagrama: los tramos del flujo en su orden. Se pintan todos, también
            los que están en cero: una fase que desaparece se lee como "no aplica". */}
        <section className="mt-6 border border-blanco-20 p-4">
          <p className="mono-label text-blanco-50">CÓMO AVANZA EL PROCESO</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {mapa.fases.map((fase) => (
              <div key={fase.clave} className="border border-blanco-10 p-3">
                <p className="font-mono text-[10px] tracking-[0.08em] text-blanco-60">{fase.etiqueta}</p>
                <p className="mt-1 font-display text-2xl font-bold tabular-nums text-blanco">{fase.valor}</p>
                <span className="mt-2 block h-1.5 bg-blanco-10" aria-hidden="true">
                  <span
                    className={`block h-full ${fase.valor > 0 ? 'bg-fucsia' : 'bg-blanco-30'}`}
                    style={{ width: `${Math.round((fase.valor / maximo) * 100)}%` }}
                  />
                </span>
                <p className="mt-2 text-[10px] leading-4 text-blanco-50">{fase.detalle}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Las brechas: lo que falta, con su denominador. Un hueco sin "de cuántas"
            no se puede priorizar. */}
        <section className="mt-4 border border-blanco-20 p-4">
          <p className="mono-label text-blanco-50">QUÉ FALTA EN ESTE CLIENTE</p>
          <ul className="mt-3">
            {mapa.brechas.map((brecha) => (
              <li key={brecha.clave} className="border-b border-blanco-10 py-3 last:border-b-0">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-mono text-xs text-blanco">{brecha.etiqueta}</span>
                  <span className="font-mono text-xs tabular-nums text-blanco-60">
                    <span className={`text-base font-bold ${brecha.valor > 0 ? 'text-mostaza' : 'text-blanco'}`}>{brecha.valor}</span>
                    {' '}de {brecha.de}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-4 text-blanco-50">{brecha.mide}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <GraficasBanco graficas={mapa.series} />
    </main>
  );
}
