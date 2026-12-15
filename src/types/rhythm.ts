export type RhythmMode = 'rhythm_tap' | 'rhythm_echo' | 'rhythm_pulse' | 'rhythm_poly';
export type RhythmLevel = 1 | 2 | 3 | 4 | 5;
export type TimeSignatureId =
  | '4/4'
  | '3/4'
  | '2/4'
  | '2/2'
  | '3/8'
  | '6/8'
  | '9/8'
  | '12/8'
  | '5/4'
  | '5/8'
  | '7/8'
  | '7/4';
export type RhythmStrictness = 'relaxed' | 'standard' | 'studio'; // ±65ms, ±40ms, ±22ms
export type PulseSubdivision =
  | 'whole'
  | 'half'
  | 'quarter'
  | 'eighth'
  | 'triplet'
  | 'sixteenth'
  | 'quintuplet'
  | 'sextuplet'
  | 'septuplet'
  | 'offbeat'
  | 'upbeat'
  | 'dotted_eighth'
  | 'swing';
export type PolyrhythmRatioId =
  | '3:2'
  | '2:3'
  | '4:3'
  | '3:4'
  | '5:2'
  | '2:5'
  | '5:3'
  | '3:5'
  | '5:4'
  | '4:5'
  | '6:5'
  | '5:6'
  | '7:2'
  | '2:7'
  | '7:3'
  | '3:7'
  | '7:4'
  | '4:7';
export type RhythmFocusId =
  | 'all'
  | 'core'
  | 'eighths'
  | 'dotted'
  | 'syncopation'
  | 'sixteenths'
  | 'triplets'
  | 'quintuplets'
  | 'sextuplets'
  | 'thirtyseconds';

export interface TimeSignatureSpec {
  id: TimeSignatureId;
  numerator: number;
  denominator: 2 | 4 | 8;
  /** Number of quarter-note beats per bar (e.g. 4/4 -> 4, 6/8 -> 3, 7/8 -> 3.5) */
  barBeats: number;
  /** Primary pulse grouping in quarter-note beats (e.g. 6/8 -> 1.5, 4/4 -> 1, 2/2 -> 2) */
  pulseBeats: number;
  /** Accent beat offsets within 1 bar (in quarter-note beats) */
  pulseOffsets: number[];
  label: string;
}

export interface RhythmEvent {
  id: string;
  /** Offset from start of pattern in quarter-note beats (0 .. totalBeats) */
  beatOffset: number;
  /** Written duration in quarter-note beats (e.g. 4=whole, 2=half, 1=quarter, 0.5=eighth, 0.25=16th, 0.125=32nd, 1/3=triplet eighth, 0.2=quintuplet, 1/6=sextuplet) */
  durationBeats: number;
  isRest: boolean;
  /** True if tied from previous sounding note (no new attack expected!) */
  isTiedContinuation?: boolean;
  /** True if tied forward into the next event */
  tiesForward?: boolean;
  tuplet?: 3 | 5 | 6;
  beamGroup?: number;
  accent?: boolean;
}

export interface RhythmPattern {
  id: string;
  level: RhythmLevel;
  timeSignature: TimeSignatureId;
  focus?: RhythmFocusId;
  bars: number;
  totalBeats: number;
  events: RhythmEvent[];
}

export interface GradedOnset {
  eventId: string;
  expectedBeatOffset: number;
  expectedMs: number;
  actualMs: number | null;
  /** Signed ms error: negative = early (rushing), positive = late (dragging) */
  offsetMs: number | null;
  status: 'perfect' | 'early' | 'late' | 'missed';
}

export interface RhythmGradeResult {
  onsets: GradedOnset[];
  extraTapsMs: number[];
  accuracyPct: number;
  hitCount: number;
  totalExpected: number;
  meanAbsErrorMs: number | null;
  /** Negative = rushing, positive = dragging */
  meanSignedBiasMs: number | null;
  spreadSdMs: number | null;
}

export interface RhythmSessionRecord {
  id: string;
  mode: RhythmMode;
  level: RhythmLevel;
  timeSignature: TimeSignatureId;
  bpm: number;
  localDate: string;
  startedAtIso: string;
  completedAtIso: string;
  totalExpected: number;
  hitCount: number;
  accuracyPct: number;
  meanAbsErrorMs: number | null;
  meanSignedBiasMs: number | null;
  spreadSdMs: number | null;
  /** Optional mode metadata (e.g. polyrhythm ratio "3:2", or pulse gap "2on/2off", reentryErrorMs) */
  detail?: string;
}
