import { test, expect } from "@playwright/test";

test("optional coupler adapter and rail-top gauge expose the three print formats", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/#/parcalar?q=kupl%C3%B6r");
  for (const name of ["Opsiyonel kuplör ayar ayağı", "Opsiyonel sökülebilir kuplör kartuşu", "Kuplör yükseklik mastarı (ray üstü referansı)"]) {
    const row = page.locator("tbody tr").filter({ hasText: name });
    await expect(row).toHaveCount(1);
    for (const format of ["STL", "3MF", "STEP"]) {
      const link = row.getByRole("link", { name: format, exact: true });
      const href = await link.getAttribute("href");
      expect(href).toBeTruthy();
      expect((await page.request.get(`/${href}`)).ok()).toBe(true);
    }
  }
  expect(errors).toEqual([]);
});
