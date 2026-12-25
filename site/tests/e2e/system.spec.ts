import { expect, test } from '@playwright/test';

test('Bağlantı haritası: araç seçimi, kablo vurgusu ve dar ekran', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/#/sistem');
  await expect(page.getByRole('heading', { name: 'BD 2-4-0', exact: true })).toBeVisible();
  for (const name of ['Gözlem 250', 'Radar 250', 'Şarj 250', 'Enerji 250', 'Yolcu 250', 'Tender 160', 'Saha kartı', 'Ses 250']) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  }
  await expect(page).toHaveURL(/arac=ses-250/);
  await page.getByText('bağlantının listesi').click();
  const row = page.getByRole('button', { name: /J5\.5 A.*DFPlayer Mini.*RX/ });
  await row.click();
  await expect(row).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.wire.on')).toHaveCount(1);
  for (const width of [390, 1000]) {
    await page.setViewportSize({ width, height: 850 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  expect(errors).toEqual([]);
});
