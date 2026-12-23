import { test, expect, type Page } from '@playwright/test';
import { skipIntro } from './helpers';

const SAVE_KEY = 'verdant-ix:save:1';

async function startGame(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByTestId('menu-new-game').click();
  await expect(page.locator('#hud')).toHaveClass(/on/);
  await skipIntro(page);
}

async function openMenu(page: Page): Promise<void> {
  await page.getByTestId('hud-pause').click();
  await expect(page.getByTestId('menu-save')).toBeVisible();
}

test('start menu exposes every entry', async ({ page }) => {
  await page.goto('/');
  for (const id of ['menu-new-game', 'menu-save', 'menu-load', 'menu-settings', 'menu-controls', 'menu-credits', 'menu-exit']) {
    await expect(page.getByTestId(id)).toBeVisible();
  }
  await expect(page.getByTestId('menu-save')).toBeDisabled(); // nothing to save before a game starts
});

test('new game, save, overwrite with confirm, load round trip', async ({ page }) => {
  await startGame(page);
  await openMenu(page);
  await page.getByTestId('menu-save').click();
  await page.getByTestId('slot-1-save').click();
  await expect(page.getByTestId('menu-message')).toContainText('Saved');
  await page.getByTestId('slot-1-save').click(); // now occupied → confirm
  await page.getByTestId('confirm-yes').click();
  await page.getByTestId('menu-back').click();
  await page.getByTestId('menu-load').click();
  await page.getByTestId('slot-1-load').click();
  await expect(page.locator('#hud')).toHaveClass(/on/);
});

test('corrupt primary recovers from backup', async ({ page }) => {
  await startGame(page);
  await openMenu(page);
  await page.getByTestId('menu-save').click();
  await page.getByTestId('slot-1-save').click();
  await page.getByTestId('slot-1-save').click();
  await page.getByTestId('confirm-yes').click(); // second write creates the backup
  await page.evaluate((k) => localStorage.setItem(k, '{broken'), SAVE_KEY);
  await page.reload();
  await page.getByTestId('menu-load').click();
  await expect(page.getByTestId('slot-1-status')).toContainText('Recovered');
  await page.getByTestId('slot-1-load').click();
  await expect(page.locator('#hud')).toHaveClass(/on/);
});

test('delete slot requires confirmation', async ({ page }) => {
  await startGame(page);
  await openMenu(page);
  await page.getByTestId('menu-save').click();
  await page.getByTestId('slot-2-save').click();
  await page.getByTestId('slot-2-delete').click();
  await page.getByTestId('confirm-no').click();
  await expect(page.getByTestId('slot-2-status')).not.toContainText('Empty');
  await page.getByTestId('slot-2-delete').click();
  await page.getByTestId('confirm-yes').click();
  await expect(page.getByTestId('slot-2-status')).toContainText('Empty');
});

test('settings persist across reload', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('menu-settings').click();
  await page.getByTestId('set-crtIntensity').fill('0.8');
  await page.reload();
  await page.getByTestId('menu-settings').click();
  await expect(page.getByTestId('set-crtIntensity')).toHaveValue('0.8');
});
