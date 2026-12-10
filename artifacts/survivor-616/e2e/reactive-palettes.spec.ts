import { expect, test } from '@playwright/test';

test('Living Pigments can preview dodge, health and attack without a purchase', async ({page}, info) => {
  test.setTimeout(90000);
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(() => {
    if (!localStorage.getItem('survivor616.meta.v1')) localStorage.setItem('survivor616.meta.v1',JSON.stringify({
      version:26,onboarded:true,starterLokPetOnboardingComplete:true,hideoutArrivalEnabled:false,totalRuns:3,lootTokens:10,
    }));
  });
  await page.goto('/?screen=palette-store');
  const toggle = page.getByTestId('button-palette-reactive-collection');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed','true');
  await page.getByRole('button',{name:/Show 1 more/}).click();
  await expect(page.getByTestId('shop-palette-grid').locator('article')).toHaveCount(9);
  for (const id of ['calder-fold','river-loom','walnut-foil']) {
    await page.getByTestId('button-preview-palette-'+id).click();
    const preview = page.getByTestId('reactive-palette-preview');
    await expect(preview).toHaveAttribute('data-reaction','idle');
    await page.getByTestId('button-preview-reaction').click();
    await expect(preview).toHaveAttribute('data-reaction','active');
  }
  await expect(page.getByTestId('text-shop-token-balance')).toHaveText('10 loot tokens');
  await page.getByTestId('button-preview-reaction').scrollIntoViewIfNeeded();
  await page.screenshot({path:info.outputPath('living-pigments-phone.png')});
  expect(await page.evaluate(()=>document.body.scrollWidth <= document.body.clientWidth)).toBe(true);
});
