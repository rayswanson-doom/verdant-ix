import { test, expect, type Page } from '@playwright/test';
import { skipIntro } from './helpers';

/** Start a run, skip the intro, seed a few items through the debug hook, open the Bag. */
async function openBag(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByTestId('menu-new-game').click();
  await expect(page.locator('#hud')).toHaveClass(/on/);
  await skipIntro(page);
  await page.waitForFunction(() => (window as unknown as { __verdant?: unknown }).__verdant);
  await page.evaluate(() => {
    const v = (window as unknown as { __verdant: { engine: { ex: { inventory: string[]; phase: string; warmth: number }; locked: boolean }; director: unknown; hud: unknown } }).__verdant;
    v.engine.ex.phase = 'free';
    v.engine.ex.inventory.push('duct_tape', 'umbrella', 'salvaged_blade', 'ration');
  });
  await page.getByTestId('act-bag').click();
  await expect(page.getByTestId('bag-grid')).toBeVisible();
}

test('bag lists categorised items and shows details after Analyze', async ({ page }) => {
  await openBag(page);
  await expect(page.getByTestId('item-umbrella')).toBeVisible();
  await page.getByTestId('tab-weapon').click();
  await expect(page.getByTestId('item-salvaged_blade')).toBeVisible();
  await expect(page.getByTestId('item-umbrella')).toHaveCount(0);
  await page.getByTestId('tab-all').click();
  await page.getByTestId('item-umbrella').click();
  await page.getByTestId('bag-analyze').click();
  await expect(page.getByTestId('bag-detail')).toContainText('RAECHAL');
  await expect(page.getByTestId('bag-detail')).not.toContainText('Not analysed yet');
});

test('equip / unequip a blade from the Bag', async ({ page }) => {
  await openBag(page);
  await page.getByTestId('item-salvaged_blade').click();
  await page.getByTestId('bag-equip').click();
  await expect(page.getByTestId('slot-weapon')).toContainText('SB');
  await page.getByTestId('slot-weapon').click();
  await expect(page.getByTestId('slot-weapon')).not.toContainText('SB');
});

test('combine by tap: Duct Tape + Umbrella = Rain Shield', async ({ page }) => {
  await openBag(page);
  await page.getByTestId('item-umbrella').click();
  await page.getByTestId('bag-combine').click();
  await page.getByTestId('item-duct_tape').click();
  await expect(page.getByTestId('bag-msg')).toContainText('Rain Shield');
  await expect(page.getByTestId('item-rain_shield')).toBeVisible();
  await expect(page.getByTestId('item-umbrella')).toHaveCount(0);
});

test('combine by drag: drop one tile onto another', async ({ page }) => {
  await openBag(page);
  const a = await page.getByTestId('item-duct_tape').boundingBox();
  const b = await page.getByTestId('item-umbrella').boundingBox();
  if (!a || !b) throw new Error('tiles not laid out');
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByTestId('item-rain_shield')).toBeVisible();
});

test('inventory persists in a save slot', async ({ page }) => {
  await openBag(page);
  await page.getByTestId('bag-combine').click(); // no-op toggle, keeps UI state exercised
  await page.keyboard.press('Escape');
  await page.getByTestId('hud-pause').click();
  await page.getByTestId('menu-save').click();
  await page.getByTestId('slot-2-save').click();
  const raw = await page.evaluate(() => localStorage.getItem('verdant-ix:save:2'));
  expect(raw).toContain('salvaged_blade');
});
