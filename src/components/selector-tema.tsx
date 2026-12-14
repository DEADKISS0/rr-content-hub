'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { normalizarTema, resolverTema, RR_THEME_KEY, RR_THEME_QUERY, type TemaRR } from '@/lib/rr-theme';

const EVENTO = 'rr-tema-cambio';
function leerTema() {
  return normalizarTema(document.documentElement.dataset.rrThemePreference);
}

function aplicarTema(preferencia: TemaRR, guardar: boolean) {
  const raiz = document.documentElement;
  raiz.dataset.rrThemePreference = preferencia;
  raiz.dataset.rrTheme = resolverTema(preferencia, window.matchMedia(RR_THEME_QUERY).matches);
  if (guardar) {
    try { window.localStorage.setItem(RR_THEME_KEY, preferencia); } catch { /* Mantener la preferencia durante esta visita. */ }
    window.dispatchEvent(new Event(EVENTO));
  }
}

function suscribir(cambiar: () => void) {
  const evento = (e: StorageEvent) => {
    if (e.key === RR_THEME_KEY || e.key === null) {
      aplicarTema(normalizarTema(e.newValue), false);
      cambiar();
    }
  };
  window.addEventListener(EVENTO, cambiar);
  window.addEventListener('storage', evento);
  return () => {
    window.removeEventListener(EVENTO, cambiar);
    window.removeEventListener('storage', evento);
  };
}

export function SelectorTema({ compacto = false }: { compacto?: boolean }) {
  const tema = useSyncExternalStore(suscribir, leerTema, () => 'dark' as TemaRR);
  useEffect(() => {
    const media = window.matchMedia(RR_THEME_QUERY);
    const sincronizar = () => aplicarTema(leerTema(), false);
    media.addEventListener('change', sincronizar);
    return () => media.removeEventListener('change', sincronizar);
  }, []);
  return <label className={`rr-theme-select${compacto ? ' rr-theme-select--compact' : ''}`}>
    <span>Tema</span>
    <select aria-label="Tema de color" value={tema} onChange={e => aplicarTema(normalizarTema(e.target.value), true)}>
      <option value="dark">Oscuro</option>
      <option value="light">Claro</option>
      <option value="system">Como el equipo</option>
    </select>
  </label>;
}
