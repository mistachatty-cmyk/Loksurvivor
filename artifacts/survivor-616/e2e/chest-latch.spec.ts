import { expect, test } from '@playwright/test';

const available = new Date('2026-12-07T07:00:00Z');
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(available);
  await page.addInitScript(() => {
    if (!localStorage.getItem('survivor616.meta.v1')) localStorage.setItem('survivor616.meta.v1', JSON.stringify({
      version: 26, onboarded: true, starterLokPetOnboardingComplete: true, hideoutArrivalEnabled: false, totalRuns: 3, hideoutEvents: 'off',
    }));
    const buttons = Array.from({length: 17},()=>({pressed:false,value:0,touched:false}));
    const pad={id:'Simulated Xbox',index:0,connected:true,mapping:'standard',timestamp:0,axes:[0,0,0,0],buttons};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad,null,null,null]});
    Object.assign(window,{testPad:(i:number,on:boolean)=>{buttons[i]={pressed:on,value:on?1:0,touched:on};}});
  });
});
const claim = (page: import('@playwright/test').Page) => page.evaluate(()=>JSON.parse(localStorage.getItem('survivor616.meta.v1')!).hideoutClaims?.['chest.last']);

test('optional chest ritual fits a phone, cancels without claim, reveals and pays once', async ({page},info)=>{
  test.setTimeout(90000);
  await page.setViewportSize({width:390,height:844});
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/?screen=hub');
  const button=page.getByTestId('button-inspect-lucky-chest');
  await expect(button).toBeVisible();
  await button.click();
  const scene=page.getByTestId('chest-latch-scene');
  await expect(scene).toBeVisible();
  await expect(scene).toContainText('0 of 3 aligned');
  await expect(scene).toContainText('Dial 1');
  await expect(scene).not.toContainText('{position}');
  await expect(page.getByTestId('chest-latch-dial-0')).toBeFocused();
  await expect(page.getByTestId('button-chest-release')).toBeDisabled();
  await page.screenshot({path:info.outputPath('chest-lock-mobile.png')});
  await page.getByTestId('chest-latch-dial-0').click();
  await page.keyboard.press('Escape');
  await expect(scene).toHaveCount(0);
  expect(await claim(page)).toBeUndefined();
  await button.click();
  for (let i=0;i<3;i++) {
    const dial=page.getByTestId('chest-latch-dial-'+i);
    const target=Number(await dial.getAttribute('data-target'));
    for(let j=0;j<target;j++) await dial.click();
    await expect(dial).toHaveAttribute('aria-disabled','true');
  }
  await expect(page.getByTestId('button-chest-release')).toBeEnabled();
  await expect(scene).toContainText('3 of 3 aligned');
  await page.screenshot({path:info.outputPath('chest-aligned-mobile.png')});
  await page.getByTestId('button-chest-release').click();
  await expect(page.getByTestId('chest-latch-result')).toBeVisible();
  await expect(page.getByRole('button',{name:'Back to hideout'})).toBeFocused();
  await expect.poll(()=>claim(page)).toBe(available.getTime());
  await page.screenshot({path:info.outputPath('chest-reveal-mobile.png')});
  await page.getByRole('button',{name:'Back to hideout'}).click();
  await expect(button).toHaveCount(0);
  await page.reload();
  await expect(button).toHaveCount(0);
  expect(await claim(page)).toBe(available.getTime());
  expect(errors).toEqual([]);
});

test('controller cancels safely and direct-open still pays without a puzzle', async({page})=>{
  test.setTimeout(90000);
  await page.setViewportSize({width:1280,height:720});
  await page.goto('/?screen=hub');
  const button=page.getByTestId('button-inspect-lucky-chest');
  await button.click();
  const press=async(index:number)=>{await page.evaluate(i=>{(window as any).testPad(i,true);setTimeout(()=>(window as any).testPad(i,false),160);},index);await page.waitForTimeout(260);};
  const dial=page.getByTestId('chest-latch-dial-0');
  await expect(dial).toBeFocused();
  await press(0);
  await expect(dial).toHaveAttribute('data-position','1');
  await press(1);
  await expect(page.getByTestId('chest-latch-scene')).toHaveCount(0);
  expect(await claim(page)).toBeUndefined();
  await button.click();
  await page.getByTestId('button-chest-skip').click();
  await expect(page.getByTestId('chest-latch-result')).toBeVisible();
  await expect(page.getByRole('button',{name:'Back to hideout'})).toBeFocused();
  await expect.poll(()=>claim(page)).toBe(available.getTime());
});

test('a chest opened in an old window cannot pay a new one accidentally', async ({page})=>{
  await page.goto('/?screen=hub');
  await page.getByTestId('button-inspect-lucky-chest').click();
  await page.clock.setFixedTime(new Date('2026-12-07T13:00:00Z'));
  await page.getByTestId('button-chest-skip').click();
  await expect(page.getByTestId('chest-latch-result')).toContainText('not here');
  expect(await claim(page)).toBeUndefined();
});

test('controller automatically advances aligned dials without claiming until confirmed', async ({page})=>{
  await page.setViewportSize({width:1280,height:720});
  await page.goto('/?screen=hub');
  await page.getByTestId('button-inspect-lucky-chest').click();
  const press=async()=>{await page.evaluate(()=>{(window as any).testPad(0,true);setTimeout(()=>(window as any).testPad(0,false),120);});await page.waitForTimeout(240);};
  for(let i=0;i<3;i++){
    const dial=page.getByTestId('chest-latch-dial-'+i);
    await expect(dial).toBeFocused();
    const target=Number(await dial.getAttribute('data-target'));
    for(let j=0;j<target;j++) await press();
  }
  await expect(page.getByTestId('button-chest-release')).toBeFocused();
  expect(await claim(page)).toBeUndefined();
  await press();
  await expect(page.getByTestId('chest-latch-result')).toBeVisible();
});
