import type { Flight, IsoDate, Minutes } from './types';
import { distanceKm, type LatLon } from './geo';
import { DEFAULT_RULES, type PplRule } from './rules';
import { soloMinutesOf } from './pplSolo';

/**
 * Solo cross-country for the PPL(A) (FCL.210.A(a)(2)). One logged flight is one take-off to one full-stop
 * landing, so a cross-country with two full-stop landings is two or more flights in a row. Nothing in the
 * logbook links them, so they are found: consecutive solo flights on one date (UTC), each leaving from where
 * the last one landed, with no other flight in between. Landing back where the first one left from ends it,
 * so that two separate trips are never added together. The regulation does not say where a cross-country
 * ends; this is the app's choice. The result is a suggestion for the student and the
 * instructor to confirm, never a verdict: the rule does not say whether the 270 km is the route flown or
 * the straight line, so the route (the sum of the legs, airport to airport) is used and `rule.todo` says so.
 */

const code = (place: string): string => place.trim().toUpperCase();

/** Solo time on flights that land somewhere other than they took off from. */
export function soloCrossCountryMin(flights: readonly Flight[]): Minutes {
  let min = 0;
  for (const f of flights) {
    const dep = code(f.depPlace); const arr = code(f.arrPlace);
    if (dep && arr && dep !== arr) min += soloMinutesOf(f);
  }
  return min;
}

export interface SoloChain {
  flights: Flight[];
  /** Where it started, then where each flight landed. */
  places: string[];
  /** The distinct aerodromes it landed at, other than the one it started from. */
  landings: string[];
  date: IsoDate;
}

/** Runs of at least two consecutive solo flights of one day that continue from where the last one landed. */
export function soloChains(flights: readonly Flight[]): SoloChain[] {
  const sorted = [...flights].sort((a, b) => a.depTimeUtc - b.depTimeUtc || a.createdAt - b.createdAt);
  const chains: SoloChain[] = [];
  let run: Flight[] = [];
  const close = () => {
    if (run.length >= 2) {
      const places = [code(run[0]!.depPlace), ...run.map((f) => code(f.arrPlace))];
      chains.push({ flights: run, places, landings: [...new Set(places.slice(1))].filter((p) => p !== places[0]), date: run[0]!.date });
    }
    run = [];
  };
  for (const f of sorted) {
    const dep = code(f.depPlace); const arr = code(f.arrPlace);
    if (soloMinutesOf(f) === 0 || !dep || !arr) { close(); continue; }
    const last = run[run.length - 1];
    if (last && (code(last.arrPlace) !== dep || last.date !== f.date)) close();
    run.push(f);
    if (arr === code(run[0]!.depPlace)) close(); // back where it started
  }
  close();
  return chains;
}

export type CrossCountryVerdict = 'qualifies' | 'unknown-distance' | 'too-short' | 'too-few-landings';

export interface CrossCountryCandidate extends SoloChain {
  verdict: CrossCountryVerdict;
  /** Route length, airport to airport; null when an airport has no coordinates. */
  distanceKm: number | null;
  /** Places without coordinates (not in the airport list). */
  missing: string[];
}

export function assessChain(chain: SoloChain, coords: ReadonlyMap<string, LatLon>, rule: PplRule = DEFAULT_RULES.ppl): CrossCountryCandidate {
  const missing = [...new Set(chain.places.filter((p) => !coords.has(p)))];
  let km: number | null = null;
  if (missing.length === 0) {
    km = 0;
    for (let i = 1; i < chain.places.length; i++) km += distanceKm(coords.get(chain.places[i - 1]!)!, coords.get(chain.places[i]!)!);
  }
  const verdict: CrossCountryVerdict = chain.landings.length < 2 ? 'too-few-landings'
    : km === null ? 'unknown-distance'
      : km < rule.crossCountryKm ? 'too-short' : 'qualifies';
  return { ...chain, verdict, distanceKm: km, missing };
}

const RANK: Record<CrossCountryVerdict, number> = { qualifies: 0, 'unknown-distance': 1, 'too-short': 2, 'too-few-landings': 3 };

/** The chain closest to qualifying: one that does, else one whose distance cannot be told, else the longest. */
export function bestCrossCountry(
  flights: readonly Flight[], coords: ReadonlyMap<string, LatLon>, rule: PplRule = DEFAULT_RULES.ppl,
): CrossCountryCandidate | null {
  const all = soloChains(flights).map((c) => assessChain(c, coords, rule));
  all.sort((a, b) => RANK[a.verdict] - RANK[b.verdict] || (b.distanceKm ?? 0) - (a.distanceKm ?? 0) || b.date.localeCompare(a.date));
  return all[0] ?? null;
}
