import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('survivor616.meta.v1')) localStorage.setItem('survivor616.meta.v1', JSON.stringify({
      version: 5, onboarded: true, totalRuns: 3, starterLokPetOnboardingComplete: true, hideoutArrivalEnabled: false,
      selectedLokPetIds: ['pet-1'],
      savedLokPets: [{ id: 'pet-1', stamina: 3, level: 2, roll: {
        name: 'Pip', variantId: 'moss-pouncer', family: 'animal', silhouette: 'pouncer',
        palette: { body: '#54734c', bodyDark: '#26392c', accent: '#b8ff5c', glow: '#7dffb2', eye: '#fff1a8' },
        rarity: 'common', rarityLabel: 'Common', attackKind: 'shot', element: 'none', elementLabel: 'kinetic',
        description: 'A spring-loaded alley creature.', traitLabel: 'single shot',
        stats: { health: 34, moveSpeed: 112, damage: 7, cooldownMs: 1100, range: 220, projectileSpeed: 250, explosionRadius: 0, pulseRadius: 0, lifetimeMs: 90000 },
      }}],
    }));
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false }));
    const pad = { id: 'Standard Xbox controller', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad, null, null, null] });
    Object.assign(window, { testPad: (i: number, on: boolean) => { buttons[i] = { pressed: on, value: on ? 1 : 0, touched: on }; }, testStick: (x: number, y: number) => { pad.axes[0] = x; pad.axes[1] = y; } });
  });
});

test('the first phone viewport exposes the next action before the lengthy run report', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?screen=summary&fixture=lokpet-archive');
  const actions = page.getByTestId('run-next-action');
  await expect(actions).toBeVisible();
  await expect(page.getByTestId('button-return-hub')).toBeInViewport();
  await expect(page.getByTestId('run-summary-actions')).toHaveCount(1);
  await page.screenshot({ path: testInfo.outputPath('summary-phone.png') });
  await page.getByTestId('button-return-hub').click();
  await expect(page.getByTestId('hub-control-dock')).toBeVisible();
  expect(errors).toEqual([]);
});

test('companion management can be completed without the optional appearance page', async ({ page }) => {
  await page.goto('/?screen=run-setup');
  await expect(page.getByTestId('button-run-setup-pet-pet-1')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('button-run-setup-no-pet').click();
  await expect(page.getByTestId('button-run-setup-no-pet')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('button-run-setup-save-companion').click();
  await expect(page.getByTestId('hub-control-dock')).toBeVisible();
  const selected = await page.evaluate(() => JSON.parse(localStorage.getItem('survivor616.meta.v1') ?? '{}').selectedLokPetIds);
  expect(selected).toEqual([]);
});

test('controller can focus the world canvas and return to the hideout without a pointer', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?hall=lok');
  const canvas = page.getByTestId('room-lok-hall-canvas');
  await expect(canvas).toBeVisible();
  const press = async (index: number) => {
    await page.evaluate(i => { (window as any).testPad(i, true); setTimeout(() => (window as any).testPad(i, false), 160); }, index);
    await page.waitForTimeout(250);
  };
  await press(13);
  await expect(canvas).toBeFocused();
  await press(1);
  const bedroom = page.getByTestId('room-616-canvas');
  await expect(bedroom).toBeVisible();
  await press(13);
  await expect(bedroom).toBeFocused();
  await page.evaluate(() => { (window as any).testStick(0, -1); });
  await expect(page.getByTestId('room-616-use')).toBeVisible({ timeout: 5000 });
  await page.evaluate(() => { (window as any).testStick(0, 0); });
  await press(0);
  await expect(page.getByTestId('section-recommended-map')).toBeVisible();
  await press(1);
  await expect(bedroom).toBeVisible();
  await press(1);
  await expect(page.getByTestId('hub-control-dock')).toBeVisible();
});

test('recommended map and survival target are visible before optional boards on phone', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?screen=areas');
  const recommended = page.getByTestId('section-recommended-map');
  await expect(recommended).toBeVisible();
  await expect(recommended).toContainText('Survival target');
  await expect(page.getByTestId('button-recommended-map')).toBeInViewport();
  await page.screenshot({ path: testInfo.outputPath('map-phone.png') });
});

test('first-run tutorial has a controller-specific movement prompt', async ({ page }) => {
  await page.goto('/?screen=run&area=monroe-strip&tutorial=1');
  await expect(page.getByTestId('run-tutorial')).toBeVisible({ timeout: 10000 });
  await expect(page.getByTestId('run-tutorial')).toContainText('left stick or D-pad');
});
