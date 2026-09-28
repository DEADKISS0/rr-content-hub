import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getProject } from '@/lib/data';
import { getAdLibraryFromServer } from '@/lib/ad-library-server';
import { AdLibraryPanel, BridgePostMessage } from '@/components/ad-library-panel';

/**
 * La biblioteca de anuncios, como página propia.
 *
 * Es la ruta a la que apunta el `<iframe>` del formulario de creación, y por
 * eso el componente va en modo `elegir` y se comunica con el padre por
 * `postMessage`: un iframe no puede devolver un objeto a quien lo puso, solo
 * dejar un mensaje. La misma pantalla, abierta en pestaña, sirve para revisar
 * el catálogo entero; el modo `ver` no pone botones de elegir.
 *
 * ⚠️ `?embed=1` quita la cabecera. Un iframe con el menú de la aplicación
 * dentro es un menú que no lleva a ninguna parte: los enlaces se rompen dentro
 * del marco. El padre ya tiene su navegación, y repetirla dentro del recuadro
 * solo gasta el ancho que la biblioteca necesita.
 *
 * Los anuncios NO se leen con `getAdLibrary()` de `data.ts`: esa va con el
 * cliente anon de la página y esta tabla tiene `revoke` para `anon`, así que
 * devolvía `permission denied` siempre. Van por la ruta del servidor, que
 * comprueba el rol y usa el cliente `service`. El detalle está en
 * `ad-library-server.ts`.
 */

export const metadata: Metadata = { title: 'Biblioteca de anuncios · RR Content Hub' };

export default async function BibliotecaPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectSlug: string }>;
  searchParams: Promise<{ embed?: string }>;
}) {
  const [{ projectSlug }, { embed }] = await Promise.all([params, searchParams]);
  const { project } = await getProject(projectSlug);
  if (!project) notFound();

  const { ads, error } = await getAdLibraryFromServer(project.id);
  const embebido = embed === '1';

  return (
    <Suspense fallback={null}>
      <div className={embebido ? 'p-0' : 'p-6'}>
        {!embebido && (
          <header className="mb-6">
            <p className="eyebrow text-fucsia">[BIBLIOTECA DE ANUNCIOS]</p>
            <h1 className="mt-2 font-display text-2xl font-bold text-blanco">Anuncios ya producidos</h1>
            <p className="mt-2 max-w-prose text-sm leading-6 text-blanco-60">
              El archivo de piezas de pauta que ya salieron. Al crear una pieza de pauta se elige de aquí,
              en vez de pegar un link suelto: la ficha del anuncio (copy, marca, público) se lee por relación,
              así que se corrige una vez y todas las piezas lo ven actualizado.
            </p>
          </header>
        )}

        {error && (
          <p role="alert" className="mb-4 border-l-4 border-l-mostaza bg-blanco-05 px-4 py-3 text-sm text-blanco-80">
            No se pudo leer la biblioteca ({error}). Puedes seguir pegando el link a mano.
          </p>
        )}

        <BridgePostMessage />
        <AdLibraryPanel ads={ads} />
      </div>
    </Suspense>
  );
}
