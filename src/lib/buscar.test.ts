import { describe, expect, it } from 'vitest';
import { atajosDe, buscar, normalizar, type EntradaIndice } from './buscar';

const pieza = (codigo: string, titulo: string, cuerpo = ''): EntradaIndice => ({
  tipo: 'pieza', codigo, titulo, detalle: 'WUNDEER', href: `/wundeer/ideas/${codigo}`, cuerpo,
});

describe('búsqueda global', () => {
  it('ignora tildes y mayúsculas', () => {
    expect(normalizar('Guión Edición')).toBe('guion edicion');
    const r = buscar([pieza('O1', 'Guión del reel')], 'guion');
    expect(r.map((x) => x.codigo)).toEqual(['O1']);
  });

  it('el código exacto gana a una mención en el texto', () => {
    const r = buscar([pieza('O2', 'Otra', 'ver o1 antes'), pieza('O1', 'Macro textura')], 'o1');
    expect(r[0].codigo).toBe('O1');
  });

  it('todas las palabras tienen que aparecer', () => {
    const indice = [pieza('O1', 'Macro textura'), pieza('O2', 'Macro caída')];
    expect(buscar(indice, 'macro textura').map((x) => x.codigo)).toEqual(['O1']);
  });

  it('busca dentro del cuerpo (guion, briefs, comentarios)', () => {
    expect(buscar([pieza('O3', 'Ficha', 'plano cenital con luz lateral')], 'cenital')).toHaveLength(1);
  });

  it('una consulta vacía no devuelve nada', () => {
    expect(buscar([pieza('O1', 'Macro')], '   ')).toEqual([]);
  });

  it('los atajos se encuentran por sinónimos', () => {
    const r = buscar(atajosDe('wundeer', 'WUNDEER'), 'aprobar');
    expect(r[0].href).toBe('/wundeer/aprobaciones');
  });
});
