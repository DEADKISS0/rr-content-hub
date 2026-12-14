'use client';

import { useEffect } from 'react';

/**
 * Quita las MAYÚSCULAS SOSTENIDAS de lo que se ve en pantalla.
 *
 * Santiago, 2026-12-14: «mucha letra… súper difícil de navegar». La ficha, la
 * votación, los comentarios y varios títulos que llegan de los datos venían
 * enteros en mayúsculas («ELEGIR QUIÉN VOTA», «PELIGROS DE DORMIRSE
 * MANEJANDO»), con prefijos de código como «// VOTACIÓN INTERNA». Se lee como
 * una terminal. Cambiar cada cadena una por una rompía pruebas y dejaba fuera
 * los títulos que escribe la gente, así que se corrige donde se ve: el texto
 * visible pasa a tipo de oración y las siglas se respetan.
 *
 * Solo toca nodos de texto ya pintados. No toca campos, opciones de un select
 * (su texto puede ser su valor), código ni zonas editables, y no cambia nada
 * de lo que se guarda.
 */
const SIGLAS = new Set(['RR', 'IA', 'C2LS', 'SEO', 'GEO', 'URL', 'PDF', 'MP4', 'CTA', 'UGC', 'ID', 'OK', 'TV', 'B2B', 'B2C', 'CEO', 'GPS', 'API', 'AI', 'UX', 'UI']);
const SALTAR = 'input, textarea, select, option, script, style, code, pre, kbd, [contenteditable], [data-sin-tipografia]';
const MAYUS = /[A-ZÁÉÍÓÚÑÜ]/;
const MINUS = /[a-záéíóúñü]/;

function oracion(texto: string): string {
  let limpio = texto.replace(/^(\s*)\/\/\s*/, '$1');
  let primera = true;
  limpio = limpio.replace(/[A-Za-zÁÉÍÓÚÑÜáéíóúñü0-9]+/g, (palabra) => {
    const sigla = SIGLAS.has(palabra) || /\d/.test(palabra);
    const nueva = sigla ? palabra : primera ? palabra.charAt(0) + palabra.slice(1).toLowerCase() : palabra.toLowerCase();
    primera = false;
    return nueva;
  });
  // Después de un punto, la oración vuelve a empezar con mayúscula.
  return limpio.replace(/([.!?]\s+)([a-záéíóúñü])/g, (_m, p: string, l: string) => p + l.toUpperCase());
}

/** Solo cambia textos que gritan: sin minúsculas y con al menos cuatro letras seguidas. */
function grita(texto: string): boolean {
  if (/^\s*NO\s*$/.test(texto)) return true;
  return MAYUS.test(texto) && !MINUS.test(texto) && /[A-ZÁÉÍÓÚÑÜ]{4,}/.test(texto);
}

function corregir(raiz: Node) {
  const paseo = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  let nodo = paseo.nextNode();
  while (nodo) {
    const texto = nodo.nodeValue ?? '';
    const padre = nodo.parentElement;
    if (padre && texto.trim() && !padre.closest(SALTAR)) {
      if (grita(texto)) nodo.nodeValue = oracion(texto);
      else if (/^\s*\/\/\s/.test(texto)) nodo.nodeValue = texto.replace(/^(\s*)\/\/\s*/, '$1');
    }
    nodo = paseo.nextNode();
  }
}

export function TipografiaOracion() {
  useEffect(() => {
    corregir(document.body);
    let pendiente = 0;
    const cola = new Set<Node>();
    const observador = new MutationObserver((cambios) => {
      for (const c of cambios) {
        if (c.type === 'characterData') cola.add(c.target.parentNode ?? c.target);
        c.addedNodes.forEach((n) => cola.add(n.nodeType === Node.TEXT_NODE ? (n.parentNode ?? n) : n));
      }
      if (!pendiente) pendiente = requestAnimationFrame(() => {
        pendiente = 0;
        cola.forEach((n) => { if (n.isConnected) corregir(n); });
        cola.clear();
      });
    });
    observador.observe(document.body, { subtree: true, childList: true, characterData: true });
    return () => { observador.disconnect(); if (pendiente) cancelAnimationFrame(pendiente); };
  }, []);
  return null;
}
