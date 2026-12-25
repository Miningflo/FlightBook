import { expect, test } from '@playwright/test';
import { freshMaster } from './helpers';

test('a landing date picked before the times is shown', async ({ page }) => {
  await freshMaster(page);
  await page.goto('#/new');
  await page.fill('#f-date', '2026-03-05');
  await page.fill('#f-arrdate', '2026-03-07');
  await expect(page.locator('#f-arrdate')).toHaveValue('2026-03-07');
});

test('a landing date can be typed on a keyboard', async ({ page }) => {
  await freshMaster(page);
  await page.goto('#/new');
  await page.fill('#f-date', '2026-03-01');
  await page.fill('#f-dep', '10:00');
  await page.fill('#f-arr', '11:00');
  await page.focus('#f-arrdate');
  // 3 March reads the same whether the field takes the day or the month first; the leading zeros are the hard part
  await page.keyboard.type('03032026');
  await expect(page.locator('#f-arrdate')).toHaveValue('2026-03-03');
  await expect(page.locator('.total-box .big')).toHaveText('49:00');
});

test('retyping the take-off year with a hand-set landing date does not freeze the form', async ({ page }) => {
  await freshMaster(page);
  // the freeze needs night time to be worked out, so both airports have to be known
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open('flightbook'); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
    });
    const tx = db.transaction('airports', 'readwrite');
    [['EBAW', 51.189, 4.46], ['EBOS', 51.199, 2.862]].forEach(([icao, lat, lon]) => tx.objectStore('airports').put({ icao, name: String(icao), lat, lon }));
    await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); });
    db.close();
  });
  await page.goto('#/new');
  await page.fill('#f-date', '2026-03-05');
  await page.fill('#f-dep', '10:00');
  await page.fill('#f-arr', '11:00');
  await page.fill('#f-arrdate', '2026-03-07');
  await page.fill('#f-from', 'EBAW');
  await page.fill('#f-to', 'EBOS');
  await page.focus('#f-date');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight'); // on to the year
  for (const digit of '2026') {
    await page.keyboard.type(digit);
    await page.waitForTimeout(100); // give each half-typed year the chance to be calculated
  }
  await expect(page.locator('#f-date')).toHaveValue('2026-03-05', { timeout: 3000 });
  await expect(page.locator('.total-box .big')).toHaveText('49:00', { timeout: 3000 });
});
