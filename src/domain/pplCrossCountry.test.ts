import { describe, expect, it } from 'vitest';
import { assessChain, bestCrossCountry, soloChains, soloCrossCountryMin } from './pplCrossCountry';
import { flight } from './testFactories';
import type { Flight } from './types';

// real-ish places: EBAW Antwerp, EBKT Kortrijk, EBOS Ostend, EBLG Liege, EHAM Amsterdam
const COORDS = new Map([
  ['EBAW', { lat: 51.189, lon: 4.460 }], ['EBKT', { lat: 50.819, lon: 3.208 }], ['EBOS', { lat: 51.199, lon: 2.862 }],
  ['EBLG', { lat: 50.637, lon: 5.443 }], ['EHAM', { lat: 52.309, lon: 4.764 }],
]);

let t = 0;
/** A solo leg on `date`, one hour after the last one so the order is stable. */
const leg = (date: string, dep: string, arr: string, o: Partial<Flight> = {}): Flight => {
  const dt = Date.parse(`${date}T08:00:00Z`) + (t += 3_600_000);
  return flight(date, { depPlace: dep, arrPlace: arr, depTimeUtc: dt, arrTimeUtc: dt + 3_000_000, ...o });
};

describe('solo cross-country time', () => {
  it('counts solo flights between two different aerodromes only', () => {
    expect(soloCrossCountryMin([
      leg('2026-03-01', 'EBAW', 'EBKT', { totalMin: 50 }),
      leg('2026-03-01', 'EBKT', 'EBKT', { totalMin: 40 }), // circuits: same aerodrome
      leg('2026-03-02', 'EBAW', 'EBOS', { totalMin: 60, isSpic: true }), // instructor on board: not solo
      leg('2026-03-03', 'ebos', ' EBAW ', { totalMin: 30 }), // case and spaces do not matter
      leg('2026-03-04', 'EBAW', 'EBKT', { totalMin: 30, dualMin: 30, picMin: 0 }), // dual is not solo
    ])).toBe(50 + 30);
  });
});

describe('chains of solo flights', () => {
  it('links flights that continue from where the last one landed', () => {
    const chains = soloChains([leg('2026-03-01', 'EBAW', 'EBKT'), leg('2026-03-01', 'EBKT', 'EBOS'), leg('2026-03-01', 'EBOS', 'EBAW')]);
    expect(chains).toHaveLength(1);
    expect(chains[0]!.places).toEqual(['EBAW', 'EBKT', 'EBOS', 'EBAW']);
    expect(chains[0]!.landings).toEqual(['EBKT', 'EBOS']); // landing back at the start does not count
  });
  it('a single flight is not a chain', () => {
    expect(soloChains([leg('2026-03-01', 'EBAW', 'EBKT')])).toEqual([]);
  });
  it('a flight that does not continue, or a non-solo flight in between, breaks it', () => {
    expect(soloChains([leg('2026-03-01', 'EBAW', 'EBKT'), leg('2026-03-01', 'EBOS', 'EBAW')])).toEqual([]);
    const first = leg('2026-03-01', 'EBAW', 'EBKT');
    const mid = leg('2026-03-01', 'EBKT', 'EBKT', { picMin: 0, dualMin: 60 });
    const last = leg('2026-03-01', 'EBKT', 'EBOS');
    expect(soloChains([first, mid, last])).toEqual([]);
  });
  it('orders by departure time, not by the order given', () => {
    const a = leg('2026-03-01', 'EBAW', 'EBKT'); const b = leg('2026-03-01', 'EBKT', 'EBOS');
    expect(soloChains([b, a])[0]!.places).toEqual(['EBAW', 'EBKT', 'EBOS']);
  });
});

describe('where one cross-country ends', () => {
  it('two trips on different days are not added together', () => {
    const c = soloChains([leg('2026-03-01', 'EBAW', 'EBLG'), leg('2026-03-01', 'EBLG', 'EBAW'), leg('2026-03-08', 'EBAW', 'EBKT'), leg('2026-03-08', 'EBKT', 'EBAW')]);
    expect(c.map((x) => x.places.join('-'))).toEqual(['EBAW-EBLG-EBAW', 'EBAW-EBKT-EBAW']);
  });
  it('nor two trips on one day: landing back at the start ends it', () => {
    const c = soloChains([leg('2026-03-01', 'EBAW', 'EBLG'), leg('2026-03-01', 'EBLG', 'EBAW'), leg('2026-03-01', 'EBAW', 'EBKT'), leg('2026-03-01', 'EBKT', 'EBAW')]);
    expect(c).toHaveLength(2);
    expect(bestCrossCountry(c.flatMap((x) => x.flights), COORDS)!.verdict).toBe('too-few-landings');
  });
  it('a night between two legs breaks it', () => {
    expect(soloChains([leg('2026-03-01', 'EBAW', 'EBKT'), leg('2026-03-02', 'EBKT', 'EBOS')])).toEqual([]);
  });
  it('circuits before the trip are not part of it', () => {
    const [c, ...rest] = soloChains([leg('2026-03-01', 'EBAW', 'EBAW'), leg('2026-03-01', 'EBAW', 'EBAW'), leg('2026-03-01', 'EBAW', 'EBLG'), leg('2026-03-01', 'EBLG', 'EBOS'), leg('2026-03-01', 'EBOS', 'EBAW')]);
    expect(rest).toEqual([]);
    expect(c!.places).toEqual(['EBAW', 'EBLG', 'EBOS', 'EBAW']);
    expect(assessChain(c!, COORDS).verdict).toBe('qualifies');
  });
});

describe('does a chain qualify', () => {
  const trip = (...p: string[]) => p.slice(1).map((arr, i) => leg('2026-03-01', p[i]!, arr));
  it('long enough, two other aerodromes: yes', () => {
    const [c] = soloChains(trip('EBAW', 'EBLG', 'EBOS', 'EBAW'));
    const r = assessChain(c!, COORDS);
    expect(r.verdict).toBe('qualifies');
    expect(r.distanceKm).toBeGreaterThan(270);
  });
  it('too short', () => {
    const [c] = soloChains(trip('EBAW', 'EBKT', 'EBOS'));
    const r = assessChain(c!, COORDS);
    expect(r.verdict).toBe('too-short');
    expect(r.distanceKm).toBeGreaterThan(100); expect(r.distanceKm).toBeLessThan(270);
  });
  it('one other aerodrome visited twice is one aerodrome, however far', () => {
    const [c] = soloChains(trip('EBAW', 'EBLG', 'EBAW', 'EBLG', 'EBAW', 'EBLG'));
    expect(assessChain(c!, COORDS).verdict).toBe('too-few-landings');
  });
  it('landing back at the start is not a second aerodrome', () => {
    const [c] = soloChains(trip('EBAW', 'EBLG', 'EBAW'));
    expect(assessChain(c!, COORDS).verdict).toBe('too-few-landings');
  });
  it('an airport without coordinates: the distance is unknown, and named', () => {
    const [c] = soloChains(trip('EBAW', 'EBLG', 'ELSEWHERE', 'EBAW'));
    const r = assessChain(c!, COORDS);
    expect(r.verdict).toBe('unknown-distance');
    expect(r.distanceKm).toBeNull();
    expect(r.missing).toEqual(['ELSEWHERE']);
  });
});

describe('the best candidate', () => {
  it('prefers one that qualifies over a longer one that does not, and null with nothing', () => {
    expect(bestCrossCountry([], COORDS)).toBeNull();
    const short = [leg('2026-03-01', 'EBAW', 'EBKT'), leg('2026-03-01', 'EBKT', 'EBOS')];
    const good = [leg('2026-04-01', 'EBAW', 'EBLG'), leg('2026-04-01', 'EBLG', 'EBOS'), leg('2026-04-01', 'EBOS', 'EBAW')];
    expect(bestCrossCountry([...short, ...good], COORDS)!.verdict).toBe('qualifies');
    expect(bestCrossCountry(short, COORDS)!.verdict).toBe('too-short');
  });
});
