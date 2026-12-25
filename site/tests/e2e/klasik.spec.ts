import { expect, test } from '@playwright/test';
import { classic } from '../../src/lib/classic';

test('Tender arkasına seçilen vagon bağlanır', async ({page})=>{
  await page.goto('/#/lokomotif?model=tender-160');
  await page.getByLabel('Arkaya vagon bağla').selectOption('enerji-250');
  await page.getByText('Bağlantıya yaklaş').click();
  await expect(page.getByText('Tümünü gör')).toBeVisible();
  await expect(page.getByText('Hatta yerleştir')).toHaveAttribute('href',/tender-160:1,enerji-250:1/);
  await page.getByText('İçini göster').click();
  await expect(page.locator('.wiring')).toContainText('tenderin arka yuvası');
});

test('Makasa makas eklenir, yön değişir, kayıt ve eski bağlantı açılır', async ({page})=>{
  await page.goto('/#/tasarla?hat=long');
  await expect(page.locator('.readout strong')).toHaveText('Hat kapandı');
  await page.getByRole('button',{name:'Sağ makas',exact:true}).click();
  await expect(page.locator('.readout strong')).toHaveText('1 açık uç');
  await page.getByRole('button',{name:'Düz ray 200 mm'}).click();
  await page.getByRole('button',{name:'Sol makas',exact:true}).click();
  await page.getByRole('button',{name:'Sol makas',exact:true}).click();
  await expect(page.locator('.readout')).toContainText('3 makas');
  await expect(page.locator('.readout strong')).toHaveText('3 açık uç');
  await expect(page).toHaveURL(/h=.*B%21/);
  await expect(page.locator('#bom')).toContainText('9 g mikro servo');
  await page.getByText('Tarayıcıya kaydet').click();
  await page.getByText('Temizle',{exact:true}).click();
  await expect(page.locator('.readout strong')).toHaveText('Boş alan');
  await page.getByText('Kaydı aç').click();
  await expect(page.locator('.readout')).toContainText('3 makas');
  await expect(page).toHaveURL(/h=.*B%21/);
  await page.reload();
  await expect(page.locator('.readout')).toContainText('3 makas');
  await page.goto('/#/kumanda');
  await page.goto('/#/tasarla?k=SSSSLLLLLLLLLLLLSSSSLLLLLLLLLLLL&makas=0ASS');
  await expect(page.locator('.readout')).toContainText('1 makas');
  await page.getByText('Park alanı',{exact:true}).click();
  await expect(page.locator('.readout strong')).toHaveText('5 açık uç');
  await expect(page.locator('.readout .bad')).toHaveCount(0);
});

test('Kablolama rehberi aracı korur ve seçilen damarı iki uçta gösterir', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto('/#/lokomotif?model=radar-250');
  await page.getByText('Kablolama ve pinler').click();
  await expect(page.locator('.wiring select')).toHaveValue('radar-250');
  const diagram = page.frameLocator('.bench iframe');
  for (const [i,name] of ['BAT+','CAN-H','CAN-L','GND'].entries()) {
    const button = diagram.getByRole('button',{name:`${i+1} · ${name}`});
    await button.press('Enter');
    await expect(diagram.locator('[data-readout]')).toHaveText(`${i+1} ↔ ${i+1} · ${name}`);
    await expect(diagram.locator('.bus')).toHaveAttribute('data-active',String(i));
  }
  await page.locator('.wiring select').selectOption('tender-160');
  await expect(page.getByText('Ana pil ve iki çıkış')).toBeVisible();
  expect(await page.evaluate(()=>document.body.scrollWidth)).toBeLessThanOrEqual(390);
});

test('Klasik seri: sekiz önizleme, 3D ve baskı dosyaları', async ({page}) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  for (const [id, kit] of Object.entries(classic)) {
    await page.goto(`/#/lokomotif?model=${id}`);
    await expect(page.locator('.kit p').first()).toHaveText(kit.note);
    await expect(page.locator('.view img')).toHaveAttribute('src', /^figures\/.+\.svg$/);
    for (const [file] of [...kit.parts, ...kit.plates]) {
      const path = `models/klasik/${file}.stl`;
      await expect(page.locator(`.kit a[href="${path}"][download]`)).toHaveCount(1);
      const data = await (await page.request.get(`/${path}`)).body();
      expect(data.length).toBe(84 + 50 * data.readUInt32LE(80));
    }
    await expect(page.getByRole('button', {name:/3D/i})).toHaveCount(1);
    await page.getByRole('button', {name:'3D model',exact:true}).click();
    await expect(page.locator('.mv .reset')).toBeVisible({timeout:15000});
    await page.getByText('İçini göster').click();
    await expect(page.locator('.keys span')).toHaveCount(8);
    await page.getByRole('button',{name:id==='bd-040'?'Kabin girişi':'Ön yuva'}).click();
    await page.getByText('Gövdeyi göster').click();
    await page.getByRole('button', {name:'Çizim',exact:true}).click();
  }
  expect(errors).toEqual([]);
});
