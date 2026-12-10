import { describe, expect, it } from 'vitest';
import { boardMove, canMoveBoard, isBoardDestination, BOARD_DESTINATIONS as to } from './board-move';
import { posicionDeColumna } from './flujos-simples';
import { BOARD_COLUMNS } from './queues';
const publication = 'published';

describe('movimientos en el tablero de Piezas', () => {
  it('agrupa las cuatro etapas sin publicar al mover y conserva Descartadas aparte', () => {
    expect(BOARD_COLUMNS.map(c => c.label)).toEqual(['IDEACIÓN', 'GUIONAJE', 'PRODUCCIÓN', 'PUBLICACIÓN', 'DESCARTADAS']);
    expect(boardMove('editing', publication)).toEqual({ to: to.published, minimumYes: 0 });
    expect(boardMove(to.published, 'production')?.to).toBe(to.production);
    expect(boardMove(publication, 'ideas')).toBeNull();
    expect(boardMove('closed', 'ideas')).toBeNull();
    expect(isBoardDestination('closed')).toBe(false);
  });

  it('la numeración refleja las columnas visibles', () => {
    expect(posicionDeColumna(0, 1)).toBe('01 / 01');
    expect(posicionDeColumna(3, BOARD_COLUMNS.length)).toBe('04 / 05');
  });

  it('solo requiere tres votos a favor de Ideación a Guionaje', () => {
    expect(boardMove(to.ideas, 'scripts')).toEqual({ to: to.scripts, minimumYes: 3 });
    expect(boardMove('pending_approval', 'production')?.minimumYes).toBe(0);
    expect(boardMove('needs_changes', 'ideas')).toBeNull();
    expect(boardMove(to.scripts, 'ideas')).toEqual({ to: to.ideas, minimumYes: 0 });
  });

  it('permite mover a los roles del equipo, no a perfiles de cliente', () => {
    expect(canMoveBoard('client_approver')).toBe(false);
    expect(canMoveBoard('client_viewer')).toBe(false);
    expect(canMoveBoard('model')).toBe(true);
    expect(canMoveBoard('creator')).toBe(true);
    expect(canMoveBoard('editor')).toBe(true);
  });
});
