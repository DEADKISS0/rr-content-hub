import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const RAIZ = path.resolve(__dirname, '..');   // desde src/lib equivale a src/
const REPO = path.resolve(__dirname, '../..');
const leer = (rel: string) => fs.readFileSync(path.join(RAIZ, rel), 'utf8');
const leerRepo = (rel: string) => fs.readFileSync(path.join(REPO, rel), 'utf8');
/** Lo que git REALLY versiona. Un `.gitignore` no basta: hay que ver la lista. */
const listaVersionada = () =>
  execSync('git ls-files', { cwd: REPO, encoding: 'utf8', maxBuffer: 1 << 22 });

/**
 * MEDIDO 2026-10-04. Santiago: «solo quiero que dejes a wundeer y candilejas».
 *
 * Lo que había antes: BOGA y Satiro salían en la portada, en el selector y en el
 * menú como tarjetas con 0 piezas y sin código de entrada. Se veían, se pulsaban
 * y no abrían nada. MEDIDO en la base:
 *
 *     boga       0 piezas   sin access_code
 *     satiro     0 piezas   sin access_code
 *
 * Un cliente que no se puede abrir no es una opción: es un error de pantalla.
 *
 * Lo que se decidió: APARTARLOS DEL CATÁLOGO VISIBLE, no borrarlos. Las ideas,
 * los anuncios y la trazabilidad siguen intactos, y volver a exponerlos es
 * quitar la variable de entorno. Borrar filas de producción para tapar un cartel
 * molesto sería cambiar datos para tapar una pantalla.
 */
describe('el catálogo visible deja solo los clientes que sirven', () => {
  const data = leer('lib/data.ts');
  const gitignore = leerRepo('.gitignore');
  const versionados = listaVersionada();
  // MEDIDO 2026-10-04: `.env*` esta en `.gitignore` (linea 34), `.env.example`
  // INCLUIDO. O sea que el `.env.example` nunca sale del repo y no sirve como
  // documentacion para el siguiente clon. La documentacion que si se versiona
  // esta en `docs/ENTORNO.md`.
  const ejemplo = leerRepo('docs/ENTORNO.md');

  it('el filtro se lee del entorno, no está escrito a mano en el código', () => {
    // Una lista de slugs en el código es una promesa de que no se va a
    // actualizar, y ya había fallado una vez: antes existía
    // `CLIENTES_CONOCIDOS = ['wundeer', 'candilejas']` y por eso Boga y Satiro
    // salían con candado. Exponer un cliente nuevo tiene que ser cambiar una
    // variable.
    expect(data).toContain('process.env.HUB_CATALOGO_VISIBLE');
    // Y el nombre del filtro no debe caer de vuelta en una constante fija.
    const codigo = data.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(codigo).not.toMatch(/const\s+CLIENTES_CONOCIDOS/);
    expect(codigo).not.toMatch(/\[\s*'wundeer'\s*,\s*'candilejas'\s*\]/);
  });

  it('la variable está documentada con el motivo y con cómo se revierte', () => {
    // Sin esto, dentro de seis meses alguien lee "wundeer,candilejas" y lo
    // asume como la lista de clientes de RR, no como lo que se quiso dejar a
    // la vista. Y no se sabe si vaciarla los devuelve.
    expect(ejemplo).toContain('HUB_CATALOGO_VISIBLE');
    expect(ejemplo).toContain('wundeer,candilejas');
    // La reversión explícita: si la variable está vacía se ven todos.
    expect(ejemplo).toMatch(/vac[ií]a.*TODOS|se ven TODOS/i);
  });

  it('si la lista está vacía se ven todos, no ninguno', () => {
    // Este es el fallo peligroso. Un filtro escrito como `proyectos.filter(p =>
    // CATALOGO.includes(p.slug))` sin la guarda deja la lista VACÍA, y la
    // portada responde 200 diciendo «Todavía no hay clientes» con los cuatro
    // dados de alta. Ya pasó el 2026-10-02: MEDIDO en producción, la raíz
    // pintaba ese cartel con los cuatro clientes en la base.
    //
    // Fallar hacia «que se vea de mas» y no hacia «que no se vea nada»: un
    // cliente escondido sin querer deja de existir para quien debería verlo.
    expect(data).toMatch(/CATALOGO_VISIBLE\.length\s*===\s*0\s*\?/);
    expect(data).toMatch(/todosLosProyectos/);
  });

  it('.env.example NO sirve como documentación: está en .gitignore', () => {
    // MEDIDO 2026-10-04: `.gitignore` tiene `.env*`, y eso incluye
    // `.env.example`. El fichero-documentacion por excelencia no sale del
    // repositorio, asi que el siguiente clon no sabe que la variable existe.
    // Por eso la lista esta en `docs/ENTORNO.md`, que si se versiona.
    expect(gitignore).toMatch(/^\.env\*/m);
    // MEDIDO: el fichero esta en el disco de quien lo creo, pero `git
    // check-ignore` lo marca y `git ls-files` no lo lista. Eso es lo que hace
    // que no sirva: existe aqui y no existe en el siguiente clon.
    const versionado = new RegExp('^\\.env\\.example$', 'm');
    expect(versionado.test(versionados)).toBe(false);
    expect(ejemplo).toContain('HUB_CATALOGO_VISIBLE');
  });

  it('el filtro se aplica al catálogo, no al resultado ya abierto', () => {
    // Si se filtrara DESPUÉS de construir `abiertos` y `cerrados`, la
    // separación entre los dos ya estaría decidida y el filtro solo cortaría la
    // lista: Boga y Satiro se verían en un lado o en el otro igual. El corte va
    // antes de decidir quién está abierto.
    const iFiltro = data.indexOf('CATALOGO_VISIBLE.includes(p.slug)');
    const iAbiertos = data.indexOf('const abiertos =');
    expect(iFiltro).toBeGreaterThan(-1);
    expect(iAbiertos).toBeGreaterThan(-1);
    expect(iFiltro).toBeLessThan(iAbiertos);
  });

  it('no se borra nada: el filtro no toca DELETE ni la base', () => {
    // Revertir tiene que ser cambiar la variable, no volver a cargar filas.
    const dataTs = data;
    expect(dataTs).not.toMatch(/\.delete\(\)/);
    expect(dataTs).not.toMatch(/rr_hub_projects[^\n]*\bdelete\b/i);
  });
});
