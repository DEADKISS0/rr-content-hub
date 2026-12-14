import { describe, expect, it } from 'vitest';
import { scriptReadBlocks } from './script-read-blocks';

describe('lectura de guion en la ficha', () => {
  it('trata los guiones vacíos y antiguos sin ocultar texto', () => {
    expect(scriptReadBlocks(' \r\n ')).toEqual([]);
    expect(scriptReadBlocks('Un saludo.\n\nEn 00:12 entra la marca.')).toEqual([
      { heading: null, text: 'Un saludo.\n\nEn 00:12 entra la marca.' },
    ]);
  });

  it('ordena tras una introducción las escenas, los tiempos y el cierre, sin cortar notas', () => {
    expect(scriptReadBlocks('Grabación interior.\r\nEscena 1 — Apertura\r\nVisual: plano general\r\nLocución: Hola\r\n\r\n[00:08–00:12] Demostración\r\nSFX: campana\r\nCierre:\r\nCTA: Agenda tu visita')).toEqual([
      { heading: null, text: 'Grabación interior.' },
      { heading: 'Escena 1 — Apertura', text: 'Visual: plano general\nLocución: Hola' },
      { heading: '[00:08–00:12] Demostración', text: 'SFX: campana' },
      { heading: 'Cierre:', text: 'CTA: Agenda tu visita' },
    ]);
  });

  it('lee la pauta de C2LS con tiempos y notas visibles', () => {
    expect(scriptReadBlocks('Título\nReel · 22 s\n\n00–05 | Muestra el local. Voz: «Hola»\n\n05–10 | Puerta al fondo. Pregunta: «¿Qué sigue?»\n\nRodaje: Tomar un plano general.\nPosproducción: Agregar subtítulos.')).toEqual([
      { heading: null, text: 'Título\nReel · 22 s' },
      { heading: '00–05', text: 'Muestra el local. Voz: «Hola»' },
      { heading: '05–10', text: 'Puerta al fondo. Pregunta: «¿Qué sigue?»' },
      { heading: 'Rodaje:', text: 'Tomar un plano general.' },
      { heading: 'Posproducción:', text: 'Agregar subtítulos.' },
    ]);
  });
});
