import { expect, type Page } from '@playwright/test';

/** The opening cinematic plays on New Game; Skip hands control to the player. */
export async function skipIntro(page: Page): Promise<void> {
  await page.getByTestId('skip').click();
  await expect(page.getByTestId('skip')).toBeHidden({ timeout: 15000 });
}
