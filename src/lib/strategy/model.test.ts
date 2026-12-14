import { describe, expect, it } from 'vitest';
import { experiment, pesqueraSeed, strategySeed } from './model';

describe('modelo relacional de Estrategia', () => {
  it('siembra ambos canales con varias ramas y sin inventar un resultado', () => {
    const seed = pesqueraSeed();
    expect(new Set(seed.segments.map(x => x.channel))).toEqual(new Set(['detal', 'mayorista']));
    expect(seed.pains.filter(x => x.segment === 'madres')).toHaveLength(2);
    expect(seed.tests[0].result).toBeNull();
    expect(seed.ideas.every(x => x.state === 'idea')).toBe(true);
  });
  it('rechaza relaciones huérfanas e identificadores duplicados', () => {
    const seed = pesqueraSeed();
    expect(strategySeed.safeParse({ ...seed, pains: [{ ...seed.pains[0], segment: 'fantasma' }] }).success).toBe(false);
    expect(strategySeed.safeParse({ ...seed, ideas: [...seed.ideas, seed.ideas[0]] }).success).toBe(false);
  });
  it('no confunde grabar, medir y concluir; conserva un cero real', () => {
    const test = { hypothesis: 'Más cotizaciones', platform: 'Instagram', next_action: 'Revisar', result: null };
    expect(experiment.parse({ ...test, produced_on: '2026-12-10' }).tested_on).toBeUndefined();
    expect(experiment.safeParse({ ...test, result: 'funciono' }).success).toBe(false);
    expect(experiment.parse({ ...test, tested_on: '2026-12-12', result: 'no_funciono', leads: 0 }).leads).toBe(0);
    expect(experiment.safeParse({ ...test, leads: -1 }).success).toBe(false);
  });
});
