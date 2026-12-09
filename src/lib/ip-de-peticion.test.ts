import { describe, expect, it } from 'vitest';
import { ipDePeticion } from './rate-limit';

/**
 * La IP que manda el límite tiene que ser la del hop CONFIABLE, no la primera
 * de `x-forwarded-for`.
 *
 * En Vercel el borde AÑADE la IP real del cliente al final de
 * `x-forwarded-for`. Lo que va antes lo puso quien llama: un atacante manda
 * `x-forwarded-for: 1.2.3.4` y con la primera entrada su límite se resetea en
 * cada request — 10.000 códigos enumerables de nuevo, que es justo el ataque
 * contra el que existe el límite.
 */
describe('ipDePeticion: la IP del último hop, no la primera del cliente', () => {
  it('una sola entrada de x-forwarded-for es la IP', () => {
    expect(ipDePeticion(new Headers({ 'x-forwarded-for': '1.2.3.4' }))).toBe('1.2.3.4');
  });

  it('varias entradas: la última es la que añadió el borde', () => {
    expect(
      ipDePeticion(new Headers({ 'x-forwarded-for': '9.9.9.9, 8.8.8.8, 1.2.3.4' })),
    ).toBe('1.2.3.4');
  });

  it('un XFF falsificado no gana: gana la entrada del borde', () => {
    expect(
      ipDePeticion(new Headers({ 'x-forwarded-for': '10.0.0.1, 5.5.5.5' })),
    ).toBe('5.5.5.5');
  });

  it('sin x-forwarded-for cae a x-real-ip', () => {
    expect(ipDePeticion(new Headers({ 'x-real-ip': '7.7.7.7' }))).toBe('7.7.7.7');
  });

  it('sin ninguna de las dos es desconocido, nunca una cadena vacía', () => {
    expect(ipDePeticion(new Headers())).toBe('desconocido');
  });

  it('un XFF solo de espacios también cae a desconocido', () => {
    expect(ipDePeticion(new Headers({ 'x-forwarded-for': '  ,  ' }))).toBe('desconocido');
  });
});
