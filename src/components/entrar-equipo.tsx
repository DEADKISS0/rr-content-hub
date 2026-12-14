'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { entrarConCodigo, type PersonaHub } from '@/lib/hub-client';
import { guardarPerfil } from '@/lib/perfil-votante';

/**
 * 2026-12-14. MEDIDO: `/api/entrar` y `entrarConCodigo` existían, pero desde que
 * se borró `/login` (88f3324) ninguna pantalla los llamaba. Sin cookie el guard
 * devuelve `client_viewer` (solo lectura), así que el equipo no podía crear
 * piezas, escribir guiones, subir crudo ni mover el tablero: los botones ni
 * aparecían. Esta es la puerta, en la barra, sin pantalla aparte: los cuatro
 * dígitos del cliente y tu nombre, y la página se recarga con tu rol.
 */
export function EntrarEquipo({ destacado = false }: { destacado?: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const [codigo, setCodigo] = useState('');
  const [personas, setPersonas] = useState<PersonaHub[] | null>(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);
  const caja = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener('click', fuera);
    return () => document.removeEventListener('click', fuera);
  }, [abierto]);

  async function buscar(e: FormEvent) {
    e.preventDefault();
    setCargando(true);
    setError('');
    const r = await entrarConCodigo(codigo);
    setCargando(false);
    if (!r.ok) return setError(r.error);
    if (r.personas.length === 0) return setError('Ese código no tiene equipo cargado.');
    setPersonas(r.personas);
  }

  async function elegir(persona: PersonaHub) {
    setCargando(true);
    setError('');
    const r = await entrarConCodigo(codigo, persona);
    if (!r.ok) {
      setCargando(false);
      return setError(r.error);
    }
    // Entrar ya dice quién eres: ese mismo nombre vota. Así no hay un segundo
    // paso de «elegir quién vota» (Santiago, 2026-12-14: «no entiendo eso del
    // código, el nombre, simplifica todo eso»).
    guardarPerfil({ email: persona.correo, nombre: persona.nombre });
    window.location.reload();
  }

  return (
    <div ref={caja} className="relative">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        className={destacado ? 'rr-btn-entrar rr-btn-entrar--grande' : 'rr-btn-entrar'}
        aria-expanded={abierto}
      >
        Entrar
      </button>
      {abierto && (
        <div className="rr-popover absolute right-0 z-40 mt-2 w-72 p-4" role="dialog" aria-label="Entrar">
          {!personas ? (
            <form onSubmit={buscar} className="space-y-3">
              <label className="block text-sm text-blanco-80" htmlFor="rr-codigo">Código de 4 números</label>
              <input
                id="rr-codigo"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={4}
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="rr-input-codigo"
                placeholder="••••"
                autoFocus
              />
              <p className="text-xs text-blanco-50">Te lo da RR Aliados. Es el mismo para todo el equipo del cliente.</p>
              <button type="submit" disabled={cargando || codigo.length !== 4} className="rr-btn-primario w-full">
                {cargando ? 'Comprobando…' : 'Seguir'}
              </button>
            </form>
          ) : (
            <div className="space-y-2">
              <p className="text-sm text-blanco-80">¿Quién eres? Toca tu nombre.</p>
              <ul className="max-h-64 space-y-1 overflow-auto">
                {personas.map((p) => (
                  <li key={p.correo}>
                    <button type="button" disabled={cargando} onClick={() => void elegir(p)} className="rr-persona">
                      <span aria-hidden className="rr-avatar">{(p.nombre || '?').slice(0, 1).toUpperCase()}</span>
                      {p.nombre || 'Persona del equipo'}
                    </button>
                  </li>
                ))}
              </ul>
              <button type="button" onClick={() => { setPersonas(null); setCodigo(''); }} className="text-xs text-blanco-50 underline">
                Otro código
              </button>
            </div>
          )}
          {error && <p role="alert" className="mt-3 text-sm text-mostaza">{error}</p>}
        </div>
      )}
    </div>
  );
}
