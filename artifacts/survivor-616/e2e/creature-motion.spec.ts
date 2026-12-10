import { expect, test } from '@playwright/test';

test('unusual creatures use anatomy-specific dodge poses with original game artwork', async ({ page }, info) => {
  test.setTimeout(90_000);
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const { CHARACTERS_BY_ID } = await import('/src/game/data/characters.ts' as string);
    const { CREATURE_MOVEMENT_IDS } = await import('/src/game/sprites/creatureMotion.ts' as string);
    const { drawRig } = await import('/src/game/render/sprite.ts' as string);
    const canvas = document.createElement('canvas'); canvas.width = 800; canvas.height = 48 + 100 * CREATURE_MOVEMENT_IDS.length;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#101723'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#d6e3f0'; ctx.font = '15px monospace';
    ['Original', 'Brace', 'Launch', 'Recover', 'Low pose'].forEach((name, i) => ctx.fillText(name, 174 + i * 120, 22));
    const rows: boolean[] = [];
    for (const [i,id] of CREATURE_MOVEMENT_IDS.entries()) {
      const {rig,palette,name} = CHARACTERS_BY_ID[id];
      const y = 115 + i * 100;
      ctx.fillStyle = '#d6e3f0'; ctx.fillText(name, 8, y - 42);
      const poses = [['dash',135],['dash',0],['dash',45],['dash',90],['crouch',180]] as const;
      poses.forEach(([anim,elapsed], index) => drawRig(ctx,rig,palette,anim,elapsed,212+index*120,y,1,Math.min(2.5,92/rig.pixelHeight),{outline:true}));
      const rest = ctx.getImageData(156,y-88,112,92).data, launch = ctx.getImageData(396,y-88,112,92).data;
      rows.push(rest.some((v,i)=>v!==launch[i]));
    }
    canvas.dataset.testid = 'creature-motion-review';
    document.body.replaceChildren(canvas);
    document.body.style.cssText = 'margin:0;background:#101723';
    return rows;
  });
  expect(result).toHaveLength(13);
  expect(result.every(Boolean)).toBe(true);
  await page.getByTestId('creature-motion-review').screenshot({path: info.outputPath('creature-motion-review.png')});
});
