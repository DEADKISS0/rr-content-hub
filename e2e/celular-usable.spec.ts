import { test, expect } from '@playwright/test';

/**
 * Fase 0 · celular usable (2026-12-10).
 *
 * MEDIDO a 375 px antes del cambio: la barra superior fija medía 181 px y la
 * barra de búsqueda fija 134 px, así que al bajar por el tablero quedaba tapado
 * el 39 % de la pantalla. Había 229 textos por debajo de 12 px. El tour se abría
 * solo y tapaba la barra en la primera visita.
 */
const PROYECTO = 'wundeer';
const RUTAS = [`/${PROYECTO}`, `/${PROYECTO}/ideas`, `/${PROYECTO}/aprobaciones`, `/${PROYECTO}/roadmap`, `/${PROYECTO}/hoy`];

test.describe('celular usable a 375 px', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  for (const ruta of RUTAS) {
    test(`${ruta}: nada fijo tapa más de 64 px y no hay texto de menos de 12 px`, async ({ page }) => {
      await page.goto(ruta, { waitUntil: 'networkidle' });
      await page.evaluate(() => window.scrollTo(0, 1200));
      await page.waitForTimeout(300);

      const medida = await page.evaluate(() => {
        const alto = window.innerHeight;
        const fijos = [...document.querySelectorAll('body *')]
          .filter((el) => ['fixed', 'sticky'].includes(getComputedStyle(el).position))
          .map((el) => el.getBoundingClientRect())
          // Visibles en pantalla y de ancho de barra (el menú cerrado está fuera).
          .filter((r) => r.right > 0 && r.left < window.innerWidth && r.bottom > 0 && r.top < alto && r.width > 200);
        const tapado = fijos.reduce((suma, r) => suma + Math.min(r.bottom, alto) - Math.max(r.top, 0), 0);
        const chicos = [...document.querySelectorAll('body *')].filter((el) =>
          [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim())
          && el.getBoundingClientRect().width > 0
          && parseFloat(getComputedStyle(el).fontSize) < 12).length;
        return { tapado, chicos, desborde: document.documentElement.scrollWidth - document.documentElement.clientWidth };
      });

      expect(medida.tapado, 'alto tapado por barras fijas').toBeLessThanOrEqual(64);
      expect(medida.chicos, 'textos de menos de 12 px').toBe(0);
      expect(medida.desborde, 'desborde horizontal').toBeLessThanOrEqual(0);
    });
  }

  test('el tour no se abre solo en el celular', async ({ browser }) => {
    // Contexto limpio: sin la marca de «visto» que el resto de la suite pone.
    const contexto = await browser.newContext({ viewport: { width: 375, height: 812 }, storageState: { cookies: [], origins: [] } });
    const page = await contexto.newPage();
    await page.goto(`/${PROYECTO}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await contexto.close();
  });

  test('el acceso se pliega detrás de ENTRAR', async ({ page }) => {
    await page.goto(`/${PROYECTO}`, { waitUntil: 'networkidle' });
    const cabecera = page.locator('header').first();
    expect((await cabecera.boundingBox())?.height ?? 999).toBeLessThanOrEqual(80);
    await expect(page.getByTestId('entrada-registro')).toBeHidden();
    await page.getByRole('button', { name: /ENTRAR/ }).first().click();
    await expect(page.getByTestId('entrada-registro')).toBeVisible();
  });

  test('el roadmap se lee como agenda', async ({ page }) => {
    await page.goto(`/${PROYECTO}/roadmap`, { waitUntil: 'networkidle' });
    await expect(page.getByRole('list', { name: 'Agenda por semana' })).toBeVisible();
  });
});
