import { test, expect } from '@playwright/test';
test.skip(process.env.HUB_E2E_BOARD_FIXTURE !== 'true', 'usa la demo local de Piezas');

test.describe('Piezas en celular', () => {
  test.use({ viewport: { width: 320, height: 740 }, hasTouch: true, isMobile: true });
  test('mantiene todo en pantalla, arrastra, confirma y recuerda el movimiento', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('rr-hub-guia-v1', 'visto');
      localStorage.setItem('rr-hub:aviso-perfil-visto', '1');
    });
    await page.goto('/prueba-piezas');
    await expect(page.getByRole('heading', { name: 'Piezas · Prueba táctil' })).toBeVisible();
    const tabs = page.getByRole('group', { name: 'Etapas de Piezas' });
    await expect(tabs).toBeVisible();
    const stage = (name: string) => page.getByRole('region', { name, exact: true });
    await expect(stage('IDEACIÓN')).toBeVisible();
    await expect(stage('GUIONAJE')).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    const hand = stage('IDEACIÓN').getByRole('button', { name: 'Mover Reel: detrás de cámaras' });
    await hand.scrollIntoViewIfNeeded();
    const box = (await hand.boundingBox())!;
    const client = await page.context().newCDPSession(page);
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
    const drop = page.locator('div[data-board-destination="scripts"]');
    await expect(drop).toBeVisible();
    const goal = (await drop.boundingBox())!;
    await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: goal.x + goal.width / 2, y: goal.y + goal.height / 2 }] });
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const confirm = page.getByRole('dialog', { name: '¿Saltar la votación?' });
    await expect(confirm).toContainText('1 de 3 votos a favor');
    await confirm.getByRole('button', { name: 'Saltar votación' }).click();
    await expect(stage('GUIONAJE')).toBeVisible();
    await expect(stage('GUIONAJE').getByText('Reel: detrás de cámaras')).toBeVisible();
    await page.reload();
    await expect(page.getByRole('region', { name: 'Historial de prueba' })).toContainText('Saltó la votación');
    await tabs.getByRole('button', { name: /GUIONAJE/ }).click();
    await expect(stage('GUIONAJE').getByText('Reel: detrás de cámaras')).toBeVisible();
    await stage('GUIONAJE').getByRole('button', { name: 'Mover Reel: detrás de cámaras' }).tap();
    await page.getByRole('button', { name: 'PRODUCCIÓN', exact: true }).tap();
    await expect(stage('PRODUCCIÓN').getByText('Reel: detrás de cámaras')).toBeVisible();
    await expect(page.getByRole('dialog')).toBeHidden();
  });
});
