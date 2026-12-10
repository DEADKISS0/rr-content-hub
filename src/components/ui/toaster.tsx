'use client';

import { useEffect, useState } from 'react';
import { EVENTO_AVISO, type Aviso } from '@/lib/toast';

const DURACION_MS = 3800;

const TONO: Record<Aviso['tono'], string> = {
  ok: 'border-mostaza text-blanco',
  error: 'border-fucsia text-blanco',
  info: 'border-blanco-40 text-blanco',
};

/** Pila de avisos, abajo y centrada en celular, abajo a la derecha en escritorio. */
export function Toaster() {
  const [avisos, setAvisos] = useState<Aviso[]>([]);

  useEffect(() => {
    const alAvisar = (event: Event) => {
      const aviso = (event as CustomEvent<Aviso>).detail;
      setAvisos((lista) => [...lista.slice(-2), aviso]);
      window.setTimeout(() => setAvisos((lista) => lista.filter((a) => a.id !== aviso.id)), DURACION_MS);
    };
    window.addEventListener(EVENTO_AVISO, alAvisar);
    return () => window.removeEventListener(EVENTO_AVISO, alAvisar);
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 bottom-36 z-[60] flex flex-col items-center gap-2 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:items-end md:bottom-6"
    >
      {avisos.map((aviso) => (
        <p
          key={aviso.id}
          className={`toast-in pointer-events-auto w-full max-w-sm border-l-4 bg-negro px-4 py-3 text-sm leading-5 shadow-2xl ring-1 ring-blanco-20 ${TONO[aviso.tono]}`}
        >
          {aviso.texto}
        </p>
      ))}
    </div>
  );
}
