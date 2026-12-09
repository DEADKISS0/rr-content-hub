import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * La traza de la votación no se pierde en silencio.
 *
 * El repo ya sufrió "una idea que se movió, sin rastro" (docs/ de auditorías):
 * la pieza salió de votación y el evento que explicaba el porqué nunca se
 * guardó, y nadie se enteró porque el insert no mira su error. La acción
 * `transition` del mismo archivo SÍ lo mira (`if (eventError) return error(...)`)
 * — la votación tiene que tener el mismo cierre.
 *
 * Estilo del repo para rutas: fuente sin comentarios, como cambiar-cliente.test.ts.
 */
const raiz = join(process.cwd(), 'src');
const crudo = readFileSync(join(raiz, 'app/api/workspace/[action]/route.ts'), 'utf8');
const codigo = crudo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*/g, '');

describe('la salida de la votación deja rastro o falla en voz alta', () => {
  it('el evento de la votación GANADA mira su error', () => {
    expect(codigo).toMatch(
      /const \{ error: eventoGanadoError \} = await service\s*\.from\('rr_hub_events'\)\.insert\([\s\S]*?Aprobada por votación interna[\s\S]*?if \(eventoGanadoError\) return error\(eventoGanadoError\.message, 500\);/,
    );
  });

  it('el evento de la votación PERDIDA mira su error', () => {
    expect(codigo).toMatch(
      /const \{ error: eventoPerdidoError \} = await service\s*\.from\('rr_hub_events'\)\.insert\([\s\S]*?Descartada por votación interna[\s\S]*?if \(eventoPerdidoError\) return error\(eventoPerdidoError\.message, 500\);/,
    );
  });
});
