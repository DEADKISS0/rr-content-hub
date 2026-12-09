import { VOTOS_NECESARIOS, PUEDE_EDITAR, type RoleKey, type WorkflowStatus } from './flow';
import { BOARD_COLUMNS } from './queues';

export const BOARD_DESTINATIONS = {
  ideas: 'voting',
  scripts: 'script_in_progress',
  production: 'in_production',
  published: 'ready_to_publish',
} as const satisfies Record<string, WorkflowStatus>;

export type BoardDestination = keyof typeof BOARD_DESTINATIONS;

export function isBoardDestination(value: string): value is BoardDestination {
  return Object.hasOwn(BOARD_DESTINATIONS, value);
}

export function boardMove(from: string, target: BoardDestination) {
  const source = BOARD_COLUMNS.find(column => (column.statuses as readonly string[]).includes(from))?.key;
  if (!source || !isBoardDestination(source) || source === target) return null;
  if (from === 'published') return null;
  return { to: BOARD_DESTINATIONS[target], minimumYes: source === 'ideas' && target === 'scripts' ? VOTOS_NECESARIOS : 0 };
}

export function canMoveBoard(role: RoleKey) {
  return PUEDE_EDITAR.includes(role);
}

// Reused from mejora/flujos-simples: count only the columns on screen.
export function posicionDeColumna(index: number, total: number): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(index + 1)} / ${two(total)}`;
}
