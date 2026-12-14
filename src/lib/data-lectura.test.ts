import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { fallarSiHubo } from '@/lib/data';

/**
 * Una lectura de datos que falla es señal, no un tablero vacío.
 *
 * HISTORIA (docs/ de auditorías del hub): el modo de falla más caro de este
 * repo fue siempre el "silencio cero" — una consulta rota llegaba como
 * {data: null} sin lanzar, y la pantalla la pintaba como si la base estuviera
 * vacía. Quien miraba la pantalla creía que no había ideas, no que el RLS
 * estaba caído.
 */
describe('fallarSiHubo: una lectura fallida avisa en voz alta', () => {
  it('lanza con el mensaje de PostgREST y el contexto de la consulta', () => {
    const error = { message: 'PGRST200: could not find a relationship' };
    expect(() => fallarSiHubo(error, 'getIdeas')).toThrow(/getIdeas.*PGRST200/);
  });

  it('loguea el error antes de lanzar, para que se vea en los logs del servidor', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      fallarSiHubo({ message: 'connection refused' }, 'getPresencia');
    } catch {
      // esperado
    }
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining('getPresencia'),
      expect.stringContaining('connection refused'),
    );
    errorSpy.mockRestore();
  });

  it('no lanza cuando la consulta salió bien', () => {
    expect(() => fallarSiHubo(null, 'getIdeas')).not.toThrow();
  });
});
