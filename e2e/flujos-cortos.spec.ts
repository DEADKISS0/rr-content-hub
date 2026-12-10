import { expect, test, type BrowserContext } from '@playwright/test';

/**
 * Auditoría 2, flujos con pasos de más (F2, F3, F8).
 *
 * El rol lo da el servidor con `mi-rol`. Aquí se fija con una ruta simulada para
 * que la prueba no dependa de la base: lo que se comprueba es la interfaz.
 */
async function conRol(context: BrowserContext, rol: string) {
  await context.addInitScript(() => {
    try {
      window.localStorage.setItem('rr-hub-guia-v1', 'visto');
      window.localStorage.setItem('rr_perfil_votante', JSON.stringify({ email: 'prueba@rr.co', nombre: 'Prueba' }));
    } catch {
      // Iframes de terceros no dejan leer localStorage; no importa aquí.
    }
  });
  await context.route('**/api/workspace/mi-rol', (r) => r.fulfill({ json: { role: rol } }));
}

test.describe('flujos con menos pasos', () => {
  test('F3: publicar pide enlace y fecha en el mismo paso', async ({ page, context }) => {
    await conRol(context, 'owner');
    await page.goto('/wundeer/ideas/10');
    const grupo = page.getByRole('group', { name: 'Movimientos disponibles' });
    await grupo.getByRole('button', { name: /APROBAR Y PUBLICAR/ }).first().click();
    const datos = page.getByTestId('datos-publicacion');
    await expect(datos).toBeVisible();
    await expect(datos.getByPlaceholder(/instagram/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'SÍ, MARCAR PUBLICADA' })).toBeVisible();
  });

  test('F2: en rodaje, el tipo de entrega arranca en contenido crudo', async ({ page, context }) => {
    await conRol(context, 'owner');
    await page.goto('/wundeer/ideas/3');
    const selector = page.locator('select').filter({ has: page.locator('option[value="raw"]') });
    await expect(selector).toHaveValue('raw');
  });

  test('F8: sin movimiento posible, dice qué hacer y ofrece avisar', async ({ page, context }) => {
    await conRol(context, 'client_viewer');
    await page.goto('/wundeer/ideas/1');
    const caja = page.getByTestId('sin-accion');
    await expect(caja).toBeVisible();
    await expect(caja).not.toContainText('SIN ACCIÓN DISPONIBLE');
    await expect(caja.getByRole('button', { name: 'AVISARLE' })).toBeVisible();
  });
});
