import { describe, expect, it } from 'vitest';
import {
  armarPickedAd,
  esElegible,
  filtrarAds,
  mensajeVacia,
  motivoNoElegible,
  normalizar,
  type AdEntry,
} from './ad-library';

/**
 * La biblioteca de anuncios: qué se elige, qué se lleva a la pieza y qué se avisa.
 *
 * Sin base de datos y sin navegador, que es la razón de que estas reglas vivan
 * en `ad-library.ts` y no en el componente. Lo que no se puede comprobar desde
 * acá —que la tabla exista y que el iframe cargue — sí tiene su prueba, en
 * `supabase/migrations/20260928_hub_ad_library.sql` y en el e2e.
 */

const ad = (over: Partial<AdEntry> = {}): AdEntry => ({
  id: 'a1',
  project_id: 'p1',
  name: 'Navidad 2026 · Balota',
  platform: 'Instagram',
  format: 'REEL',
  external_url: 'https://www.instagram.com/reel/ABC123/',
  cover_url: null,
  objective: 'Vender la colección de fin de año mostrando la textura del tejido.',
  copy_text: 'Navidad que se lleva puesto.',
  brand: 'B.U.C.M.',
  audience: 'Mujeres 25-40, Medellín y Bogotá',
  metrics_note: 'ROAS 3.2 en la campaña de 2025',
  active: true,
  created_at: '2026-09-01T00:00:00Z',
  ...over,
});

describe('qué anuncios se pueden elegir', () => {
  it('uno vigente con enlace público sí se puede elegir', () => {
    expect(esElegible(ad())).toBe(true);
    expect(motivoNoElegible(ad())).toBeNull();
  });

  it('sin enlace NO se puede elegir: la pieza quedaría sin referencia', () => {
    // La columna es NOT NULL pero admite cadena vacía, así que esto es posible
    // en la base de verdad. Una pauta sin referencia no la puede revisar el
    // cliente, y el botón tiene que estar apagado en vez de dejar enviar.
    expect(esElegible(ad({ external_url: '' }))).toBe(false);
    expect(esElegible(ad({ external_url: '   ' }))).toBe(false);
    expect(esElegible(ad({ external_url: 'javascript:alert(1)' }))).toBe(false);
    expect(motivoNoElegible(ad({ external_url: '' }))).toMatch(/no tiene un enlace/);
  });

  it('un anuncio no vigente avisa pero no desaparece de la biblioteca', () => {
    // Si la opción desaparece, quien no sabe por qué cree que la biblioteca
    // está vacía. Y un anuncio viejo se replica a veces.
    expect(motivoNoElegible(ad({ active: false }))).toMatch(/no vigente/);
  });
});

describe('elegir un anuncio rellena el formulario', () => {
  it('toma el link del anuncio y propone título y objetivo si estaban vacíos', () => {
    const pick = armarPickedAd(ad(), { title: '', objective: '', reference: '' });
    expect(pick.adId).toBe('a1');
    expect(pick.referenceUrl).toBe('https://www.instagram.com/reel/ABC123/');
    expect(pick.suggestedTitle).toBe('Navidad 2026 · Balota · REEL');
    expect(pick.suggestedObjective).toMatch(/textura del tejido/);
  });

  it('NUNCA pisa un campo que la persona ya escribió', () => {
    // El caso que hace la función peligrosa: elegir un anuncio vacía el
    // trabajo previo y quien no se da cuenta pierde media hora de escritura.
    const pick = armarPickedAd(ad(), {
      title: 'Lo que escribí con cuidado',
      objective: 'Mi objetivo real',
      reference: 'https://ejemplo.test/mi-link',
    });
    expect(pick.suggestedTitle).toBe('');
    expect(pick.suggestedObjective).toBe('');
    // Y el puntero y la referencia SÍ se toman: son los datos del anuncio.
    expect(pick.adId).toBe('a1');
    expect(pick.referenceUrl).toBe('https://www.instagram.com/reel/ABC123/');
  });

  it('el título propuesto solo cambia por el whitespace, no por contenido', () => {
    const pick = armarPickedAd(ad(), { title: '   ', objective: 'x', reference: '' });
    expect(pick.suggestedTitle).toBe('Navidad 2026 · Balota · REEL');
  });
});

describe('buscar en la biblioteca', () => {
  const catalogo = [
    ad(),
    ad({ id: 'a2', name: 'Rebajas 2026', platform: 'TikTok', format: 'VIDEO', brand: 'M.A.T' }),
    ad({ id: 'a3', name: 'Campaña día de la madre', platform: 'Facebook', objective: 'Vender el ramo de la colección de temporada.' }),
  ];

  it('sin texto devuelve todo', () => {
    expect(filtrarAds(catalogo, '')).toHaveLength(3);
    expect(filtrarAds(catalogo, '   ')).toHaveLength(3);
  });

  it('busca por nombre, plataforma, marca y objetivo', () => {
    expect(filtrarAds(catalogo, 'balota')).toHaveLength(1);
    expect(filtrarAds(catalogo, 'tiktok')).toHaveLength(1);
    expect(filtrarAds(catalogo, 'M.A.T')).toHaveLength(1);
  });

  it('encuentra aunque se escriba con otra capitalización o sin tilde', () => {
    // Se escribe "Pauta" y se busca "pauta"; un filtro que no normaliza deja
    // fuera justo lo que el usuario acaba de escribir.
    expect(normalizar('Pauta')).toBe('pauta');
    expect(normalizar('  ÉXITO ')).toBe('exito');
    expect(filtrarAds([ad({ name: 'ÁREA técnica' })], 'area')).toHaveLength(1);
  });

  it('lo que no coincide devuelve vacío, no todo', () => {
    expect(filtrarAds(catalogo, 'zzzz')).toHaveLength(0);
  });
});

describe('la biblioteca vacía se explica', () => {
  it('el mensaje dice qué es y qué hacer, no deja un hueco', () => {
    const m = mensajeVacia();
    expect(m).toMatch(/biblioteca/);
    // Y sobre todo: dice que se puede pegar el link a mano. Es la vía que
    // siempre funcionó y no puede desaparecer por un catálogo nuevo.
    expect(m).toMatch(/a mano/);
  });
});
