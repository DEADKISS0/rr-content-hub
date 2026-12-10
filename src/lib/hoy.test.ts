import { describe, expect, it } from 'vitest';
import { leToca, planDeHoy, esFuncion, FUNCIONES } from './hoy';

const AHORA = new Date('2026-12-10T15:00:00Z');

const pieza = (id: string, status: string, extra: Record<string, string | null> = {}) => ({
  id, status, updated_at: '2026-12-09', ...extra,
});

describe('leToca: quién mueve cada estado sale del motor', () => {
  it('cámara mueve lo que se graba y no lo que se edita', () => {
    expect(leToca('in_production', 'camara')).toBe(true);
    expect(leToca('editing', 'camara')).toBe(false);
  });
  it('edición mueve el crudo subido', () => {
    expect(leToca('raw_uploaded', 'edicion')).toBe(true);
  });
  it('el cliente solo ve lo que espera su decisión', () => {
    expect(leToca('pending_approval', 'cliente')).toBe(true);
    expect(leToca('editing', 'cliente')).toBe(false);
  });
  it('TODO no incluye lo que espera al cliente ni lo terminado', () => {
    expect(leToca('pending_approval', 'todo')).toBe(false);
    expect(leToca('published', 'todo')).toBe(false);
    expect(leToca('editing', 'todo')).toBe(true);
  });
});

describe('planDeHoy', () => {
  it('separa primero / te toca / esperando y deja fuera lo terminado', () => {
    const plan = planDeHoy([
      pieza('a', 'editing', { due_at: '2026-12-11' }),
      pieza('b', 'editing'),
      pieza('c', 'pending_approval'),
      pieza('d', 'published'),
    ], 'edicion', AHORA);
    expect(plan.primero.map((i) => i.pieza.id)).toEqual(['a']);
    expect(plan.teToca.map((i) => i.pieza.id)).toEqual(['b']);
    expect(plan.esperando.map((i) => i.pieza.id)).toEqual(['c']);
  });

  it('lo vencido va antes que lo que sale mañana y lo dice en palabras', () => {
    const plan = planDeHoy([
      pieza('manana', 'editing', { due_at: '2026-12-11' }),
      pieza('vencida', 'editing', { due_at: '2026-12-07' }),
    ], 'edicion', AHORA);
    expect(plan.primero.map((i) => i.pieza.id)).toEqual(['vencida', 'manana']);
    expect(plan.primero[0].motivos).toContain('Venció hace 3 días');
    expect(plan.primero[1].motivos).toContain('Sale mañana');
  });

  it('la prioridad alta sube a primero aunque no tenga fecha', () => {
    const plan = planDeHoy([pieza('x', 'raw_uploaded', { priority: 'high' })], 'edicion', AHORA);
    expect(plan.primero).toHaveLength(1);
    expect(plan.primero[0].motivos).toContain('Prioridad alta');
  });

  it('marca las piezas quietas y nombra a quién se espera', () => {
    const plan = planDeHoy([pieza('q', 'pending_approval', { updated_at: '2026-11-20' })], 'edicion', AHORA);
    expect(plan.esperando[0].quieta).toBe(20);
    expect(plan.esperando[0].motivos).toContain('20 días sin moverse');
    expect(plan.esperando[0].espera).toBe('CLIENTE');
  });

  it('esFuncion valida lo que llega de la URL o del navegador', () => {
    expect(esFuncion('camara')).toBe(true);
    expect(esFuncion('admin')).toBe(false);
    expect(FUNCIONES[0].key).toBe('todo');
  });
});
