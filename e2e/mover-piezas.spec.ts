import { test, expect, type Page } from '@playwright/test';
import { crearSesion, NOMBRE_COOKIE } from '../src/lib/hub-session';

// This synthetic signed session and mutable endpoint mock are local fixtures only.
test.skip(process.env.HUB_E2E_BOARD_FIXTURE !== 'true', 'requiere demo local con la sesión de prueba');

async function setup(page: Page) {
  const base = test.info().project.use.baseURL;
  if (!base || !['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('La sesión de prueba solo se usa en localhost.');
  const session = crearSesion({ nombre: 'Prueba de Piezas', email: 'board-test@example.invalid', proyecto: 'wundeer' });
  await page.context().addCookies([{ name: NOMBRE_COOKIE, value: session.valor, url: base }]);
  const moves: boolean[] = [];
  await page.addInitScript(() => {
    localStorage.setItem('rr-hub-guia-v1', 'visto');
    localStorage.setItem('rr-hub:aviso-perfil-visto', '1');
  });
  // The browser can exercise touch/mouse and confirmation without mutating any database.
  await page.route('**/api/workspace/board-move', async (route) => {
    const body = route.request().postDataJSON();
    moves.push(body.confirmSkip);
    expect(body.target).toBe('scripts');
    await route.fulfill({ json: body.confirmSkip
      ? { success: true, status: 'script_in_progress' }
      : { requiresConfirmation: true, votes: 1, minimum: 3 } });
  });
  await page.goto('/wundeer/ideas');
  const column = page.getByRole('region', { name: 'IDEACIÓN', exact: true });
  if (!await column.isVisible()) await page.getByText(/VER TODAS LAS .* PIEZAS Y EL MAPA COMPLETO/).click();
  const handle = column.getByRole('button', { name: /^Mover / }).first();
  await expect(handle).toBeVisible();
  return { handle, moves };
}

test('el arrastre abre confirmación; cancelar no confirma el movimiento', async ({ page }) => {
  const { handle, moves } = await setup(page);
  await handle.scrollIntoViewIfNeeded();
  const box = (await handle.boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 9, y);
  const drop = page.locator('div[data-board-destination="scripts"]');
  await expect(drop).toBeVisible();
  const goal = (await drop.boundingBox())!;
  await page.mouse.move(goal.x + goal.width / 2, goal.y + goal.height / 2);
  await page.mouse.up();
  const confirm = page.getByRole('dialog', { name: '¿Saltar la votación?' });
  await expect(confirm).toContainText('1 de 3 votos a favor');
  await confirm.getByRole('button', { name: 'Cancelar' }).click();
  await expect(confirm).toBeHidden();
  expect(moves).toEqual([false]);
});

test.describe('arrastre táctil', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('mantener pulsado y soltar permite confirmar el salto', async ({ page }) => {
    const { handle, moves } = await setup(page);
    await handle.scrollIntoViewIfNeeded();
    const box = (await handle.boundingBox())!;
    const client = await page.context().newCDPSession(page);
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
    const drop = page.locator('div[data-board-destination="scripts"]');
    await expect(drop).toBeVisible();
    const goal = (await drop.boundingBox())!;
    await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: goal.x + goal.width / 2, y: goal.y + goal.height / 2 }] });
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const confirm = page.getByRole('dialog', { name: '¿Saltar la votación?' });
    await confirm.getByRole('button', { name: 'Saltar votación' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'se movió a GUIONAJE' })).toBeVisible();
    expect(moves).toEqual([false, true]);
  });
});
