import { expect, test } from '@playwright/test';
import { card, freshMaster, withDemoLogbook } from './helpers';

test('a student without an SEP (land) expiry date sees the PPL(A) hours, an empty logbook at zero', async ({ page }) => {
  await freshMaster(page);
  await page.goto('#/currency');
  const ppl = card(page, 'PPL(A) training');
  await expect(ppl).toBeVisible();
  await expect(ppl.locator('.progress-row', { hasText: 'Flight instruction in total' })).toContainText('0:00 / 45:00');
  await expect(ppl.locator('.progress-row', { hasText: 'Dual instruction' })).toContainText('0:00 / 25:00');
  await expect(ppl.locator('.progress-row', { hasText: 'Supervised solo' })).toContainText('0:00 / 10:00');
  await expect(ppl).toContainText('In progress');
  await expect(ppl).toContainText('Unverified rule'); // the October 2026 text could not be read
});

test('a pilot whose logbook has an SEP (land) expiry date does not see it', async ({ page }) => {
  await withDemoLogbook(page);
  await page.goto('#/currency');
  await expect(page.getByRole('heading', { name: 'SEP (land) class rating' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'PPL(A) training' })).toHaveCount(0);
});
