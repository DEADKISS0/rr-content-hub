'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect } from 'react';

/**
 * Error de una pantalla del proyecto.
 *
 * Fase 1 (2026-12-10): antes mostraba `error.message` tal cual al usuario, que
 * en producción es un texto técnico (o el de Supabase) y no dice qué hacer. Ahora
 * dice qué pasó en llano, ofrece reintentar y una salida al tablero, y deja el
 * código `digest` para poder buscar el error en los registros.
 */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const params = useParams<{ projectSlug?: string }>();

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="mx-auto flex min-h-[50vh] max-w-md flex-col items-start justify-center gap-4 p-6">
      <p className="eyebrow">[NO CARGÓ]</p>
      <h2 className="font-display text-2xl font-bold text-blanco">Esta pantalla no se pudo cargar.</h2>
      <p className="text-sm leading-6 text-blanco-70">
        No se perdió nada de lo que hiciste. Suele ser la conexión: reintenta y, si sigue, vuelve al tablero.
      </p>
      {process.env.NODE_ENV !== 'production' && error.message && (
        <pre className="w-full overflow-x-auto border border-blanco-20 p-3 font-mono text-xs text-blanco-60">{error.message}</pre>
      )}
      <div className="mt-2 flex flex-wrap gap-3">
        <button onClick={() => reset()} className="btn-brutal">Reintentar</button>
        {params.projectSlug && (
          <Link href={`/${params.projectSlug}`} className="btn-ghost inline-flex min-h-[44px] items-center">Volver al tablero</Link>
        )}
      </div>
      {error.digest && <p className="font-mono text-xs text-blanco-50">Código: {error.digest}</p>}
    </div>
  );
}
