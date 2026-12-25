import { expect, test } from '@playwright/test';

for (const id of ['n20-drive', 'damper-drive', 'turnout', 'radar-sweep', 'steam']) test(`${id} hareket eder ve klavyeyle yönetilir`, async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`/figures/${id}-light.html`);
  const stage = page.locator('.iso-stage'), readout = page.locator('[data-readout]');
  await stage.focus();
  await page.keyboard.press('End');
  await expect(stage).toHaveAttribute('aria-valuenow', id === 'n20-drive' ? '230' : '100');
  const end = await readout.textContent();
  await page.keyboard.press('Home');
  await expect(readout).not.toHaveText(end!);
  expect(errors).toEqual([]);
});
