'use client';

import { useEffect } from 'react';

/**
 * La luz que sigue al mouse sobre tarjetas, opciones y paneles.
 *
 * Santiago, 2026-12-14: «transiciones con el mouse». Un solo oyente para toda la
 * app (no uno por tarjeta): escribe `--mx` y `--my` en la superficie que está
 * debajo del cursor, y el CSS (`rr-entrada.css`) pinta el halo con eso. Va con
 * requestAnimationFrame para no recalcular más de una vez por cuadro, y no hace
 * nada en pantallas táctiles ni con movimiento reducido.
 */
const SUPERFICIES = '.rr-opcion, .brutal-panel, .card-brutal, .rr-card, .rr-herramienta, .rr-ficha-ia';

export function EfectosPuntero() {
  useEffect(() => {
    if (window.matchMedia('(hover: none), (prefers-reduced-motion: reduce)').matches) return;
    let cuadro = 0;
    let ultimo: PointerEvent | null = null;
    const pintar = () => {
      cuadro = 0;
      const e = ultimo;
      if (!e || !(e.target instanceof Element)) return;
      const el = e.target.closest<HTMLElement>(SUPERFICIES);
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
    };
    const mover = (e: PointerEvent) => {
      ultimo = e;
      if (!cuadro) cuadro = requestAnimationFrame(pintar);
    };
    document.addEventListener('pointermove', mover, { passive: true });
    return () => {
      document.removeEventListener('pointermove', mover);
      if (cuadro) cancelAnimationFrame(cuadro);
    };
  }, []);
  return null;
}
