import { allowedTransitions, type RoleKey, type WorkflowStatus } from '@/lib/flow';

/**
 * ¿A qué estado mueve soltar una tarjeta en una columna del tablero?
 *
 * Devuelve el estado destino, o `null` cuando el drop no es válido. No hay
 * tercera respuesta: el tablero no adivina.
 *
 * Por qué hace falta este archivo: una columna del Kanban agrupa VARIOS estados
 * (`BOARD_COLUMNS` en `queues.ts`: IDEAS son cinco, PRODUCCIÓN cuatro). Soltar
 * sobre una columna, por sí solo, no dice a qué estado va la pieza, y elegir el
 * primero de la lista sería inventarse un movimiento que la persona no pidió —
 * y que el motor podría no permitir.
 *
 * La regla, entera:
 *
 * 1. Los movimientos posibles los decide `allowedTransitions(role, from)`. Es la
 *    misma función que pinta los botones de la ficha y la misma que valida
 *    `POST /api/workspace/transition`: una sola autoridad, tres pantallas.
 * 2. Un destino solo vale si EXACTAMENTE UNO de esos estados vive en la columna
 *    donde se soltó. Cero candidatos = ese movimiento no existe. Dos o más = la
 *    columna no puede decir cuál, así que no se mueve nada y el movimiento se
 *    pide con los botones (que sí lo nombran).
 * 3. Aquí no hay ninguna lista de estados escrita a mano. Si la hubiera, el
 *    tablero y la API podrían contar historias distintas, que es el fallo que
 *    este repo ya pagó varias veces.
 *
 * `fromStatus` entra como `string` y no como `WorkflowStatus` a propósito: viene
 * de la fila de la base, donde quedan estados viejos (`draft`). Un estado que ya
 * no está en la tabla de transiciones no tiene movimientos y devuelve `null`, en
 * vez de hacer fallar el render del tablero.
 */
export function destinoDelDrop(
  role: RoleKey,
  fromStatus: string,
  statuses: readonly string[],
): WorkflowStatus | null {
  if (!statuses.length) return null;

  const candidatos = allowedTransitions(role, fromStatus as WorkflowStatus)
    .map((movimiento) => movimiento.to)
    .filter((to, indice, todos) => statuses.includes(to) && todos.indexOf(to) === indice);

  return candidatos.length === 1 ? candidatos[0] : null;
}
