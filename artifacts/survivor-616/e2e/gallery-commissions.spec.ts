import { expect, test } from '@playwright/test';

test('the twenty new art commissions are discoverable, previewable, purchasable and persist', async ({page}, info) => {
  test.setTimeout(90000);
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(() => {
    if (!localStorage.getItem('survivor616.meta.v1')) localStorage.setItem('survivor616.meta.v1',JSON.stringify({
      version:26,onboarded:true,starterLokPetOnboardingComplete:true,hideoutArrivalEnabled:false,totalRuns:3,lootTokens:10,
    }));
  });
  const errors: string[] = [];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/?screen=palette-store');
  const featured = page.getByTestId('button-palette-new-collection');
  await featured.click();
  await expect(featured).toHaveAttribute('aria-pressed','true');
  const grid = page.getByTestId('shop-palette-grid');
  await expect(grid.locator('article')).toHaveCount(8);
  await page.getByRole('button',{name:/Show 12 more/}).click();
  await expect(grid.locator('article')).toHaveCount(20);
  await page.getByLabel('Tier',{exact:true}).selectOption('legendary');
  await expect(grid.locator('article')).toHaveCount(4);
  await page.getByTestId('button-preview-palette-opal-inlay').click();
  await expect(page.getByTestId('palette-preview-name')).toHaveText('Opal Inlay');
  await expect(page.locator('[data-cosmetic-preview] canvas')).not.toHaveClass(/palette-preview-/);
  await page.getByTestId('button-buy-palette-opal-inlay').click();
  await page.getByTestId('button-equip-palette-opal-inlay').click();
  await expect(page.getByTestId('button-equip-palette-opal-inlay')).toHaveText('Equipped');
  await expect(page.getByTestId('text-shop-token-balance')).toHaveText('6 loot tokens');
  await page.screenshot({path:info.outputPath('palette-atelier-phone.png')});
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('survivor616.meta.v1')!).activePaletteId)).toBe('opal-inlay');
  await page.reload();
  await page.getByTestId('input-palette-search').fill('opal inlay');
  await expect(page.getByTestId('button-equip-palette-opal-inlay')).toHaveText('Equipped');
  expect(await page.evaluate(()=>document.body.scrollWidth <= document.body.clientWidth)).toBe(true);
  expect(errors).toEqual([]);
});
