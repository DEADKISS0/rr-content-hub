/**
 * Qué clientes están activos hoy.
 *
 * Santiago, 2026-12-14: «no pondrías a Candilejas, no pondrías a Wundeer como
 * clientes porque ellos ya no son clientes como tal activos». Se guarda la lista
 * de los que están EN PAUSA, no la de los activos: un cliente nuevo que se dé de
 * alta sale en la portada sin tocar este archivo.
 *
 * Los que están en pausa no se borran ni se esconden del todo: siguen a un clic,
 * en el bloque plegado «En pausa» de la portada, con sus piezas intactas.
 */
export const CLIENTES_EN_PAUSA: ReadonlySet<string> = new Set(['candilejas', 'wundeer']);

/** El espacio de RR: contenido propio, no un cliente. */
export const ESPACIO_INTERNO = 'rr-interno';

export function estaActivo(slug: string): boolean {
  return !CLIENTES_EN_PAUSA.has(slug);
}
