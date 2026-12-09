import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PHASES } from './flow';
import { graficaPorArista, graficaOrganicoPauta } from './graficas';
import {
  mapaEstrategia,
  type IdeaParaEstrategia,
  type VotosParaEstrategia,
} from './estrategia-map';

/**
 * MEDIDO 2026-10-03 contra la base `RR ALIADOS` (ntgtvtzbjwotuwkiflar), las
 * mismas cifras que fija `graficas.test.ts`:
 *
 *     select status, count(*) from rr_hub_ideas group by 1;
 *     → approved 18 · voting 18 · draft 7 · pending_approval 5 · needs_changes 3
 *       script_in_progress 2 · closed 2 · editing 2 · internal_review 2
 *       in_production 1 · ready_to_publish 1 · published 0
 *
 *     select decision, count(*) from rr_hub_votes group by 1;
 *     → yes 4 · no 1 · change 1
 *
 * El mapa estratégico no es una gráfica nueva de lo mismo: es la pantalla que
 * dice, por cliente, cuánto hay en cada tramo del proceso y dónde están las
 * brechas. Los fixtures reproducen la base medida para que un cambio de fondo
 * en la pantalla avise.
 */
const pieza = (
  id: string,
  status: string,
  category: string | null,
  content_type: string | null,
  extra: Partial<IdeaParaEstrategia> = {},
): IdeaParaEstrategia => ({ id, status, category, content_type, ...extra });

const BANCO: IdeaParaEstrategia[] = [
  ...Array.from({ length: 18 }, (_, i) => pieza(`a${i}`, 'approved', 'FIT', 'organic', { origen: 'manual' })),
  ...Array.from({ length: 18 }, (_, i) => pieza(`v${i}`, 'voting', 'LIFESTYLE', 'paid', { origen: i < 6 ? 'asistente' : 'manual' })),
  ...Array.from({ length: 7 }, (_, i) => pieza(`d${i}`, 'draft', 'PRODUCTO', 'organic', { origen: 'asistente' })),
  ...Array.from({ length: 5 }, (_, i) => pieza(`p${i}`, 'pending_approval', 'CONFIANZA', 'organic', { origen: 'manual' })),
  ...Array.from({ length: 3 }, (_, i) => pieza(`n${i}`, 'needs_changes', 'FIT', 'paid', { origen: 'manual' })),
  ...Array.from({ length: 2 }, (_, i) => pieza(`s${i}`, 'script_in_progress', 'MARCA', 'organic', { origen: 'manual' })),
  pieza('i0', 'internal_review', 'FIT', 'organic'),
  pieza('i1', 'internal_review', 'FIT', 'organic'),
  pieza('x0', 'closed', null, 'organic'),
  pieza('x1', 'closed', null, 'organic'),
  pieza('e0', 'editing', 'STYLING', 'paid'),
  pieza('e1', 'editing', 'STYLING', 'paid'),
  pieza('r0', 'ready_to_publish', 'FIT', 'organic'),
  pieza('q0', 'in_production', 'MARCA', 'paid'),
];

/** Piezas publicadas: la base medida tiene CERO, así que este caso va aparte. */
const PUBLICADAS: IdeaParaEstrategia[] = [
  pieza('p1', 'published', 'FIT', 'organic', { due_at: '2026-10-05', published_url: 'https://instagram.com/p/abc' }),
  pieza('p2', 'published', 'FIT', 'organic', { due_at: '   ', published_url: '   ' }),
  pieza('p3', 'published', 'LIFESTYLE', 'paid', { due_at: '2026-10-09', published_url: null }),
];

const SIN_VOTOS: VotosParaEstrategia = Object.fromEntries(BANCO.map((i) => [i.id, { aFavor: 0, enContra: 0 }]));

describe('el mapa cuenta las piezas que hay, no las que debería haber', () => {
  it('el total es el tamaño del banco y las fases lo suman entero', () => {
    const mapa = mapaEstrategia(BANCO, SIN_VOTOS, 0);
    expect(mapa.total).toBe(BANCO.length);
    expect(mapa.fases.reduce((suma, f) => suma + f.valor, 0)).toBe(BANCO.length);
  });

  it('las fases salen de PHASES, en el orden del flujo y con sus rótulos', () => {
    // Si `flow.ts` cambia, el mapa cambia con él: una lista de fases escrita a
    // mano aquí se quedaría mostrando el proceso viejo.
    const mapa = mapaEstrategia(BANCO, SIN_VOTOS, 0);
    expect(mapa.fases.map((f) => f.clave)).toEqual(PHASES.map((p) => p.key));
    expect(mapa.fases.map((f) => f.etiqueta)).toEqual(PHASES.map((p) => p.label));
    expect(mapa.fases.map((f) => f.detalle)).toEqual(PHASES.map((p) => p.detail));
  });

  it('cuenta cada tramo con los estados que le tocan', () => {
    // MEDIDO: 35 en idea (7+18+5+3+2), 20 en guión (18+2), 1 en rodaje,
    // 3 en edición (2+1), 0 publicadas y 2 descartadas.
    const porClave = Object.fromEntries(mapaEstrategia(BANCO, SIN_VOTOS, 0).fases.map((f) => [f.clave, f.valor]));
    expect(porClave).toEqual({ idea: 35, script: 20, shoot: 1, edit: 3, live: 0, closed: 2 });
  });

  it('enseña la fase que está en cero en vez de esconderla', () => {
    // Cero publicadas durante meses y la pantalla se veía vacía: una fase que
    // desaparece se lee como "no aplica", y sí aplica.
    const publicacion = mapaEstrategia(BANCO, SIN_VOTOS, 0).fases.find((f) => f.clave === 'live');
    expect(publicacion).toBeDefined();
    expect(publicacion?.valor).toBe(0);
  });
});

describe('los repartos reutilizan las series que ya existen', () => {
  it('la arista y el tipo son las mismas series de graficas.ts', () => {
    // No se recalculan aquí: si se recalcularan, la pantalla de estrategia y la
    // de métricas podrían decir cosas distintas del mismo cliente.
    const mapa = mapaEstrategia(BANCO, SIN_VOTOS, 0);
    expect(mapa.series.find((s) => s.clave === 'arista')).toEqual(graficaPorArista(BANCO));
    expect(mapa.series.find((s) => s.clave === 'tipo')).toEqual(graficaOrganicoPauta(BANCO));
  });

  it('el origen separa lo que escribió una persona de lo que montó el asistente', () => {
    const origen = mapaEstrategia(BANCO, SIN_VOTOS, 0).series.find((s) => s.clave === 'origen');
    expect(origen).toBeDefined();
    const porEtiqueta = Object.fromEntries((origen?.barras ?? []).map((b) => [b.etiqueta, b.valor]));
    expect(porEtiqueta['DEL EQUIPO']).toBe(BANCO.filter((i) => i.origen !== 'asistente').length);
    expect(porEtiqueta['POR ASISTENTE']).toBe(BANCO.filter((i) => i.origen === 'asistente').length);
    expect(origen?.total).toBe(BANCO.length);
  });

  it('un origen raro se lee como manual, no como asistente', () => {
    // Misma lectura conservadora que `mapIdea` y `origenMeta`: se presume que
    // hubo una persona detrás. Atribuirle una pieza al asistente sin dato es
    // inventar autoría.
    const origen = mapaEstrategia([pieza('z', 'draft', 'FIT', 'organic', { origen: 'lo-que-sea' })], {}, 0)
      .series.find((s) => s.clave === 'origen');
    expect(origen?.barras.find((b) => b.etiqueta === 'DEL EQUIPO')?.valor).toBe(1);
    expect(origen?.barras.find((b) => b.etiqueta === 'POR ASISTENTE')?.valor).toBe(0);
  });
});

describe('la votación se cuenta por decisión, no por pieza', () => {
  it('suma los votos que llegan de la base y el cambio pedido aparte', () => {
    // MEDIDO: yes 4 · no 1 · change 1 en toda la base.
    const votos: VotosParaEstrategia = {
      a0: { aFavor: 2, enContra: 0 },
      a1: { aFavor: 1, enContra: 1 },
      a2: { aFavor: 1, enContra: 0 },
    };
    const mapa = mapaEstrategia(BANCO, votos, 1);
    expect(mapa.votos).toEqual({ aFavor: 4, enContra: 1, cambio: 1 });
  });

  it('la serie de votos dice los mismos números que el resumen', () => {
    const mapa = mapaEstrategia(BANCO, { a0: { aFavor: 3, enContra: 2 } }, 1);
    const serie = mapa.series.find((s) => s.clave === 'votos');
    const porEtiqueta = Object.fromEntries((serie?.barras ?? []).map((b) => [b.etiqueta, b.valor]));
    expect(porEtiqueta['A FAVOR']).toBe(mapa.votos.aFavor);
    expect(porEtiqueta['EN CONTRA']).toBe(mapa.votos.enContra);
    expect(porEtiqueta['PIDEN CAMBIO']).toBe(mapa.votos.cambio);
  });

  it('sin votos dice cero, no desaparece', () => {
    const mapa = mapaEstrategia(BANCO, SIN_VOTOS, 0);
    expect(mapa.votos).toEqual({ aFavor: 0, enContra: 0, cambio: 0 });
    expect(mapa.series.find((s) => s.clave === 'votos')?.barras).toHaveLength(3);
  });
});

describe('fechas, publicaciones y brechas', () => {
  it('cuenta las piezas con fecha de salida y las que no la tienen', () => {
    const mapa = mapaEstrategia(PUBLICADAS, {}, 0);
    // La fecha en blanco no es una fecha: `'   '` cuenta como falta.
    expect(mapa.piezas.conFecha).toBe(2);
    expect(mapa.piezas.sinFecha).toBe(1);
  });

  it('una publicada sin enlace no se cuenta como publicada con URL', () => {
    const mapa = mapaEstrategia(PUBLICADAS, {}, 0);
    expect(mapa.piezas.publicadas).toBe(3);
    expect(mapa.piezas.conEnlace).toBe(1);
    expect(mapa.piezas.sinEnlace).toBe(2);
  });

  it('nombra las tres brechas con su valor y sobre cuántas piezas se mide', () => {
    // Una brecha sin denominador no se lee: "3 sin fecha" no dice nada si no
    // se sabe si el banco tiene 4 piezas o 61.
    const mapa = mapaEstrategia(PUBLICADAS, {}, 0);
    expect(mapa.brechas.map((b) => b.clave)).toEqual(['sin-referencia', 'sin-fecha', 'sin-enlace']);
    const porClave = Object.fromEntries(mapa.brechas.map((b) => [b.clave, b]));
    expect(porClave['sin-referencia'].valor).toBe(3);
    expect(porClave['sin-referencia'].de).toBe(3);
    expect(porClave['sin-fecha'].valor).toBe(1);
    expect(porClave['sin-fecha'].de).toBe(3);
    expect(porClave['sin-enlace'].valor).toBe(2);
    expect(porClave['sin-enlace'].de).toBe(3);
    for (const brecha of mapa.brechas) expect(brecha.mide.length).toBeGreaterThan(10);
  });

  it('una referencia en blanco no tapa la brecha', () => {
    const conReferencias: IdeaParaEstrategia[] = [
      pieza('r1', 'draft', 'FIT', 'organic', { reference_urls: ['https://drive.google.com/file/d/abc/view'] }),
      pieza('r2', 'draft', 'FIT', 'organic', { reference_urls: [] }),
      pieza('r3', 'draft', 'FIT', 'organic', { reference_urls: ['   '] }),
      pieza('r4', 'draft', 'FIT', 'organic', { reference_urls: null }),
    ];
    const sinReferencia = mapaEstrategia(conReferencias, {}, 0).brechas.find((b) => b.clave === 'sin-referencia');
    expect(sinReferencia?.valor).toBe(3);
  });

  it('un banco vacío da ceros y no revienta', () => {
    const mapa = mapaEstrategia([], {}, 0);
    expect(mapa.total).toBe(0);
    expect(mapa.piezas).toEqual({ conFecha: 0, sinFecha: 0, publicadas: 0, conEnlace: 0, sinEnlace: 0 });
    expect(mapa.brechas.every((b) => b.valor === 0)).toBe(true);
    // El denominador cero no puede convertirse en una división por cero.
    expect(mapa.brechas.find((b) => b.clave === 'sin-enlace')?.de).toBe(0);
  });
});

describe('el mapa no promete rendimiento ni inventa estrategia', () => {
  const codigo = (ruta: string) =>
    readFileSync(join(process.cwd(), ruta), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');

  it('el módulo no lee la columna metrics', () => {
    // MEDIDO: las 61 ideas tienen `metrics` en `{}`. Graficarla sería inventar
    // alcance y conversión. Mismo cerrojo que en `graficas.ts`.
    expect(codigo('src/lib/estrategia-map.ts')).not.toMatch(/metrics/);
  });

  it('no aparecen pilares, audiencia ni KPIs inventados', () => {
    for (const ruta of ['src/lib/estrategia-map.ts', 'src/components/estrategia-map.tsx', 'src/app/[projectSlug]/estrategia/page.tsx']) {
      expect(codigo(ruta), ruta).not.toMatch(/\b(KPI|OKR|audiencia|buyer persona|pilar(es)? de marca)\b/i);
    }
  });
});

describe('la pantalla de estrategia existe y se llama por el cliente', () => {
  const leer = (ruta: string) => readFileSync(join(process.cwd(), ruta), 'utf8');

  it('la página existe, resuelve el cliente por slug y da 404 si no existe', () => {
    const pagina = leer('src/app/[projectSlug]/estrategia/page.tsx');
    expect(pagina).toMatch(/getProject\(projectSlug\)/);
    expect(pagina).toMatch(/if \(!project\) notFound\(\)/);
    expect(pagina).toMatch(/getIdeas\(project\.id\)/);
    expect(pagina).toMatch(/getVotosDeVarias\(/);
  });

  it('el diagrama se pinta con el nombre del cliente y su leyenda', () => {
    const componente = leer('src/components/estrategia-map.tsx');
    // La leyenda literal que pidió el encargo: proceso, no rendimiento.
    expect(componente).toContain('PROCESO, NO RENDIMIENTO');
    expect(componente).toMatch(/fases/);
    expect(componente).toMatch(/brechas/);
  });

  it('la página le pasa los datos reales, no un mapa de ejemplo', () => {
    const pagina = leer('src/app/[projectSlug]/estrategia/page.tsx');
    expect(pagina).toMatch(/mapaEstrategia\(/);
    expect(pagina).not.toMatch(/demo|ejemplo|placeholder/i);
  });
});

describe('la navegación del workspace ofrece la estrategia sin perder nada', () => {
  const shell = () => readFileSync(join(process.cwd(), 'src/components/workspace-shell.tsx'), 'utf8');

  it('agrega ESTRATEGIA con el prefijo del slug que arma enlace()', () => {
    const fuente = shell();
    expect(fuente).toMatch(/label: 'ESTRATEGIA', path: '\/estrategia'/);
    // El href lo pone `enlace()`: escrito a mano, solo abriría en el cliente con
    // el que se probó.
    expect(fuente).toMatch(/const href = `\/\$\{slug\}\$\{item\.path\}`/);
  });

  it('no quita las entradas que ya estaban, incluidos los editores', () => {
    const fuente = shell();
    for (const etiqueta of ['EL TABLERO', 'LAS PIEZAS', 'ESPERA RESPUESTA', 'EL PLAN', 'EDITAR FOTO', 'EDITAR VIDEO']) {
      expect(fuente, etiqueta).toContain(etiqueta);
    }
  });
});
