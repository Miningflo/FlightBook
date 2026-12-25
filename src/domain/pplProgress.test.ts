import { describe, expect, it } from 'vitest';
import { pplProgress, showPplProgress } from './pplProgress';
import { flight } from './testFactories';
import { DEFAULT_RULES } from './rules';
import type { FstdSession, PreviousExperience } from './types';

const sim = (min: number): FstdSession => ({ id: 's', createdAt: 1, updatedAt: 1, date: '2026-01-01', fstdType: 'FNPT II', totalMin: min, remarks: '' });
const carry = (o: Partial<PreviousExperience>): PreviousExperience => ({
  id: 'e', createdAt: 1, updatedAt: 1, source: 'paper', note: '', periodFrom: null, periodTo: '2026-01-01',
  totalMin: 0, spSeMin: 0, spMeMin: 0, mpMin: 0, picMin: 0, copiMin: 0, dualMin: 0, instMin: 0, picusMin: 0, spicMin: 0,
  nightMin: 0, ifrMin: 0, takeoffsDay: 0, takeoffsNight: 0, landingsDay: 0, landingsNight: 0, fstdMin: 0, byClass: {}, ...o,
});
const none = { flights: [], fstd: [], experience: [] };

describe('PPL(A) hours', () => {
  it('rule figures are 45 h total, 5 h simulator, 25 h dual, 10 h solo', () => {
    expect([DEFAULT_RULES.ppl.totalMin, DEFAULT_RULES.ppl.fstdMaxMin, DEFAULT_RULES.ppl.dualMin, DEFAULT_RULES.ppl.soloMin]).toEqual([2700, 300, 1500, 600]);
  });
  it('an empty logbook has nothing', () => {
    const p = pplProgress(none);
    expect([p.dual.have, p.solo.have, p.total.have]).toEqual([0, 0, 0]);
    expect(p.hoursMet).toBe(false);
  });
  it('dual comes from DUAL time, solo from PIC time flown without an instructor', () => {
    const p = pplProgress({ ...none, flights: [
      flight('2026-03-01', { totalMin: 90, picMin: 0, dualMin: 90 }),
      flight('2026-03-02', { totalMin: 45, picMin: 45 }),
    ] });
    expect([p.dual.have, p.solo.have, p.total.have]).toEqual([90, 45, 135]);
  });
  it('SPIC and PICUS are not solo: someone else is on board (FCL.010)', () => {
    const p = pplProgress({ ...none, flights: [flight('2026-03-01', { isSpic: true }), flight('2026-03-02', { isPicus: true })] });
    expect([p.solo.have, p.total.have]).toEqual([0, 0]);
  });
  it('a flight with any dual time is not solo, and its dual time counts once', () => {
    const p = pplProgress({ ...none, flights: [flight('2026-03-01', { totalMin: 60, picMin: 60, dualMin: 20 })] });
    expect([p.dual.have, p.solo.have, p.total.have]).toEqual([20, 0, 20]);
  });
  it('flights of class Other count for nothing: they need not be in an aeroplane or TMG', () => {
    const p = pplProgress({ ...none, flights: [
      flight('2026-03-01', { aircraftClass: 'OTHER', totalMin: 600, picMin: 600 }),
      flight('2026-03-02', { aircraftClass: 'OTHER', totalMin: 600, picMin: 0, dualMin: 600 }),
      flight('2026-03-03', { aircraftClass: 'TMG', totalMin: 60, picMin: 60 }),
    ] });
    expect([p.dual.have, p.solo.have, p.crossCountry.have, p.total.have]).toEqual([0, 60, 60, 60]);
  });
  it('simulator time counts only up to the limit', () => {
    const p = pplProgress({ ...none, fstd: [sim(240), sim(180)] });
    expect(p.fstd).toEqual({ logged: 420, counted: 300, max: 300 });
    expect(p.total.have).toBe(300);
  });
  it('carry-in records count: dual, unsupervised PIC and simulator hours', () => {
    const p = pplProgress({ ...none, experience: [carry({ dualMin: 600, picMin: 150, spicMin: 30, fstdMin: 60 })] });
    expect([p.dual.have, p.solo.have, p.fstd.counted, p.total.have]).toEqual([600, 120, 60, 780]);
  });
  it('is met only when dual, solo and total all are', () => {
    const base = { ...none, experience: [carry({ dualMin: 1500, picMin: 600 })] };
    expect(pplProgress(base).hoursMet).toBe(false); // 35 h in total
    expect(pplProgress({ ...base, fstd: [sim(300)] }).total.have).toBe(2400);
    const dual = flight('2026-03-01', { totalMin: 300, picMin: 0, dualMin: 300 });
    // the 45, 25 and 10 hours are there, but no solo cross-country is
    expect(pplProgress({ ...base, flights: [dual], fstd: [sim(300)] }).hoursMet).toBe(false);
    const away = flight('2026-03-02', { totalMin: 300, picMin: 300, depPlace: 'EBAW', arrPlace: 'EBOS' });
    expect(pplProgress({ ...base, flights: [dual, away], fstd: [sim(300)] }).hoursMet).toBe(true);
    // 45 h in total but too little solo
    expect(pplProgress({ ...none, experience: [carry({ dualMin: 2700 })] }).hoursMet).toBe(false);
  });
});

describe('who sees the PPL card', () => {
  it('students: no SEP (land) expiry yet', () => {
    expect(showPplProgress({})).toBe(true);
    expect(showPplProgress({ sepLandExpiry: null })).toBe(true);
    expect(showPplProgress({ sepLandExpiry: '2028-05-31' })).toBe(false);
  });
});
