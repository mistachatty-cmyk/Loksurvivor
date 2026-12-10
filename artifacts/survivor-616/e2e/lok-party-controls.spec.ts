import { expect, test, type Page } from '@playwright/test';

async function pressPad(page: Page, index: number) {
  await page.evaluate(i => (window as unknown as { testPad: (i: number, on: boolean) => void }).testPad(i, true), index);
  await page.waitForTimeout(120);
  await page.evaluate(i => (window as unknown as { testPad: (i: number, on: boolean) => void }).testPad(i, false), index);
  await page.waitForTimeout(120);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('survivor616.meta.v1', JSON.stringify({ version: 26, onboarded: true, starterLokPetOnboardingComplete: true, totalRuns: 3, hideoutArrivalEnabled: false }));
    localStorage.setItem('survivor616.partyControls.v1', 'auto');
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false }));
    const pad = { id: 'Standard Xbox controller', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad, null, null, null] });
    Object.assign(window, { testPad: (i: number, on: boolean) => { buttons[i] = { pressed: on, value: on ? 1 : 0, touched: on }; } });
  });
});

test('practice pauses its canvas, changes control mode, and leaves with controller confirmation', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?screen=lok-party');
  await expect(page.getByTestId('button-party-hub-controls')).toHaveText('Controls: Auto');
  await page.getByTestId('button-party-jump-practice').click();
  await expect(page.getByRole('button', { name: 'Roof Rumble', exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Roof Rumble', exact: true }).click();
  const canvas = page.locator('canvas[aria-label="Roof Rumble"]');
  await expect(canvas).toBeVisible();
  await pressPad(page, 9); // Start
  const pause = page.getByTestId('party-pause');
  await expect(pause).toBeVisible();
  const image = () => canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL());
  const before = await image();
  await page.waitForTimeout(600);
  expect(await image()).toBe(before);
  await pressPad(page, 2); // X: Gamepad
  await expect(pause.getByRole('button', { name: 'Controls: Gamepad' })).toBeVisible();
  await pressPad(page, 2); // X: Touch
  await expect(pause.getByRole('button', { name: 'Controls: Touch' })).toBeVisible();
  await pressPad(page, 0); // A resumes without producing an attack
  await expect(pause).toHaveCount(0);
  await pressPad(page, 9); // Touch mode ignores Start during gameplay
  await expect(pause).toHaveCount(0);
  await page.getByTestId('button-minigame-pause').click();
  await pressPad(page, 3); // Y opens Leave
  await expect(pause.getByRole('button', { name: 'Leave match' })).toBeVisible();
  await expect(pause).toContainText('A leaves the match');
  await page.screenshot({ path: info.outputPath('party-leave-phone.png') });
  await pressPad(page, 1); // B cancels
  await expect(pause.getByRole('button', { name: 'Resume' })).toBeVisible();
  await pressPad(page, 3);
  await pressPad(page, 0); // A confirms
  await expect(page.getByRole('button', { name: 'Roof Rumble', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('ring rush controller opens and closes a single leave confirmation', async ({ page }) => {
  await page.goto('/?screen=lok-party');
  await page.getByRole('button', { name: 'Ring Run Rush', exact: true }).click();
  await expect(page.getByTestId('button-party-leave')).toBeVisible();
  await pressPad(page, 9);
  const dialog = page.getByRole('dialog', { name: 'Leave this match?' });
  await expect(page.getByTestId('calibrate-prompt')).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await pressPad(page, 1);
  await expect(dialog).toHaveCount(0);
  await pressPad(page, 9);
  await pressPad(page, 9);
  await expect(page.getByRole('button', { name: 'Ring Run Rush', exact: true })).toBeVisible();
});

test('Touch board mode prevents the global gamepad from clicking a focused board control', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?screen=lok-party');
  const controls = page.getByTestId('button-party-hub-controls');
  await controls.click();
  await controls.click();
  await expect(controls).toHaveText('Controls: Touch');
  await page.screenshot({ path: info.outputPath('party-hub-phone.png') });
  await page.getByRole('button', { name: 'Play', exact: true }).first().click();
  await page.getByRole('button', { name: 'Drop in', exact: true }).click();
  const pauseButton = page.getByTestId('button-party-pause');
  await expect(pauseButton).toBeVisible();
  await pauseButton.focus();
  await pressPad(page, 0);
  await expect(page.getByTestId('party-pause')).toHaveCount(0);
  await pauseButton.click();
  await expect(page.getByTestId('party-pause')).toBeVisible();
  await pressPad(page, 0);
  await expect(page.getByTestId('party-pause')).toHaveCount(0);
});
