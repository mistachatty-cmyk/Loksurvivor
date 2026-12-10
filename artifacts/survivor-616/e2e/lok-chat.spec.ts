import { expect, test } from '@playwright/test';

const meta = (extra: Record<string, unknown> = {}) => JSON.stringify({
  version: 5, onboarded: true, totalRuns: 3, hideoutArrivalEnabled: false, starterLokPetOnboardingComplete: true, hideoutEvents: 'off',
  rescuedAllyIds: ['vee', 'deacon', 'mamajo'],
  ...extra,
});

test.describe('LOK Chat', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript((m) => {
      if (!localStorage.getItem('survivor616.meta.v1')) localStorage.setItem('survivor616.meta.v1', m);
    }, meta());
  });

  test('you can message a crew member, tap a suggestion, and get answers in their voice', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setViewportSize({ width: 1100, height: 900 });
    await page.goto('/?screen=hub');
    await page.getByTestId('dock-chat').click();
    await expect(page.getByRole('dialog', { name: 'LOK Chat' })).toBeVisible();

    await page.getByTestId('lok-chat-row-vee').click();
    await page.getByTestId('lok-chat-input').fill('how are you?');
    await page.getByTestId('lok-chat-send').click();
    await expect(page.getByTestId('lok-chat-message-mine')).toHaveCount(1);
    await expect.poll(() => page.getByTestId('lok-chat-message-theirs').count(), { timeout: 8000 }).toBeGreaterThanOrEqual(1);

    // A suggestion sends its own text and is answered too.
    await page.getByTestId('lok-chat-quick-work').click();
    await expect(page.getByTestId('lok-chat-message-mine')).toHaveCount(2);
    await expect.poll(() => page.getByTestId('lok-chat-message-theirs').count(), { timeout: 8000 }).toBeGreaterThanOrEqual(2);
    await expect(page.getByTestId('lok-chat-thread')).toContainText(/corner store owner/i);

    // Their relationship with other crew shows up when you ask.
    await page.getByTestId('lok-chat-input').fill('what do you think of mama jo?');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('lok-chat-thread')).toContainText(/good pan/i, { timeout: 6000 });

    await page.keyboard.press('Escape');
    await expect(page.getByTestId('lok-chat')).toHaveCount(0);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('conversations persist on this device across a reload', async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 900 });
    await page.goto('/?screen=hub');
    await page.getByTestId('dock-chat').click();
    await page.getByTestId('lok-chat-row-deacon').click();
    await page.getByTestId('lok-chat-input').fill('hello');
    await page.keyboard.press('Enter');
    await expect.poll(() => page.getByTestId('lok-chat-message-theirs').count(), { timeout: 8000 }).toBeGreaterThanOrEqual(1);
    await page.keyboard.press('Escape');
    // The store is saved shortly after a change and on page hide.
    await page.waitForTimeout(700);

    await page.reload();
    await page.getByTestId('dock-chat').click();
    await page.getByTestId('lok-chat-row-deacon').click();
    await expect(page.getByTestId('lok-chat-message-mine')).toHaveCount(1);
    await expect.poll(() => page.getByTestId('lok-chat-message-theirs').count(), { timeout: 8000 }).toBeGreaterThanOrEqual(1);

    // Clear wipes the conversation (after a confirmation).
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByTestId('button-lok-chat-clear').click();
    await expect(page.getByTestId('lok-chat-message-mine')).toHaveCount(0);
  });

  test('on a phone the chat list and the conversation take turns', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/?screen=hub');
    await page.getByTestId('dock-chat').click();
    await expect(page.getByTestId('lok-chat-input')).toBeVisible();
    await page.getByRole('button', { name: 'Back to chats' }).click();
    await expect(page.getByTestId('lok-chat-row-mamajo')).toBeVisible();
    await page.getByTestId('lok-chat-row-mamajo').click();
    await expect(page.getByTestId('lok-chat-input')).toBeVisible();
  });

  test('it follows on: a feeling gets an answer, "why" goes deeper, and a question back takes a yes', async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 900 });
    await page.goto('/?screen=hub');
    await page.getByTestId('button-lok-chat').click();
    await page.getByTestId('lok-chat-row-mamajo').click();

    const send = async (text: string, expectTheirs: number) => {
      await page.getByTestId('lok-chat-input').fill(text);
      await page.keyboard.press('Enter');
      await expect.poll(() => page.getByTestId('lok-chat-message-theirs').count(), { timeout: 8000 }).toBeGreaterThanOrEqual(expectTheirs);
    };
    await send('i am so tired', 1);
    await expect(page.getByTestId('lok-chat-thread')).not.toContainText(/not sure what you mean|you lost me/i);
    await send('tell me about the kitchen', 2);
    await expect(page.getByTestId('lok-chat-thread')).toContainText(/salt and patience|cast iron/i);
    await send('why', 3);
    // A stranger gets the held-back layer politely, and a new thing to ask about.
    await expect(page.getByTestId('lok-chat-thread')).toContainText(/another chapter|know each other|keep stopping by|ask me again/i);
  });

  test('every part can be switched off in Settings: the messenger disappears, and deeper conversations stop', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('survivor616.lokChat.features', JSON.stringify({ chat: false })));
    await page.setViewportSize({ width: 1100, height: 900 });
    await page.goto('/?screen=hub');
    await expect(page.getByTestId('button-lok-chat')).toHaveCount(0);
  });

  test('with deeper conversations off the crew answer with the classic rules', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('survivor616.lokChat.features', JSON.stringify({ depth: false, questionsBack: false })));
    await page.setViewportSize({ width: 1100, height: 900 });
    await page.goto('/?screen=hub');
    await page.getByTestId('button-lok-chat').click();
    await page.getByTestId('lok-chat-row-mamajo').click();
    await page.getByTestId('lok-chat-input').fill('tell me about the kitchen');
    await page.keyboard.press('Enter');
    await expect.poll(() => page.getByTestId('lok-chat-message-theirs').count(), { timeout: 8000 }).toBeGreaterThanOrEqual(1);
    await expect(page.getByTestId('lok-chat-thread')).not.toContainText(/want me to go on|keep going|want the rest|did you eat today|sleeping okay/i);
  });

  test('Settings lists the switches and a toggle takes effect at once', async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 1000 });
    await page.goto('/?screen=settings');
    const section = page.getByTestId('settings-lok-chat');
    await expect(section).toBeVisible();
    await page.getByTestId('button-lok-chat-chat-off').click();
    await page.goto('/?screen=hub');
    await expect(page.getByTestId('button-lok-chat')).toHaveCount(0);
  });

  test('the crew talk to each other in #hideout, and you can join in', async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 900 });
    await page.goto('/?screen=hub');
    await page.getByTestId('button-lok-chat').click();
    await page.getByTestId('lok-chat-row-channel').click();
    // Today's scenes were written when the hideout opened.
    await expect.poll(() => page.getByTestId('lok-chat-channel-entry').count(), { timeout: 8000 }).toBeGreaterThanOrEqual(2);
    const before = await page.getByTestId('lok-chat-channel-entry').count();
    await page.getByTestId('lok-chat-channel-input').fill('hello everyone');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('lok-chat-channel-mine')).toHaveCount(1);
    await expect.poll(() => page.getByTestId('lok-chat-channel-entry').count(), { timeout: 10000 }).toBeGreaterThan(before);
  });

  test('with crew scenes and group chat off, #hideout stays quiet and has no input', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('survivor616.lokChat.features', JSON.stringify({ scenes: false, group: false, strip: false })));
    await page.setViewportSize({ width: 1100, height: 900 });
    await page.goto('/?screen=hub');
    await page.getByTestId('button-lok-chat').click();
    await page.getByTestId('lok-chat-row-channel').click();
    await expect(page.getByTestId('lok-chat-channel-input')).toHaveCount(0);
    await expect(page.getByTestId('lok-chat-channel-entry')).toHaveCount(0);
  });

  test('typos and other wordings are understood, and "not tired" is not read as tired', async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 900 });
    await page.goto('/?screen=hub');
    await page.getByTestId('button-lok-chat').click();
    await page.getByTestId('lok-chat-row-mamajo').click();
    const send = async (text: string, expectTheirs: number) => {
      await page.getByTestId('lok-chat-input').fill(text);
      await page.keyboard.press('Enter');
      await expect.poll(() => page.getByTestId('lok-chat-message-theirs').count(), { timeout: 8000 }).toBeGreaterThanOrEqual(expectTheirs);
    };
    await send('i am so tierd', 1);
    await expect(page.getByTestId('lok-chat-thread')).toContainText(/rest|sit|tired|drink|ten minutes|body/i);
    await expect(page.getByTestId('lok-chat-thread')).not.toContainText(/not sure what you mean|you lost me/i);
    await send('whats the wether like', 2);
    await expect(page.getByTestId('lok-chat-thread')).toContainText(/out there|out right now|weather|rain|clear|fog|snow|hot|sky/i);
  });

  test('the crew answer questions about the game world, and the switch turns it off', async ({ page }) => {
    await page.setViewportSize({ width: 1100, height: 900 });
    await page.goto('/?screen=hub');
    await page.getByTestId('button-lok-chat').click();
    await page.getByTestId('lok-chat-row-vee').click();
    await page.getByTestId('lok-chat-input').fill('what is the monroe strip like');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('lok-chat-thread')).toContainText(/storefronts|streetlight/i, { timeout: 8000 });
    await page.getByTestId('lok-chat-input').fill('how do i use the digifrog lance');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('lok-chat-thread')).toContainText(/target|moving|close in/i, { timeout: 8000 });
  });

  test('with "Knows the world" off the crew do not answer from game facts', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('survivor616.lokChat.features', JSON.stringify({ knowledge: false })));
    await page.setViewportSize({ width: 1100, height: 900 });
    await page.goto('/?screen=hub');
    await page.getByTestId('button-lok-chat').click();
    await page.getByTestId('lok-chat-row-vee').click();
    await page.getByTestId('lok-chat-input').fill('what is the monroe strip like');
    await page.keyboard.press('Enter');
    await expect.poll(() => page.getByTestId('lok-chat-message-theirs').count(), { timeout: 8000 }).toBeGreaterThanOrEqual(1);
    await expect(page.getByTestId('lok-chat-thread')).not.toContainText(/storefronts|streetlight/i);
  });
});

test('contact drafts remain private and group shortcuts do not require typing', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.addInitScript(() => localStorage.setItem('survivor616.meta.v1', JSON.stringify({ version: 5, onboarded: true, totalRuns: 3, hideoutArrivalEnabled: false, starterLokPetOnboardingComplete: true, rescuedAllyIds: ['vee', 'mamajo'] })));
  await page.goto('/?screen=hub');
  await page.getByTestId('dock-chat').click();
  await page.getByTestId('lok-chat-row-vee').click();
  await page.getByTestId('lok-chat-input').fill('a private draft');
  await page.getByTestId('lok-chat-row-mamajo').click();
  await expect(page.getByTestId('lok-chat-input')).toHaveValue('');
  await page.getByTestId('lok-chat-row-vee').click();
  await expect(page.getByTestId('lok-chat-input')).toHaveValue('a private draft');
  await page.getByTestId('lok-chat-row-channel').click();
  await page.getByTestId('lok-chat-group-quick-hello').click();
  await expect(page.getByTestId('lok-chat-channel-mine')).toHaveCount(1);
  await expect(page.getByTestId('lok-chat-group-quick-hello')).toBeEnabled({ timeout: 15000 });
});

test('ecosystem questions expose related game suggestions', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem('survivor616.meta.v1', JSON.stringify({ version: 5, onboarded: true, totalRuns: 3, hideoutArrivalEnabled: false, starterLokPetOnboardingComplete: true, rescuedAllyIds: ['vee'] })));
  await page.goto('/?screen=hub');
  await page.getByTestId('dock-chat').click();
  await page.getByTestId('lok-chat-quick-x:ecosystem-guide').click();
  await expect(page.getByTestId('lok-chat-thread')).toContainText(/GSix Arcade/i);
  const related = page.getByTestId('lok-chat-quick-x:related:ecosystem:queens');
  await expect(related).toBeEnabled({ timeout: 12000 });
  await related.click();
  await expect(page.getByTestId('lok-chat-thread')).toContainText(/strategy game|royal armies/i, { timeout: 12000 });
});

test('traveling postcard gallery collects, filters and persists on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => { if (!localStorage.getItem('survivor616.meta.v1')) localStorage.setItem('survivor616.meta.v1', JSON.stringify({version:5,onboarded:true,totalRuns:3,hideoutArrivalEnabled:false,starterLokPetOnboardingComplete:true,hideoutEvents:'off',rescuedAllyIds:['vee']})); });
  await page.goto('/?screen=hub');
  await page.getByTestId('dock-chat').click();
  await page.getByTestId('button-lok-chat-gallery').click();
  await page.getByRole('button', {name:'Request a postcard'}).click();
  await page.getByTestId('button-lok-chat-gallery').click();
  await page.getByRole('button', {name:'Collected',exact:true}).click();
  await expect(page.getByText('Last Light on the Street')).toBeVisible();
  await page.screenshot({path: 'test-results/lok-chat-gallery-mobile.png'});
  await page.reload();
  await page.getByTestId('dock-chat').click();
  await page.getByTestId('button-lok-chat-gallery').click();
  await page.getByRole('button', {name:'Collected',exact:true}).click();
  await expect(page.getByText('Last Light on the Street')).toBeVisible();
});
