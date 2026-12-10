/**
 * Arrastrar y mover en lote (Fase 2, auditoría 2).
 *
 * Ninguna de las dos cosas inventa reglas: las dos preguntan al motor
 * (`allowedTransitions`) qué movimientos tiene esa persona desde ese estado.
 * Arrastrar a una columna solo es válido si alguno de esos movimientos cae en
 * un estado de la columna; mover en lote solo ofrece lo que TODAS las piezas
 * elegidas pueden hacer.
 */
import { allowedTransitions, type AllowedTransition, type RoleKey, type WorkflowStatus } from './flow';

export function movimientosHaciaColumna(role: RoleKey, status: string, estadosColumna: readonly string[]): AllowedTransition[] {
  return allowedTransitions(role, status as WorkflowStatus)
    .filter((m) => m.to !== status && estadosColumna.includes(m.to));
}

export function movimientosComunes(role: RoleKey, estados: readonly string[]): AllowedTransition[] {
  if (!estados.length) return [];
  const [primero, ...resto] = estados;
  return allowedTransitions(role, primero as WorkflowStatus).filter((m) =>
    resto.every((s) => allowedTransitions(role, s as WorkflowStatus).some((o) => o.to === m.to)),
  );
}

export function resumenLote(ok: number, fallidas: number): { texto: string; tono: 'ok' | 'error' | 'info' } {
  const piezas = (n: number) => `${n} ${n === 1 ? 'pieza' : 'piezas'}`;
  if (!fallidas) return { texto: `${piezas(ok)} ${ok === 1 ? 'movida' : 'movidas'}.`, tono: 'ok' };
  if (!ok) return { texto: `No se pudo mover ${fallidas === 1 ? 'la pieza' : `ninguna de las ${fallidas}`}.`, tono: 'error' };
  return { texto: `${piezas(ok)} ${ok === 1 ? 'movida' : 'movidas'}; ${fallidas} no se pudo mover.`, tono: 'info' };
}
