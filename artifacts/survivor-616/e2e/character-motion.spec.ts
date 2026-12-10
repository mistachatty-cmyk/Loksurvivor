import { expect, test } from '@playwright/test';

test('original character rigs render distinct idle, attack and recovery poses', async ({ page }, info) => {
  test.setTimeout(90_000);
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const { CHARACTERS_BY_ID } = await import('/src/game/data/characters.ts' as string);
    const { CHARACTER_MOTION_IDS } = await import('/src/game/sprites/characterMotion.ts' as string);
    const { drawRig } = await import('/src/game/render/sprite.ts' as string);
    const canvas = document.createElement('canvas');
    canvas.width = 1000; canvas.height = 1200;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#101723'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#e4e8ee'; ctx.font = '16px monospace';
    const labels = ['Original', 'Idle', 'Walk', 'Wind-up', 'Attack', 'Recover', 'Hurt', 'Left attack'];
    labels.forEach((label, i) => ctx.fillText(label, 180 + i * 101, 22));
    const rows: {id: string; distinct: boolean}[] = [];
    for (const [index, id] of CHARACTER_MOTION_IDS.entries()) {
      const { rig, palette, name } = CHARACTERS_BY_ID[id];
      const y = 114 + index * 96;
      ctx.fillStyle = '#e4e8ee'; ctx.fillText(name, 10, y - 38);
      const poses = [['idle', 0], ['idle', rig.anims.idle.frameMs * 3], ['walk', rig.anims.walk.frameMs], ['attack', 0], ['attack', 140], ['attack', 210], ['hurt', 0], ['attack', 140]] as const;
      poses.forEach(([anim, elapsed], i) => drawRig(ctx, rig, palette, anim, elapsed, 218 + i * 101, y, i === 7 ? -1 : 1, 2.7, { outline: true }));
      const original = ctx.getImageData(180, y - 82, 78, 84).data;
      const attack = ctx.getImageData(584, y - 82, 78, 84).data;
      rows.push({id, distinct: original.some((v, i) => v !== attack[i])});
    }
    // Render a separate review canvas with the actual game renderer, not replacement art.
    canvas.dataset.testid = 'motion-review';
    document.body.replaceChildren(canvas);
    document.body.style.cssText = 'margin:0;background:#101723';
    return rows;
  });
  expect(result).toHaveLength(12);
  expect(result.every(row => row.distinct)).toBe(true);
  await page.getByTestId('motion-review').screenshot({ path: info.outputPath('original-motion-review.png') });
});

test('original sprites remain playable at phone viewport', async ({ page }, info) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem('survivor616.meta.v1', JSON.stringify({
    version: 26, onboarded: true, hideoutArrivalEnabled: false, selectedCharacterId: 'shade',
  })));
  await page.goto('/?screen=run&area=monroe-strip');
  await expect(page.getByTestId('screen-run')).toBeVisible();
  await page.keyboard.down('d');
  await page.waitForTimeout(1200);
  const dash = page.getByTestId('button-dash');
  await expect(dash).toBeEnabled();
  await page.keyboard.press('Shift');
  await expect(dash).toBeDisabled();
  await page.keyboard.up('d');
  await expect(dash).toBeEnabled();
  await page.waitForTimeout(800);
  await page.screenshot({ path: info.outputPath('original-motion-run.png') });
  expect(errors).toEqual([]);
});
