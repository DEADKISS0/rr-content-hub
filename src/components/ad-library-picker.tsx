'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { AdLibraryPanel } from '@/components/ad-library-panel';
import { esElegible, type AdEntry } from '@/lib/ad-library';
import { Icon } from './ui/icons';

/**
 * La biblioteca embebida en el formulario de creación.
 *
 * Es un iframe a propósito, y no un `<dialog>` con la lista dentro. El motivo
 * es que la biblioteca tiene su propia URL (`/wundeer/biblioteca`): así se abre
 * en pestaña, se puede compartir y puede crecer sin tocar el formulario. El
 * precio es que hay que hablar por `postMessage`, que es lo que hace este
 * componente — y lo hace en un solo sitio, en vez de repartir la lógica del
 * iframe por tres componentes.
 *
 * ⚠️ El `origin` del mensaje se COMPRUEBA. Aceptar cualquier `postMessage` en
 * una página donde basta con mandar un JSON para rellenar el formulario es
 * dejar que cualquier pestaña abierta en el navegador escriba dentro. Se
 * compara contra `window.location.origin` y todo lo que no coincida se ignora.
 *
 * El botón de cerrar es propio y está arriba a la derecha: la guía del repo
 * ya cuenta el caso de un overlay que tapa lo que tapa, así que el recuadro no
 * es modal a pantalla completa sino un panel con su propio borde, que se puede
 * cerrar y volver a abrir sin perder nada.
 */
export function AdLibraryPicker({
  projectSlug,
  open,
  onClose,
  onElegir,
}: {
  projectSlug: string;
  open: boolean;
  onClose: () => void;
  /** Recibe el anuncio elegido, ya validado. */
  onElegir: (ad: AdEntry) => void;
}) {
  if (!open) return null;
  return (
    <div className="border border-blanco-20 bg-negro" role="dialog" aria-label="Biblioteca de anuncios">
      <header className="flex items-center justify-between gap-3 border-b border-blanco-20 px-4 py-3">
        <div>
          <p className="eyebrow text-fucsia">[BIBLIOTECA DE ANUNCIOS]</p>
          <p className="mt-1 text-xs text-blanco-50">Elige el anuncio del que parte esta pieza de pauta.</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar la biblioteca de anuncios"
          className="border border-blanco-30 p-1.5 text-blanco-60 hover:border-fucsia hover:text-blanco"
        >
          <Icon name="close" size={14} />
        </button>
      </header>

      <div className="p-3">
        <EscuchaMensajes onElegir={onElegir} />
        <iframe
          src={`/${projectSlug}/biblioteca?embed=1`}
          title="Biblioteca de anuncios"
          className="h-[70vh] w-full border border-blanco-20 bg-negro"
        />
      </div>
    </div>
  );
}

/**
 * Recibe el anuncio elegido del iframe y se lo pasa al padre.
 *
 * Va en un hijo y no en el componente de arriba a propósito: si el `useEffect`
 * del listener viviera en el padre, se registraría y desregistraría con cada
 * abrir y cerrar del panel, y se perdería el mensaje si el iframe lo enviara en
 * el instante en que el panel se cerraba. Montado una vez dentro del diálogo,
 * el listener existe mientras el marco está en pantalla, que es cuando puede
 * llegar un mensaje.
 */
function EscuchaMensajes({ onElegir }: { onElegir: (ad: AdEntry) => void }) {
  const [error, setError] = useState('');
  // La referencia ESTABILIZADA es lo que arregla el fallo: `onElegir` la crea
  // el padre en cada render, así que sin esto el `useEffect` de abajo se
  // desregistraba y re-registraba en cada render también, y el mensaje podía
  // llegar en el hueco entre ambos. Medido: el iframe elegía, el evento interno
  // se disparaba bien, y el padre no recibía nada.
  const alElegirRef = useRef(onElegir);
  alElegirRef.current = onElegir;

  useEffect(() => {
    function recibir(event: MessageEvent) {
      // 1. Solo del mismo origen: un iframe de terceros podría estar en la
      //    página y mandarnos lo que quisiera.
      if (event.origin !== window.location.origin) return;
      const datos = event.data as { type?: string; ad?: AdEntry } | null;
      if (!datos || datos.type !== 'rr-hub:ad-elegido' || !datos.ad) return;

      const ad = datos.ad;
      // 2. Se revalida en el padre, no se confía en lo que dice el marco. El
      //    iframe es código nuestro, pero los datos vienen de la base y la base
      //    puede traer un anuncio sin link: sin esta comprobación, una pieza
      //    nace sin referencia y el formulario no lo detecta hasta enviar.
      if (!esElegible(ad)) {
        setError('Ese anuncio no se puede elegir: no tiene un enlace público o está marcado como no vigente.');
        return;
      }
      alElegirRef.current(ad);
    }
    // Una sola vez al montar: el listener no depende de la función que avisa.
    window.addEventListener('message', recibir);
    return () => window.removeEventListener('message', recibir);
  }, []);

  if (!error) return null;
  return (
    <p role="alert" className="mb-3 border-l-4 border-l-mostaza bg-blanco-05 px-4 py-3 text-sm text-blanco-80">
      {error}
    </p>
  );
}

/** Botón que abre la biblioteca. Vive junto al campo de referencia, no suelto. */
export function BotonBiblioteca({ projectSlug, onElegir, disabled }: { projectSlug: string; onElegir: (ad: AdEntry) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="btn-brutal mt-2"
        title={disabled ? 'Disponible cuando la pieza es de pauta' : 'Elegir un anuncio de la biblioteca'}
      >
        <span className="flex items-center gap-2">
          <Icon name="search" size={13} />
          {open ? 'CERRAR BIBLIOTECA' : 'ELEGIR DE LA BIBLIOTECA'}
        </span>
      </button>

      {open && (
        <div className="mt-3 anim-pop">
          <AdLibraryPicker
            projectSlug={projectSlug}
            open
            onClose={() => setOpen(false)}
            onElegir={(ad) => {
              onElegir(ad);
              // Se cierra al elegir: el propósito del marco se cumplió y la
              // persona tiene que volver al formulario a seguir. Dejarla
              // abierta tapa el campo de referencia que acaba de cambiar.
              setOpen(false);
            }}
          />
        </div>
      )}
    </>
  );
}
