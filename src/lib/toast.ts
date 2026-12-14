/**
 * Avisos breves que sobreviven a `router.refresh()` (Fase 1, 2026-12-10).
 *
 * Antes cada acción pintaba su aviso dentro del propio componente y esperaba
 * 1,2 a 2,2 s con `setTimeout` antes de refrescar, porque el refresco se llevaba
 * el aviso. El aviso ahora vive en el cascarón (`<Toaster />`), así que la
 * pantalla puede refrescarse al instante sin que la confirmación desaparezca.
 */
export type TonoAviso = 'ok' | 'error' | 'info';
export type Aviso = { id: number; texto: string; tono: TonoAviso };

export const EVENTO_AVISO = 'rr-hub-aviso';

let siguiente = 1;

export function avisar(texto: string, tono: TonoAviso = 'ok') {
  if (typeof window === 'undefined') return;
  const aviso: Aviso = { id: siguiente++, texto, tono };
  window.dispatchEvent(new CustomEvent<Aviso>(EVENTO_AVISO, { detail: aviso }));
}
