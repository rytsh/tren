import { expect, test } from '@playwright/test';

test('Yakın duran iki uç birleşir, köprünün ayağı ayarlanır', async ({ page }) => {
  await page.goto('/#/tasarla?h=0,0,0:SSSSSS_1230,-40,0:SSSSSS&tren=');
  await expect(page.locator('.readout strong')).toHaveText('4 açık uç');
  await page.getByRole('button', { name: 'Uçları bağla', exact: true }).click();
  await expect(page.locator('.readout strong')).toHaveText('2 açık uç');
  await expect(page.locator('.readout .bad')).toHaveCount(0);
  await expect(page.locator('.notice')).toContainText('Uçlar birleşti');
  await page.goto('/#/tasarla?h=0,0,0:SSS&tren=');
  await expect(page.locator('.readout')).toContainText('3 parça');
  await page.getByRole('button', { name: 'Köprü', exact: true }).click();
  await page.getByRole('button', { name: 'Köprü', exact: true }).click();
  await expect(page).toHaveURL(/SSSK120K120/);
  await expect(page.locator('#bom')).toContainText('kopru ayak 120');
});

test('Sarı tutamacı sürükleyince ray döşenir, geri alınır ve hat kapanır', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('/#/tasarla?k=SSS');
  await expect(page.locator('.readout span')).toContainText('3 parça');
  await page.getByRole('button', { name: 'Üstten bak', exact: true }).click();
  await page.waitForTimeout(400);
  // Üç düz ray ortalanır: uç, merkezin 300 mm sağında.
  const scale = await page.evaluate(() => {
    const c = document.querySelector('canvas')!.getBoundingClientRect();
    const v = 40 * Math.PI / 180, h = 2 * Math.atan(Math.tan(v / 2) * c.width / c.height), r = Math.max(Math.hypot(300, 54, 7), 300) + 90;
    const distance = r / Math.sin(Math.min(v, h) / 2);
    return { x: c.left + c.width / 2, y: c.top + c.height / 2, k: c.height / 2 / Math.tan(v / 2) / distance };
  });
  await page.mouse.move(scale.x + 300 * scale.k, scale.y);
  await page.mouse.down();
  await page.mouse.move(scale.x + 500 * scale.k, scale.y - 40 * scale.k, { steps: 6 });
  await page.mouse.move(scale.x + 720 * scale.k, scale.y - 260 * scale.k, { steps: 8 });
  await page.mouse.up();
  await expect(page).toHaveURL(/h=0%2C0%2C0%3ASSS[SLR]*L/);
  await page.getByRole('button', { name: 'Hattı kapat', exact: true }).click();
  await expect(page.locator('.readout strong')).toHaveText('Hat kapandı');
  await expect(page.locator('.readout .bad')).toHaveCount(0);
  await page.getByRole('button', { name: 'Geri al', exact: true }).click();
  await page.getByRole('button', { name: 'Geri al', exact: true }).click();
  await expect(page.locator('.readout span')).toContainText('3 parça');
  await page.getByRole('button', { name: 'Trenin içi', exact: true }).click();
  expect(errors).toEqual([]);
});
