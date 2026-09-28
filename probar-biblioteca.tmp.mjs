import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:3226';
const OUT = '/home/deadkiss/.hermes/cache/scratch';

const navegador = await chromium.launch();
const pagina = await navegador.newPage({ viewport: { width: 1280, height: 1000 } });

// ── 1. La biblioteca como página ───────────────────────────────────────────
await pagina.goto(`${BASE}/wundeer/biblioteca`, { waitUntil: 'domcontentloaded' });
await pagina.waitForTimeout(3000);
const enPagina = await pagina.locator('button:has-text("USAR ESTE")').count();
console.log(`BIBLIOTECA (página): ${enPagina} botones "USAR ESTE"`);
const nombres = await pagina.locator('h3').allInnerTexts();
console.log('  anuncios:', nombres.join(' | ') || '(ninguno)');
if (enPagina > 0) {
  await pagina.screenshot({ path: `${OUT}/biblio-pagina.png` });
}

// ── 2. El botón en el formulario, solo cuando es PAUTA ──────────────────────
await pagina.goto(`${BASE}/wundeer/ideas/nueva`, { waitUntil: 'domcontentloaded' });
await pagina.waitForTimeout(2500);
// La guia guiada se autoabre como overlay aria-modal y se traga los clics
// (documentado en la skill). Cerrarla antes de medir o el boton no existe.
await pagina.evaluate(() => {
  document.querySelectorAll('[aria-modal="true"]').forEach((d) => d.remove());
  document.body.querySelectorAll('*').forEach((e) => {
    const cs = getComputedStyle(e);
    if (cs.position === 'fixed' && (cs.zIndex === '50' || cs.zIndex === '60')) e.remove();
  });
});
await pagina.waitForTimeout(600);
console.log('\nFORMULARIO:');
console.log('  Botón visible con Orgánico:', await pagina.locator('button:has-text("ELEGIR DE LA BIBLIOTECA")').count());

// Cambiar TIPO a Pauta. El select es el que tiene "Pauta" como opción.
await pagina.locator('select').first().selectOption('Pauta');
await pagina.waitForTimeout(1200);
const enPauta = await pagina.locator('button:has-text("ELEGIR DE LA BIBLIOTECA")').count();
console.log('  Botón visible con Pauta   :', enPauta);

// ── 3. Abrir la biblioteca en el iframe ────────────────────────────────────
if (enPauta > 0) {
  await pagina.locator('button:has-text("ELEGIR DE LA BIBLIOTECA")').click();
  await pagina.waitForTimeout(4000);
  const frame = pagina.frameLocator('iframe[title="Biblioteca de anuncios"]');
  const dentro = await frame.locator('button:has-text("USAR ESTE")').count();
  console.log('  Anuncios DENTRO del iframe:', dentro);
  await pagina.screenshot({ path: `${OUT}/biblio-iframe.png` });

  // ── 4. Elegir uno y ver el efecto en el formulario ───────────────────────
  if (dentro > 0) {
    await frame.locator('button:has-text("USAR ESTE")').first().click();
    await pagina.waitForTimeout(2000);
    const referencia = await pagina.locator('input[placeholder*="instagram.com/reel"]').inputValue();
    const aviso = await pagina.locator('#aviso-crear').innerText().catch(() => '(sin aviso)');
    const chosen = await pagina.locator('text=/PARTE DE/').count();
    console.log('\nDESPUÉS DE ELEGIR:');
    console.log('  iframe cerrado  :', (await pagina.locator('iframe').count()) === 0);
    console.log('  campo referencia:', referencia || '(vacío)');
    console.log('  aviso visible   :', aviso.slice(0, 90));
    console.log('  linea "PARTE DE":', chosen);
    await pagina.screenshot({ path: `${OUT}/biblio-elegido.png`, fullPage: false });
  }
}

await navegador.close();
