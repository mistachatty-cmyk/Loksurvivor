import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('survivor616.meta.v1')) localStorage.setItem('survivor616.meta.v1', JSON.stringify({
      version: 8, onboarded: true, totalRuns: 3, starterLokPetOnboardingComplete: true, hideoutArrivalEnabled: false,
    }));
    localStorage.setItem('survivor616.forge.v1', JSON.stringify({ unlocked: false, operators: [], earned: ['inspector'], toggles: { inspector: true } }));
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false }));
    const pad = { id: 'Standard Xbox controller', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad, null, null, null] });
    Object.assign(window, { pressBack: () => { buttons[1] = { pressed: true, value: 1, touched: true }; setTimeout(() => { buttons[1] = { pressed: false, value: 0, touched: false }; }, 160); } });
  });
});

test('operator inspector traps keyboard focus and controller Back restores its opener', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?screen=roster');
  const opener = page.locator('[data-testid^="button-inspect-"]').first();
  await opener.click();
  const dialog = page.getByTestId('panel-operator-inspector');
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId('button-inspector-close')).toBeInViewport();
  await expect(page.locator('[data-lok-screen]')).toBeHidden();
  await page.getByTestId('button-inspector-close').click({ trial: true });
  const controls = dialog.locator('button:not(:disabled), input:not(:disabled), [tabindex="0"]');
  await controls.first().focus();
  await page.keyboard.press('Shift+Tab');
  await expect(controls.last()).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(controls.first()).toBeFocused();
  await page.screenshot({ path: info.outputPath('inspector-phone.png') });
  await page.evaluate(() => (window as any).pressBack());
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test('a corrupt foreign save cannot reset progress and a valid one can be selected', async ({ page }) => {
  await page.goto('/?screen=settings');
  await expect(page.getByTestId('section-level-up-settings')).toBeVisible();
  const stored = await page.evaluate(() => {
    const key = 'survivor616.meta.v1';
    const original = localStorage.getItem(key)!;
    localStorage.setItem(key, '{}');
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: '{}' }));
    return original;
  });
  await page.getByTestId('button-toggle-live-mode').click();
  const banner = page.getByTestId('save-guard-banner');
  await expect(banner).toBeVisible();
  await page.getByTestId('button-save-guard-load').click();
  await expect(page.getByTestId('save-guard-load-error')).toBeVisible();
  await expect(banner).toBeVisible();
  await page.evaluate(raw => localStorage.setItem('survivor616.meta.v1', raw), stored);
  await page.getByTestId('button-save-guard-load').click();
  await expect(banner).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('survivor616.meta.v1')!).totalRuns)).toBe(3);
});

test('threat cards can open with keyboard and dismiss with controller', async ({ page }) => {
  await page.goto('/?screen=bestiary');
  const card = page.locator('[data-testid^="card-enemy-"]').first();
  await expect(card).toBeVisible();
  await card.focus();
  await expect(card).toBeFocused();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Unidentified specimen' });
  await expect(dialog).toBeVisible();
  await page.evaluate(() => (window as any).pressBack());
  await expect(dialog).toHaveCount(0);
  await expect(card).toBeFocused();
});

test('card shop odds preview can be dismissed from controller and keyboard', async ({ page }) => {
  await page.goto('/?screen=card-shop');
  const opener = page.getByRole('button', { name: 'Pull Rates & Odds' });
  await opener.click();
  const dialog = page.getByRole('dialog', { name: 'Pack rates and simulator' });
  await expect(dialog).toBeVisible();
  await page.evaluate(() => (window as any).pressBack());
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  await opener.click();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});
