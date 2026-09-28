'use client';

import { useEffect, useMemo, useState } from 'react';
import { filtrarAds, esElegible, mensajeVacia, motivoNoElegible, type AdEntry } from '@/lib/ad-library';
import { Icon, type IconName } from './ui/icons';
import { IdeaCover } from './ui/cover';

/**
 * La biblioteca de anuncios, en versión panel Y embebido.
 *
 * Es un componente, no una página, porque vive en dos sitios: como ruta propia
 * (`/wundeer/biblioteca`) para cargarla y corregirla, y dentro de un `<iframe>`
 * en el formulario de creación. Por eso el contrato es `onElegir` y nada más:
 * la misma pantalla sirve para elegir y para administrar, y quien elige no
 * necesita un formulario de alta.
 *
 * ⚠️ Es un Client Component y NO recibe `onElegir` desde el servidor: una
 * función no cruza el límite servidor→cliente, y pasarla da "Functions cannot
 * be passed directly to Client Components" al render. Por eso elige con un
 * evento de `window`, y el reenvío al padre del iframe se hace desde dentro
 * con `BridgePostMessage`, que ya está en cliente y sí puede usar funciones.
 *
 * El mismo componente sirve para las dos cosas: como página, con datos del
 * servidor, y dentro del iframe, con los mismos. De eso viene el `modo`: en
 * `elegir` pone el botón "USAR ESTE"; en `ver`, no.
 */

const EVENTO_AD = 'rr-hub:ad-elegido';

export function AdLibraryPanel({
  ads,
  modo = 'elegir',
}: {
  ads: AdEntry[];
  modo?: 'elegir' | 'ver';
}) {
  const [busqueda, setBusqueda] = useState('');
  const [soloVigentes, setSoloVigentes] = useState(false);

  const visibles = useMemo(() => {
    const filtrados = filtrarAds(ads, busqueda);
    return soloVigentes ? filtrados.filter((ad) => ad.active) : filtrados;
  }, [ads, busqueda, soloVigentes]);

  if (ads.length === 0) {
    // Un hueco mudo se lee como "no funciona". Esto dice qué es y qué hacer.
    return (
      <div className="border-l-4 border-l-mostaza bg-blanco-05 px-5 py-6">
        <p className="eyebrow text-mostaza">[BIBLIOTECA DE ANUNCIOS]</p>
        <p className="mt-3 text-sm leading-6 text-blanco-70">{mensajeVacia()}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="min-w-52 flex-1">
          <span className="mono-label mb-2 block text-blanco-50">// BUSCAR ANUNCIO</span>
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Nombre, plataforma, marca o objetivo…"
            className="input-brutal"
            // El iframe de la biblioteca es un cuadro: Escape debe cerrarlo, no
            // vaciar el campo en el que la persona está escribiendo.
            autoFocus={false}
          />
        </label>
        <label className="flex items-center gap-2 pb-3 font-mono text-[10px] text-blanco-60">
          <input
            type="checkbox"
            checked={soloVigentes}
            onChange={(e) => setSoloVigentes(e.target.checked)}
            className="accent-fucsia"
          />
          SOLO VIGENTES
        </label>
      </div>

      {visibles.length === 0 ? (
        <p role="status" className="border border-blanco-20 bg-blanco-05 px-4 py-3 font-mono text-[10px] leading-5 text-blanco-60">
          {busqueda
            ? `NADA COINCIDE CON «${busqueda}».`
            : 'TODOS LOS ANUNCIOS ESTÁN MARCADOS COMO NO VIGENTES. Desmarca el filtro para verlos.'}
        </p>
      ) : (
        <ul className="grid gap-px border border-blanco-20 bg-blanco-10 sm:grid-cols-2">
          {visibles.map((ad) => (
            <li key={ad.id} className="bg-negro">
              <TarjetaAd ad={ad} puedeElegir={modo === 'elegir'} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Publica el anuncio elegido para que quien esté escuchando lo reciba. */
export function editarEventoAnuncio(ad: AdEntry) {
  window.dispatchEvent(new CustomEvent(EVENTO_AD, { detail: ad }));
}

function TarjetaAd({ ad, puedeElegir }: { ad: AdEntry; puedeElegir: boolean }) {
  const elegible = esElegible(ad);
  const motivo = motivoNoElegible(ad);
  const plataforma = plataformaIcon(ad.platform);

  return (
    <div className={`flex h-full flex-col border-l-2 ${ad.active ? 'border-l-fucsia' : 'border-l-blanco-20'}`}>
      {/* La miniatura es opcional y puede faltar: cuando falta, el arte de
          marca. Nunca un rectángulo vacío, que se lee como una carga rota. */}
      <div className="relative h-32 shrink-0">
        {ad.cover_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- URL externa, sin optimizador
          <img
            src={ad.cover_url}
            alt={`Portada del anuncio ${ad.name}`}
            referrerPolicy="no-referrer"
            className="h-32 w-full object-cover"
          />
        ) : (
          // `IdeaCover` mide `h-16` en `sm`, muy poco para una miniatura: se
          // envuelve en una caja de `h-32` para que el marco de marca tenga la
          // misma altura que una foto y las tarjetas queden alineadas.
          <div className="h-32 [&>div]:!h-32">
            <IdeaCover code={ad.format.slice(0, 6).toUpperCase()} title={ad.name} size="md" format={plataforma} />
          </div>
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-negro via-negro/30 to-transparent" />
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2">
          <span className="border border-blanco-30 bg-negro/80 p-1 text-blanco">
            <Icon name={plataforma} size={12} />
          </span>
          {!ad.active && (
            <span className="bg-mostaza px-1.5 py-0.5 font-mono text-[10px] font-bold text-negro">NO VIGENTE</span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="font-display text-sm font-bold leading-5 text-blanco">{ad.name}</h3>
        <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-blanco-40">
          {ad.platform} · {ad.format}
          {ad.brand ? ` · ${ad.brand}` : ''}
        </p>
        <p className="text-xs leading-5 text-blanco-60">{ad.objective}</p>

        {ad.copy_text && (
          <details className="border-t border-blanco-20 pt-2">
            <summary className="cursor-pointer font-mono text-[10px] text-blanco-50 hover:text-blanco">VER EL COPY</summary>
            <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-blanco-60">{ad.copy_text}</p>
          </details>
        )}

        {motivo && (
          <p className="border-l-2 border-l-mostaza bg-blanco-05 px-2 py-1 font-mono text-[10px] leading-4 text-mostaza">
            {motivo}
          </p>
        )}

        <div className="mt-auto flex items-center gap-2 pt-2">
          <a
            href={ad.external_url}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-[10px] text-blanco-50 underline hover:text-blanco"
          >
            VER EL ANUNCIO ↗
          </a>
          {puedeElegir && (
            <button
              type="button"
              disabled={!elegible}
              onClick={() => editarEventoAnuncio(ad)}
              className="btn-brutal ml-auto"
              title={elegible ? undefined : 'Este anuncio no se puede elegir todavía'}
            >
              USAR ESTE
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * El puente hacia el padre del iframe.
 *
 * ⚠️ El `origin` del mensaje se COMPRUEBA en el padre (ver
 * `ad-library-picker.tsx`). Aquí solo se reenvía, y con
 * `window.location.origin` como destino: sin eso el mensaje viaja a cualquier
 * ventana que haya abierto este marco.
 */
export function BridgePostMessage() {
  const error = useBridgePostMessage();
  if (!error) return null;
  return (
    <p role="alert" className="mb-3 border-l-4 border-l-mostaza bg-blanco-05 px-4 py-3 text-sm text-blanco-80">
      {error}
    </p>
  );
}

function useBridgePostMessage() {
  const [error, setError] = useState('');

  useEffect(() => {
    function alElegir(event: Event) {
      const ad = (event as CustomEvent<AdEntry>).detail;
      if (!ad) return;
      // Se revalida aquí y también en el padre: los datos vienen de la base y
      // un anuncio puede no tener link aunque la columna sea NOT NULL (admite
      // cadena vacía). Sin esto, una pieza nace sin referencia.
      if (!esElegible(ad)) {
        setError('Ese anuncio no se puede elegir: no tiene un enlace público o está marcado como no vigente.');
        return;
      }
      window.parent.postMessage({ type: EVENTO_AD, ad }, window.location.origin);
    }
    window.addEventListener(EVENTO_AD, alElegir);
    return () => window.removeEventListener(EVENTO_AD, alElegir);
  }, []);

  return error;
}

/** Un ícono por plataforma conocida, y `target` para la que no se reconozca. */
function plataformaIcon(platform: string): IconName {
  const p = platform.toLowerCase();
  if (p.includes('instagram') || p.includes('meta') || p.includes('facebook')) return 'image';
  if (p.includes('tiktok') || p.includes('youtube')) return 'video';
  return 'target';
}

export default AdLibraryPanel;
