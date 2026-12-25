import type { Flight, FstdSession, Minutes, PreviousExperience } from './types';
import { DEFAULT_RULES, type PplRule } from './rules';
import { classExpiryOf } from './currency';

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
  /** All simulator time logged, and the part of it that counts towards `total`. */
  fstd: { logged: Minutes; counted: Minutes; max: Minutes };
  /** Every hours requirement above is met (the solo cross-country and the exams are not part of this). */
  hoursMet: boolean;
}

/**
 * Solo time on one flight: "flight time during which a student pilot is the sole occupant of an aircraft"
 * (FCL.010). The logbook holds no list of occupants, so it is read from the pilot function: PIC time with no
 * instructor on board. That rules out DUAL, and also SPIC, which FCL.010 defines as acting as PIC "on a flight
 * with an instructor" who only observes, and PICUS, where the supervising captain is on board.
 */
export function soloMinutesOf(f: Flight): Minutes {
  if (f.isSpic || f.isPicus || f.dualMin > 0 || f.instMin > 0 || f.copiMin > 0) return 0;
  return Math.min(f.picMin, f.totalMin);
}

/** Solo time within a carry-in record: its PIC time less the supervised PIC time, which is logged as PIC too. */
export const soloMinutesOfExperience = (e: PreviousExperience): Minutes => Math.max(0, e.picMin - e.spicMin - e.picusMin - e.instMin);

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
    fstd: { logged: fstd, counted, max: rule.fstdMaxMin },
    hoursMet: false,
  };
  out.hoursMet = out.dual.met && out.solo.met && out.total.met;
  return out;
}

/**
 * The PPL(A) card is for students: it shows until an SEP (land) expiry date is entered, which happens when
 * the class rating is on the licence. Whoever never enters one keeps seeing it.
 */
export function showPplProgress(settings: Parameters<typeof classExpiryOf>[0]): boolean {
  return classExpiryOf(settings, 'SEP_LAND') === null;
}
