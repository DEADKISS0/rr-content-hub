import { describe, expect, it } from 'vitest';
import { BOARD_COLUMNS } from './queues';
import { allowedTransitions } from './flow';
import { movimientosComunes, movimientosHaciaColumna, resumenLote } from './mover-en-lote';

const columna = (key: string) => BOARD_COLUMNS.find((c) => c.key === key)!.statuses as readonly string[];

describe('arrastrar a una columna', () => {
  it('solo ofrece movimientos del motor que caen en esa columna', () => {
    const editando = 'editing';
    const moves = movimientosHaciaColumna('owner', editando, columna('production'));
    for (const m of moves) expect(columna('production')).toContain(m.to);
    const todas = allowedTransitions('owner', editando);
    expect(moves.length).toBeLessThanOrEqual(todas.length);
  });
  it('nunca propone quedarse en el mismo estado', () => {
    const moves = movimientosHaciaColumna('owner', 'in_production', columna('production'));
    expect(moves.every((m) => m.to !== 'in_production')).toBe(true);
  });
  it('un rol sin permiso no puede soltar nada', () => {
    const publicado = columna('published');
    expect(movimientosHaciaColumna('client_viewer', 'editing', publicado)).toEqual([]);
  });
});

describe('mover en lote', () => {
  it('lo común de piezas en el mismo estado es todo lo que permite ese estado', () => {
    const uno = allowedTransitions('owner', 'editing').map((m) => m.to);
    expect(movimientosComunes('owner', ['editing', 'editing']).map((m) => m.to)).toEqual(uno);
  });
  it('sin piezas elegidas no hay movimientos', () => {
    expect(movimientosComunes('owner', [])).toEqual([]);
  });
  it('el resumen dice cuántas salieron y cuántas no', () => {
    expect(resumenLote(3, 0)).toEqual({ texto: '3 piezas movidas.', tono: 'ok' });
    expect(resumenLote(1, 0).texto).toBe('1 pieza movida.');
    expect(resumenLote(2, 1).tono).toBe('info');
    expect(resumenLote(0, 2).tono).toBe('error');
  });
});
