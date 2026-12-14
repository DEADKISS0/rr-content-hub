'use client';

import { useEffect, useState } from 'react';
import { guardarPerfil, type PerfilVotante } from '@/lib/perfil-votante';

/**
 * Elegir quién vota justo donde se vota.
 *
 * Auditoría 2, F6: para votar había que ir antes a un selector de perfil en la
 * barra (que en el celular vive detrás de ENTRAR). Si no, el botón fallaba con
 * un error del servidor. Ahora el primer voto sin perfil abre esta lista en el
 * mismo sitio; al elegir, el perfil queda guardado en el dispositivo y el voto
 * que estaba pendiente sale solo. Los siguientes votos ya no preguntan.
 */
export function PerfilEnLinea({
  slug,
  onElegido,
  onCancelar,
}: {
  slug: string;
  onElegido: (perfil: PerfilVotante) => void;
  onCancelar: () => void;
}) {
  const [personas, setPersonas] = useState<{ equipo: PerfilVotante[]; clientes: PerfilVotante[] } | null>(null);

  useEffect(() => {
    let vivo = true;
    fetch(`/api/workspace/equipo?proyecto=${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { equipo?: PerfilVotante[]; clientes?: PerfilVotante[] }) => {
        if (vivo) setPersonas({ equipo: d.equipo ?? [], clientes: d.clientes ?? [] });
      })
      .catch(() => { if (vivo) setPersonas({ equipo: [], clientes: [] }); });
    return () => { vivo = false; };
  }, [slug]);

  function elegir(perfil: PerfilVotante) {
    guardarPerfil(perfil);
    onElegido(perfil);
  }

  const grupos = personas
    ? ([['EQUIPO', personas.equipo], ['CLIENTE', personas.clientes]] as const).filter(([, lista]) => lista.length > 0)
    : [];

  return (
    <div
      role="group"
      aria-label="Elige quién vota"
      data-testid="perfil-en-linea"
      className="relative z-10 mt-2 border border-mostaza/60 bg-negro p-3 anim-slide-down"
    >
      <p className="font-mono text-[12px] leading-5 text-blanco">¿Quién vota? Se recuerda en este dispositivo.</p>
      {!personas && <p className="mt-2 font-mono text-[12px] text-blanco-60">Cargando perfiles…</p>}
      {personas && grupos.length === 0 && (
        <p className="mt-2 text-sm leading-6 text-blanco-60">
          Todavía no hay perfiles en este cliente. Crea el tuyo con <strong className="text-blanco">REGISTRO RÁPIDO</strong> (en el celular, dentro de ENTRAR).
        </p>
      )}
      {grupos.map(([titulo, lista]) => (
        <div key={titulo} className="mt-2">
          <p className="font-mono text-[12px] text-blanco-50">{titulo}</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {lista.map((p) => (
              <button
                key={p.email}
                type="button"
                onClick={() => elegir(p)}
                className="min-h-[40px] border border-blanco-25 px-3 font-mono text-[12px] text-blanco-80 transition-colors hover:border-mostaza hover:text-blanco"
              >
                {p.nombre || p.email}
              </button>
            ))}
          </div>
        </div>
      ))}
      <button type="button" onClick={onCancelar} className="mt-3 font-mono text-[12px] text-blanco-60 underline hover:text-blanco">
        Cancelar
      </button>
    </div>
  );
}
