import { describe, expect, it } from 'vitest';
import { scriptBlockType, scriptDriveReference, scriptReadBlocks, scriptTrackLines } from './script-read-blocks';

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

  it('distingue las áreas de producción, rodaje, edición e IA sin perder el texto', () => {
    const blocks = scriptReadBlocks('Guion de rodaje · O6 · 48 s\n\nProducción, locación y reparto: Salón; dos personas.\n\n00–07 | Escena 1\nCámara: Plano general. Audio: Voz.\n\nEdición: Subtítulos.\nIA / alternativa: Foto de producto.');
    expect(blocks.map(block => [block.heading, scriptBlockType(block.heading)])).toEqual([
      [null, 'intro'],
      ['Producción, locación y reparto:', 'plan'],
      ['00–07', 'scene'],
      ['Edición:', 'plan'],
      ['IA / alternativa:', 'plan'],
    ]);
    expect(scriptTrackLines(blocks[2].text, true)).toEqual(['Escena 1', 'Cámara: Plano general.', 'Audio: Voz.']);
    expect(scriptTrackLines(blocks[1].text, false)).toEqual(['Salón; dos personas.']);
  });

  it('distingue la referencia a un encabezado exacto en Docs sin modificar el guion', () => {
    const url = 'https://docs.google.com/document/d/prueba_sintetica/edit#heading=h.abc_123';
    expect(scriptDriveReference('Antes\n\nReferencia de guion: ' + url + '\n\nDespués')).toEqual({
      text: 'Antes\n\n\nDespués', url,
    });
  });

  it('no enlaza otros dominios, credenciales, esquemas ni documentos sin encabezado', () => {
    for (const ref of [
      'javascript:alert(1)',
      'http://docs.google.com/document/d/ejemplo/edit#heading=h.abc',
      'https://docs.google.com.ejemplo.invalid/document/d/ejemplo/edit#heading=h.abc',
      'https://docs.google.com@ejemplo.invalid/document/d/ejemplo/edit#heading=h.abc',
      'https://docs.google.com/document/d/ejemplo/edit',
      'https://docs.google.com/document/d/ejemplo/edit#heading=h.abc&other=def',
    ]) {
      const text = 'Referencia de guion: ' + ref;
      expect(scriptDriveReference(text)).toEqual({ text, url: null });
    }
  });
});
