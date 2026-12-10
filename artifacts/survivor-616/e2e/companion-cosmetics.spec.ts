import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('survivor616.meta.v1')) return;
    localStorage.setItem('survivor616.meta.v1', JSON.stringify({
      version: 8, onboarded: true, totalRuns: 3, starterLokPetOnboardingComplete: true, starterLokPetVariantId: 'lil-llama',
      hideoutArrivalEnabled: false, selectedLokPetIds: ['partner'], ownedPaletteIds: ['mercury-moth'],
      savedLokPets: [{ id: 'partner', starter: true, stamina: 3, level: 1, roll: {
        name: 'Lil Llama', variantId: 'lil-llama', family: 'animal', silhouette: 'pouncer', legendary: true, specialAbility: 'cutify-getaway',
        palette: { body: '#f4ead8', bodyDark: '#493d49', accent: '#ff7ab8', glow: '#67e8f9', eye: '#1f2937' },
        rarity: 'mythic', rarityLabel: 'Legendary', attackKind: 'pulse', element: 'slow', elementLabel: 'heartbound', description: 'Starter companion',
        traitLabel: 'Cutify Getaway', stats: { health: 110, moveSpeed: 168, damage: 17, cooldownMs: 780, range: 300, projectileSpeed: 390, explosionRadius: 0, pulseRadius: 118, lifetimeMs: 120000 },
      }}],
    }));
  });
});

test('the active starter shows partner and attack readiness rather than an infinite countdown', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?screen=run&area=monroe-strip');
  await page.getByTestId('button-run-intel').click();
  const pets = page.getByTestId('row-lokpets');
  await expect(pets).toBeVisible({ timeout: 15000 });
  await expect(pets).toContainText('Partner');
  await expect(pets).toContainText('Attack');
  await expect(pets).not.toContainText('Infinity');
  await page.screenshot({ path: info.outputPath('partner-phone.png') });
  expect(errors).toEqual([]);
});

test('new commissions are searchable, previewable and equipped ownership survives reload', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?screen=palette-store');
  const search = page.getByTestId('input-palette-search');
  await search.fill('copper trace');
  await expect(page.getByTestId('card-palette-paper-circuit')).toBeVisible();
  await expect(page.locator('[data-testid^="card-palette-"]')).toHaveCount(1);
  await page.getByTestId('button-preview-palette-paper-circuit').click();
  await expect(page.getByTestId('button-preview-palette-paper-circuit')).toHaveAttribute('aria-pressed', 'true');
  await search.fill('mercury moth');
  await page.getByTestId('button-palette-owned').click();
  await expect(page.getByTestId('card-palette-mercury-moth')).toBeVisible();
  await page.getByTestId('button-equip-palette-mercury-moth').click();
  await expect(page.getByTestId('button-equip-palette-mercury-moth')).toHaveText('Equipped');
  await page.screenshot({ path: info.outputPath('palette-phone.png') });
  await page.reload();
  await search.fill('mercury moth');
  await expect(page.getByTestId('button-equip-palette-mercury-moth')).toHaveText('Equipped');
  await search.fill('zzzz-no-such-commission');
  await expect(page.getByTestId('shop-palette-grid')).toContainText('No palettes match');
  await page.getByTestId('button-palette-clear').click();
  await expect(page.getByTestId('card-palette-rust-observatory')).toBeVisible();
  expect(await page.evaluate(() => document.body.scrollWidth <= document.body.clientWidth)).toBe(true);
});
