import { describe, expect, it } from 'vitest';
import { normalizarTema, resolverTema, RR_THEME_BOOTSTRAP } from './rr-theme';

describe('tema del Content Hub', () => {
  it('sigue el equipo solo cuando se elige Sistema', () => {
    expect(resolverTema('system', true)).toBe('dark');
    expect(resolverTema('system', false)).toBe('light');
    expect(resolverTema('light', true)).toBe('light');
    expect(resolverTema('dark', false)).toBe('dark');
  });
  it('sin elección guardada usa oscuro', () => {
    expect(normalizarTema(null)).toBe('dark');
    expect(normalizarTema('fucsia')).toBe('dark');
    expect(normalizarTema('system')).toBe('system');
    expect(normalizarTema('dark')).toBe('dark');
  });
  it('aplica la selección antes de pintar y funciona si no hay almacenamiento', () => {
    const dataset: Record<string,string> = {};
    new Function('localStorage','matchMedia','document', RR_THEME_BOOTSTRAP)(
      { getItem: () => { throw new Error('bloqueado'); } }, () => ({ matches: true }), { documentElement: { dataset } },
    );
    expect(dataset).toEqual({ rrThemePreference: 'dark', rrTheme: 'dark' });
  });
});
