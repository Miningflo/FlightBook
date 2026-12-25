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

test('three solo legs in a row are found as a cross-country, with the airports measured', async ({ page }) => {
  await freshMaster(page);
  // straight into the database, as the app would have stored them: no need to fill the flight form three times
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open('flightbook'); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
    });
    const leg = (i: number, dep: string, arr: string) => {
      const t = Date.parse('2026-11-10T08:00:00Z') + i * 3_600_000;
      return {
        id: `leg-${i}`, createdAt: 1, updatedAt: 1, date: '2026-11-10', depPlace: dep, depTimeUtc: t, arrPlace: arr, arrTimeUtc: t + 3_000_000,
        aircraftId: 'a', registration: 'OO-ABC', aircraftMake: 'Cessna', aircraftModel: '172', aircraftVariant: '', aircraftClass: 'SEP_LAND',
        spSeMin: 50, spMeMin: 0, mpMin: 0, totalMin: 50, picNameId: 'p', takeoffsDay: 1, takeoffsNight: 0, landingsDay: 1, landingsNight: 0,
        nightMin: 0, ifrMin: 0, picMin: 50, copiMin: 0, dualMin: 0, instMin: 0, isPicus: false, isSpic: false, remarks: '', attachmentIds: [], overrides: {},
      };
    };
    const tx = db.transaction(['flights', 'airports'], 'readwrite');
    [leg(0, 'EBAW', 'EBLG'), leg(1, 'EBLG', 'EBOS'), leg(2, 'EBOS', 'EBAW')].forEach((f) => tx.objectStore('flights').put(f));
    [['EBAW', 51.189, 4.46], ['EBLG', 50.637, 5.443], ['EBOS', 51.199, 2.862]].forEach(([icao, lat, lon]) => tx.objectStore('airports').put({ icao, name: String(icao), lat, lon }));
    await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); });
    db.close();
  });
  await page.reload();
  await page.goto('#/currency');
  const ppl = card(page, 'PPL(A) training');
  await expect(ppl.locator('.progress-row', { hasText: 'Supervised solo' })).toContainText('2:30 / 10:00');
  await expect(ppl.locator('.progress-row', { hasText: 'Solo cross-country' })).toContainText('02:30 / 05:00');
  await expect(ppl).toContainText('Possible: EBAW → EBLG → EBOS → EBAW on');
  await expect(ppl).toContainText('First solo: ');
});
