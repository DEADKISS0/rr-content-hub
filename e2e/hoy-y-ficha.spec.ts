import { expect, test } from '@playwright/test';

/**
 * Fase 2 (auditoría 2): vista HOY y ficha como panel lateral.
 * Corre contra el modo demo (`NEXT_PUBLIC_HUB_DEMO=true`): Wundeer tiene la
 * pieza 3 grabando, que es lo único que le toca a CÁMARA.
 */
test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => {
    try { window.localStorage.setItem('rr-hub-guia-v1', 'visto'); } catch { /* iframes */ }
  });
});

test('HOY filtra por función y lo recuerda en la URL', async ({ page }) => {
  await page.goto('/wundeer/hoy', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: 'Lo que te toca.' })).toBeVisible();
  await page.getByRole('radio', { name: 'CÁMARA' }).click();
  await expect(page).toHaveURL(/como=camara/);
  const tuyas = page.getByTestId('hoy-te-toca').getByTestId('item-hoy');
  await expect(tuyas).toHaveCount(1);
  await expect(tuyas.first()).toContainText('Ficha editorial de producto');
  await expect(page.getByTestId('hoy-esperando')).toBeVisible();
});

test('la ficha se abre en panel, se mueve con J y se cierra con Esc', async ({ page }) => {
  await page.goto('/wundeer/hoy', { waitUntil: 'networkidle' });
  await page.getByTestId('item-hoy').first().click();
  const ficha = page.getByTestId('ficha-lateral');
  await expect(ficha).toBeVisible();
  await expect(page).toHaveURL(/pieza=/);
  const primera = new URL(page.url()).searchParams.get('pieza');
  await page.keyboard.press('j');
  await expect.poll(() => new URL(page.url()).searchParams.get('pieza')).not.toBe(primera);
  await expect(ficha.getByRole('link', { name: /ABRIR FICHA COMPLETA/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(ficha).toHaveCount(0);
  await expect(page).not.toHaveURL(/pieza=/);
});

test('un enlace con ?pieza= abre la ficha directamente', async ({ page }) => {
  await page.goto('/wundeer?pieza=10');
  await expect(page.getByTestId('ficha-lateral')).toContainText('Asesoría visual');
});

test.describe('kanban y lote', () => {
  test.beforeEach(async ({ context }) => {
    await context.route('**/api/workspace/transition', (r) => r.fulfill({ json: { ok: true } }));
  });

  test('el tablero llega abierto, sin desplegar nada', async ({ page }) => {
    await page.goto('/wundeer', { waitUntil: 'networkidle' });
    await expect(page.locator('article.idea-card').first()).toBeVisible();
  });

  test('arrastrar una idea que espera al cliente a GUIONES la aprueba', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/wundeer', { waitUntil: 'networkidle' });
    const tarjeta = page.locator('article[data-pieza="1"]');
    await tarjeta.dragTo(page.locator('section[data-columna="scripts"]'));
    await expect(page.locator('section[data-columna="scripts"] article[data-pieza="1"]')).toBeVisible();
    await expect(page.getByText('1 pieza movida.')).toBeVisible();
  });

  test('seleccionar varias ofrece solo lo que tienen en común', async ({ page }) => {
    await page.goto('/wundeer', { waitUntil: 'networkidle' });
    await page.getByTestId('modo-lote').click();
    await page.locator('article[data-pieza="2"]').getByTestId('elegir-pieza').click();
    await page.locator('article[data-pieza="6"]').getByTestId('elegir-pieza').click();
    const barra = page.getByTestId('barra-lote');
    await expect(barra).toContainText('2');
    const botones = barra.locator('button.btn-brutal');
    await expect(botones.first()).toBeVisible();
    await botones.first().click();
    await expect(page.getByText('2 piezas movidas.')).toBeVisible();
  });
});
