import { expect, test, type Page } from '@playwright/test';

async function seedGrant(page: Page, blockedKey: string) {
  await page.addInitScript((blocked) => {
    const mainKey = 'survivor616.meta.v1', partyKey = 'lokparty.meta.v1';
    if (!localStorage.getItem(partyKey)) {
      const now = new Date();
      const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const id = `lokparty:first-win:survivor616:${day}`;
      localStorage.setItem(mainKey, JSON.stringify({ version: 26, cred: 100, onboarded: true, totalRuns: 3, starterLokPetOnboardingComplete: true, hideoutArrivalEnabled: false }));
      localStorage.setItem(partyKey, JSON.stringify({ version: 1, outbox: [{ id, game: 'survivor616', kind: 'cred', amount: 15, createdAt: Date.now() - 1 }], paid: [] }));
      sessionStorage.setItem('test-grant-block', '1');
    }
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      if (this === localStorage && key === blocked && sessionStorage.getItem('test-grant-block') === '1') throw new Error('simulated save failure');
      original.call(this, key, value);
    };
  }, blockedKey);
}

const outcome = (page: Page) => page.evaluate(() => {
  const main = JSON.parse(localStorage.getItem('survivor616.meta.v1')!);
  const party = JSON.parse(localStorage.getItem('lokparty.meta.v1')!);
  return { cred: main.cred, pending: party.outbox.length, delivered: party.paid.length };
});

test('a blocked Survivor save keeps the grant pending until a successful reload', async ({ page }, info) => {
  await seedGrant(page, 'survivor616.meta.v1');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?screen=lok-party');
  const pending = page.getByTestId('party-pending-rewards');
  await expect(pending).toBeVisible();
  await expect.poll(() => outcome(page)).toEqual({ cred: 100, pending: 1, delivered: 0 });
  await page.screenshot({ path: info.outputPath('pending-reward-phone.png') });
  await page.evaluate(() => sessionStorage.removeItem('test-grant-block'));
  await page.reload();
  await expect.poll(() => outcome(page)).toEqual({ cred: 115, pending: 0, delivered: 1 });
  await expect(pending).toHaveCount(0);
  await page.reload();
  await expect.poll(() => outcome(page)).toEqual({ cred: 115, pending: 0, delivered: 1 });
});

test('a failure after Cred is saved recovers the receipt without duplicate payment', async ({ page }) => {
  await seedGrant(page, 'lokparty.meta.v1');
  await page.goto('/?screen=lok-party');
  await expect.poll(() => outcome(page)).toEqual({ cred: 115, pending: 1, delivered: 0 });
  await page.evaluate(() => sessionStorage.removeItem('test-grant-block'));
  await page.reload();
  await expect.poll(() => outcome(page)).toEqual({ cred: 115, pending: 0, delivered: 1 });
  await expect(page.getByTestId('party-pending-rewards')).toHaveCount(0);
});
