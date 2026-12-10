import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('survivor616.meta.v1', JSON.stringify({
      version: 5, onboarded: true, starterLokPetOnboardingComplete: true,
      hideoutArrivalEnabled: false, totalRuns: 3,
      rescuedAllyIds: ['vee', 'deacon', 'mamajo', 'pippa', 'denny'],
    }));
    Math.random = () => .99;
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false }));
    const pad = { id: 'Simulated Xbox controller', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad, null, null, null] });
    Object.assign(window, { testPad: (index: number, on: boolean) => { buttons[index] = { pressed: on, value: on ? 1 : 0, touched: on }; } });
  });
});

test('controller chooses a recommended level without mouse input', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?screen=areas');
  const recommended = page.getByTestId('button-recommended-map');
  await expect(recommended).toBeVisible();
  const press = async (index: number) => {
    await page.evaluate(i => { (window as any).testPad(i, true); setTimeout(() => (window as any).testPad(i, false), 120); }, index);
    await page.waitForTimeout(250);
  };
  await press(13);
  await expect(recommended).toBeFocused();
  await press(0);
  await expect(page.getByTestId('run-setup-tabs').or(page.getByTestId('screen-run'))).toBeVisible();
});

test('walking scene resizes rather than keeping stale canvas geometry', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?screen=hub');
  const canvas = page.getByTestId('hideout-preview-canvas');
  await expect(canvas).toBeVisible();
  await canvas.screenshot({ path: testInfo.outputPath('phone.png') });
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect.poll(() => canvas.evaluate(el => el.getBoundingClientRect().width)).toBeGreaterThan(650);
  await canvas.screenshot({ path: testInfo.outputPath('tv.png') });
  await page.setViewportSize({ width: 320, height: 568 });
  await expect.poll(() => canvas.evaluate(el => el.getBoundingClientRect().width)).toBeLessThanOrEqual(320);
  expect(errors).toEqual([]);
});

test('controller Start opens pause and B closes it without clicking the underlying HUD', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?screen=run&area=endless-streets');
  await expect(page.getByTestId('screen-run')).toBeVisible();
  await page.waitForTimeout(2500);
  const press = async (index: number) => {
    await page.evaluate(i => { (window as any).testPad(i, true); setTimeout(() => (window as any).testPad(i, false), 180); }, index);
    await page.waitForTimeout(300);
  };
  await press(9);
  await expect(page.getByTestId('overlay-paused')).toBeVisible();
  await press(13);
  await expect(page.getByTestId('button-resume')).toBeFocused();
  await press(1);
  await expect(page.getByTestId('overlay-paused')).toHaveCount(0);
});

test('controller bumpers reach category filters and unlocked maps without a mouse', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?screen=areas');
  const recommended = page.getByTestId('button-recommended-map');
  await expect(recommended).toBeVisible();
  const press = async (index: number) => {
    await page.evaluate(i => { (window as any).testPad(i, true); setTimeout(() => (window as any).testPad(i, false), 150); }, index);
    await page.waitForTimeout(260);
  };
  await press(5);
  await expect(page.getByTestId('button-area-filter-standard')).toBeFocused();
  await press(5);
  await expect(page.locator('[data-pad-group="maps"] button:focus')).toHaveCount(1);
  await press(4);
  await expect(page.getByTestId('button-area-filter-standard')).toBeFocused();
});

test('controller reads gallery filters and requests encouragement without typing', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?screen=hub');
  await page.getByTestId('dock-chat').click();
  await expect(page.getByTestId('lok-chat')).toBeVisible();
  const press = async (index: number) => {
    await page.evaluate(i => { (window as any).testPad(i, true); setTimeout(() => (window as any).testPad(i, false), 150); }, index);
    await page.waitForTimeout(260);
  };
  await page.getByTestId('button-lok-chat-gallery').focus();
  await press(0);
  await expect(page.getByTestId('lok-chat-gallery')).toBeVisible();
  const select = page.locator('[data-pad-group="gallery-selects"] select').first();
  await select.focus();
  await press(15);
  await expect(select).not.toHaveValue('all');
  await press(1);
  await expect(page.getByTestId('lok-chat')).toHaveCount(0);
  await page.getByTestId('dock-chat').click();
  await page.getByTestId('lok-chat-row-channel').click();
  await page.getByTestId('lok-chat-request-encouragement').focus();
  await press(0);
  await expect(page.getByTestId('lok-chat-toys')).toBeVisible();
});
