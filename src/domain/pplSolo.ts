import type { Flight, Minutes, PreviousExperience } from './types';

/**
 * FCL.210.A(a) wants the instruction "in aeroplanes or TMGs". Every class here is one of those except OTHER,
 * which also holds anything that is not an aeroplane class rating, so none of it is counted.
 */
export const countsForPpl = (f: Flight): boolean => f.aircraftClass !== 'OTHER';

/**
 * Solo time on one flight: "flight time during which a student pilot is the sole occupant of an aircraft"
 * (FCL.010). The logbook holds no list of occupants, so it is read from the pilot function: PIC time with no
 * instructor on board. That rules out DUAL, and also SPIC, which FCL.010 defines as acting as PIC "on a flight
 * with an instructor" who only observes, and PICUS, where the supervising captain is on board.
 */
export function soloMinutesOf(f: Flight): Minutes {
  if (!countsForPpl(f) || f.isSpic || f.isPicus || f.dualMin > 0 || f.instMin > 0 || f.copiMin > 0) return 0;
  return Math.min(f.picMin, f.totalMin);
}

/** Solo time within a carry-in record: its PIC time less the supervised PIC time, which is logged as PIC too. */
export const soloMinutesOfExperience = (e: PreviousExperience): Minutes => Math.max(0, e.picMin - e.spicMin - e.picusMin - e.instMin);
