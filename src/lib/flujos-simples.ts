import { allowedTransitions, ROLE_KEYS, type RoleKey, type WorkflowStatus } from '@/lib/flow';

/**
 * Lo que el tablero puede LEER del flujo sin moverlo.
 *
 * Dos cosas chicas y una sola regla detrás: nada de esto se escribe a mano. El
 * encabezado de columnas dice cuántas columnas hay de verdad (el tablero tenía
 * un `/ 04` fijo con cinco columnas derivadas de `BOARD_COLUMNS`), y el próximo
 * paso de cada tarjeta sale de `allowedTransitions(role, status)` — la misma
 * función que pinta los botones de la ficha y que valida la transición en la
 * API. Una segunda lista de movimientos acá volvería a contar otra historia.
 */

/** Un movimiento del motor, con su texto: es lo que la tarjeta muestra. */
export type ProximoPaso = { to: WorkflowStatus; label: string };

/**
 * La siguiente acción válida para un rol y un estado, o `null`.
 *
 * Devuelve UNA: la primera que ofrece el motor, en el orden en que el motor la
 * escribe. El motor ya ordena sus salidas por la salida normal del estado
 * (`internal_review` ofrece votación antes que ir directo al cliente), así que
 * preferir una acá sería una segunda opinión sobre el flujo.
 *
 * `role` y `status` entran como `string` porque vienen de la cookie y de la
 * fila de la base, no del compilador: un rol que no está en `ROLE_KEYS` o un
 * estado que ya no está en la tabla de transiciones devuelven `null` en vez de
 * romper el render del tablero. `null` es la respuesta honesta: la tarjeta no
 * muestra ningún paso, porque no hay ninguno.
 */
export function proximoPaso(role: string, status: string): ProximoPaso | null {
  if (!ROLE_KEYS.includes(role as RoleKey)) return null;
  const [paso] = allowedTransitions(role as RoleKey, status as WorkflowStatus);
  return paso ? { to: paso.to, label: paso.label } : null;
}

/**
 * La posición de una columna en el encabezado: `01 / 05`.
 *
 * El total se recibe como argumento porque las columnas que se pintan dependen
 * del filtro de fase: con todo a la vista son las de `BOARD_COLUMNS`, y con una
 * fase elegida es una sola. Con el número escrito a mano el encabezado decía
 * `/ 04` mientras el tablero mostraba cinco columnas.
 */
export function posicionDeColumna(indice: number, total: number): string {
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${dos(indice + 1)} / ${dos(total)}`;
}
