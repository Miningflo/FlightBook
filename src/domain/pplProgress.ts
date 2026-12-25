import type { Flight, FstdSession, Minutes, PreviousExperience } from './types';
import { DEFAULT_RULES, type PplRule } from './rules';
import { classExpiryOf } from './currency';
import { countsForPpl, soloMinutesOf, soloMinutesOfExperience } from './pplSolo';
import { soloCrossCountryMin } from './pplCrossCountry';

export interface PplMeasure {
  /** Minutes logged towards this requirement. */
  have: Minutes;
  need: Minutes;
  met: boolean;
}

export interface PplProgress {
  dual: PplMeasure;
  solo: PplMeasure;
  /** Dual + solo + the simulator time that may be counted, against the 45 hours. */
  total: PplMeasure;
  /** Solo flights that land somewhere else, against the 5 hours; an estimate (see pplCrossCountry). */
  crossCountry: PplMeasure;
  /** All simulator time logged, and the part of it that counts towards `total`. */
  fstd: { logged: Minutes; counted: Minutes; max: Minutes };
  /** Every hours requirement above is met (the 270 km flight and the exams are not part of this). */
  hoursMet: boolean;
}

const measure = (have: Minutes, need: Minutes): PplMeasure => ({ have, need, met: have >= need });

/**
 * Hours towards the PPL(A) experience requirement (FCL.210.A(a)). Dual is DUAL time; solo is what
 * `soloMinutesOf` counts, which never includes dual time, so nothing is counted twice.
 * Carry-in records are included: they hold the hours of a paper logbook.
 */
export function pplProgress(
  input: { flights: Flight[]; fstd: FstdSession[]; experience: PreviousExperience[] },
  rule: PplRule = DEFAULT_RULES.ppl,
): PplProgress {
  let dual = 0;
  let solo = 0;
  let fstd = 0;
  for (const f of input.flights) {
    if (!countsForPpl(f)) continue;
    dual += f.dualMin;
    solo += soloMinutesOf(f);
  }
  for (const s of input.fstd) fstd += s.totalMin;
  for (const e of input.experience) {
    dual += e.dualMin;
    solo += soloMinutesOfExperience(e);
    fstd += e.fstdMin;
  }
  const counted = Math.min(fstd, rule.fstdMaxMin);
  const out: PplProgress = {
    dual: measure(dual, rule.dualMin),
    solo: measure(solo, rule.soloMin),
    total: measure(dual + solo + counted, rule.totalMin),
    crossCountry: measure(soloCrossCountryMin(input.flights), rule.soloCrossCountryMin),
    fstd: { logged: fstd, counted, max: rule.fstdMaxMin },
    hoursMet: false,
  };
  out.hoursMet = out.dual.met && out.solo.met && out.total.met && out.crossCountry.met;
  return out;
}

/**
 * The PPL(A) card is for students: it shows until an SEP (land) expiry date is entered, which happens when
 * the class rating is on the licence. Whoever never enters one keeps seeing it.
 */
export function showPplProgress(settings: Parameters<typeof classExpiryOf>[0]): boolean {
  return classExpiryOf(settings, 'SEP_LAND') === null;
}
