import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  etiquetaDeVersion,
  filtroCss,
  marcaSegundos,
  modoDeArchivo,
  nombreDeSalida,
  normalizarRecorte,
  rangoTrim,
  rectFuente,
  siguienteRotacion,
  tamanoLienzo,
} from './editor-embebido';

const leer = (rel: string) => readFileSync(join(__dirname, rel), 'utf8');

describe('editor embebido', () => {
  it('el recorte no se sale de la imagen y deja al menos un 8%', () => {
    expect(normalizarRecorte({ x: 90, y: -4, ancho: 40, alto: 2 })).toEqual({
      x: 60,
      y: 0,
      ancho: 40,
      alto: 8,
    });
    const pixeles = rectFuente(1000, 500, { x: 10, y: 20, ancho: 50, alto: 40 });
    expect(pixeles).toEqual({ sx: 100, sy: 100, sw: 500, sh: 200 });
  });

  it('rotar 90 intercambia los lados y no pasa de 1920', () => {
    expect(tamanoLienzo(100, 4000, 90)).toEqual({ w: 1920, h: 48 });
    expect(tamanoLienzo(800, 600, 0)).toEqual({ w: 800, h: 600 });
    expect(siguienteRotacion(270)).toBe(0);
  });

  it('el tramo de video cabe en la duración y la etiqueta no se pasa de 60', () => {
    expect(rangoTrim(12, 10, 2)).toEqual({ inicio: 2, fin: 10 });
    expect(rangoTrim(0, 1, 2)).toEqual({ inicio: 0, fin: 0 });
    expect(marcaSegundos(65)).toBe('1:05');
    const etiqueta = etiquetaDeVersion(3, { inicio: 3, fin: 12 });
    expect(etiqueta).toBe('v3 0:03-0:12');
    expect(etiquetaDeVersion(2)).toBe('v2');
    expect(etiqueta.length).toBeLessThanOrEqual(60);
  });

  it('distingue foto y video sin depender solo del nombre', () => {
    expect(modoDeArchivo('image/png', 'foto.mp4')).toBe('foto');
    expect(modoDeArchivo('', 'crudo.mov')).toBe('video');
    expect(modoDeArchivo('application/pdf', 'guion.pdf')).toBeNull();
    expect(filtroCss('sepia')).toBe('sepia(0.85)');
    expect(filtroCss('ninguno')).toBe('none');
    expect(nombreDeSalida('look final.png', 'foto')).toBe('look final-edicion.jpg');
    expect(nombreDeSalida('toma.mp4', 'video')).toBe('toma-portada.jpg');
  });

  it('los bytes del editor salen con la firma y sin una política nueva', () => {
    const ruta = leer('../app/api/archivo/route.ts');
    expect(ruta).toContain("get('bytes')");
    expect(ruta).toContain('firmaDeImagen');
    expect(ruta).toContain('catalogoIncluye');
    expect(ruta).not.toMatch(/create policy/i);
  });

  it('la ficha muestra los dos accesos y edita la foto en la página', () => {
    const ficha = leer('../components/collaboration-enhanced.tsx');
    expect(ficha).toContain('EditorEmbebido');
    expect(ficha).toContain('+ EDITAR ${stageLabel(stage)} AQUÍ');
    expect(ficha).toContain('FOTO O VIDEO · SE EDITA EN ESTA FICHA');
    expect(ficha).not.toContain('target="_blank"');
  });

  // R1: el catálogo dice qué archivo es, no quién pregunta. Los bytes salen con
  // el cliente de servicio, así que antes de servirlos se exige identidad.
  it('la rama de bytes exige identidad, no solo el catálogo', () => {
    const ruta = leer('../app/api/archivo/route.ts');
    expect(ruta).toContain('quienEs');
    expect(ruta.indexOf('await quienEs()')).toBeGreaterThan(-1);
    expect(ruta.indexOf('await quienEs()')).toBeLessThan(ruta.indexOf('bytesDeImagen(service, path)'));
    expect(ruta).toMatch(/if \(!sesion\)[\s\S]{0,120}status: 401/);
    expect(ruta).toContain('catalogoIncluye');
    expect(ruta).toContain("includes('..')");
  });

  // Advisory (item 2): una sesión válida de OTRO cliente no puede bajar los
  // bytes de este. El campo real es `sesion.proyecto` (quien-es.ts), el mismo
  // que compara `/api/workspace/pieza`.
  it('los bytes de un cliente no se sirven a la sesión de otro cliente', () => {
    const ruta = leer('../app/api/archivo/route.ts');
    const sesion = ruta.indexOf('await quienEs()');
    const compara = ruta.indexOf('sesion.proyecto !== clienteDeLaRuta');
    const bytes = ruta.indexOf('bytesDeImagen(service, path)');
    expect(sesion).toBeGreaterThan(-1);
    expect(compara).toBeGreaterThan(sesion);
    expect(bytes).toBeGreaterThan(compara);
    expect(ruta).toMatch(/clienteDeLaRuta[\s\S]{0,200}status: 403/);
  });

  // R2/R3/R4: lo que no es una foto editable se abre como antes. PDF, texto,
  // enlaces y videos nunca pasan por los bytes del editor.
  it('el historial no manda PDF, texto, enlaces ni videos a los bytes del editor', () => {
    const ficha = leer('../components/collaboration-enhanced.tsx');
    const abre = ficha.indexOf('async function abrirExistente');
    const guarda = ficha.indexOf("modo !== 'foto'", abre);
    const firma = ficha.indexOf('signedAssetUrl(ruta)', abre);
    const bytes = ficha.indexOf('&bytes=1', abre);
    expect(abre).toBeGreaterThan(-1);
    expect(guarda).toBeGreaterThan(abre);
    expect(firma).toBeGreaterThan(guarda);
    expect(bytes).toBeGreaterThan(firma);
    expect(ficha).toContain("window.open(url, '_blank', 'noopener,noreferrer')");
  });

  it('la vista se llama Editor de foto o Editor de video', () => {
    const editor = leer('../components/editor-embebido.tsx');
    expect(editor).toContain("'Editor de video' : 'Editor de foto'");
    expect(editor).toContain('[EDITOR DE FOTO]');
    expect(editor).toContain('[EDITOR DE VIDEO]');
  });

  // PRESERVE: el guion en PDF o texto se sube tal cual, sin pasar por el
  // editor. La ficha aceptaba documentos desde el trabajo de guiones y el
  // port no puede quitárselos.
  it('un PDF o un texto se sigue subiendo tal cual, sin editor', () => {
    expect(modoDeArchivo('application/pdf', 'guion.pdf')).toBeNull();
    expect(modoDeArchivo('text/markdown', 'guion.md')).toBeNull();
    const ficha = leer('../components/collaboration-enhanced.tsx');
    expect(ficha).toContain('accept="image/*,application/pdf,text/plain,text/markdown,.pdf,.txt,.md"');
    expect(ficha).toMatch(/const modo = modoDeArchivo\(file\.type, file\.name\)/);
    expect(ficha).toMatch(/if \(!modo\)[\s\S]{0,240}guardarVersion/);
  });

  // PRESERVE: el editor pinta con blob: del navegador. La CSP que ya existe lo
  // permite, así que el port no la toca ni la afloja.
  it('la CSP existente ya permite blob: para foto y video', () => {
    const csp = leer('../../next.config.ts');
    expect(csp).toContain("img-src 'self' data: blob:");
    expect(csp).toContain("media-src 'self' blob:");
  });
});
