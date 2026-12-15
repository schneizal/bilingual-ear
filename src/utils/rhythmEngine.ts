import {
  GradedOnset,
  PolyrhythmRatioId,
  RhythmEvent,
  RhythmFocusId,
  RhythmGradeResult,
  RhythmLevel,
  RhythmPattern,
  RhythmStrictness,
  TimeSignatureId,
  TimeSignatureSpec,
} from '../types/rhythm';

export const TIME_SIGNATURES: Record<TimeSignatureId, TimeSignatureSpec> = {
  '4/4': {
    id: '4/4',
    numerator: 4,
    denominator: 4,
    barBeats: 4,
    pulseBeats: 1,
    pulseOffsets: [0, 1, 2, 3],
    label: '4/4 Common',
  },
  '3/4': {
    id: '3/4',
    numerator: 3,
    denominator: 4,
    barBeats: 3,
    pulseBeats: 1,
    pulseOffsets: [0, 1, 2],
    label: '3/4 Waltz',
  },
  '2/4': {
    id: '2/4',
    numerator: 2,
    denominator: 4,
    barBeats: 2,
    pulseBeats: 1,
    pulseOffsets: [0, 1],
    label: '2/4 March',
  },
  '2/2': {
    id: '2/2',
    numerator: 2,
    denominator: 2,
    barBeats: 4,
    pulseBeats: 2,
    pulseOffsets: [0, 2],
    label: '2/2 Cut Time',
  },
  '3/8': {
    id: '3/8',
    numerator: 3,
    denominator: 8,
    barBeats: 1.5,
    pulseBeats: 1.5,
    pulseOffsets: [0],
    label: '3/8 Fast Compound',
  },
  '6/8': {
    id: '6/8',
    numerator: 6,
    denominator: 8,
    barBeats: 3,
    pulseBeats: 1.5,
    pulseOffsets: [0, 1.5],
    label: '6/8 Compound Duple',
  },
  '9/8': {
    id: '9/8',
    numerator: 9,
    denominator: 8,
    barBeats: 4.5,
    pulseBeats: 1.5,
    pulseOffsets: [0, 1.5, 3],
    label: '9/8 Compound Triple',
  },
  '12/8': {
    id: '12/8',
    numerator: 12,
    denominator: 8,
    barBeats: 6,
    pulseBeats: 1.5,
    pulseOffsets: [0, 1.5, 3, 4.5],
    label: '12/8 Compound Quadruple',
  },
  '5/4': {
    id: '5/4',
    numerator: 5,
    denominator: 4,
    barBeats: 5,
    pulseBeats: 1,
    pulseOffsets: [0, 1, 2, 3, 4],
    label: '5/4 Odd (3+2)',
  },
  '5/8': {
    id: '5/8',
    numerator: 5,
    denominator: 8,
    barBeats: 2.5,
    pulseBeats: 1,
    pulseOffsets: [0, 1],
    label: '5/8 Asymmetric (2+3)',
  },
  '7/8': {
    id: '7/8',
    numerator: 7,
    denominator: 8,
    barBeats: 3.5,
    pulseBeats: 1,
    pulseOffsets: [0, 1, 2],
    label: '7/8 Asymmetric (2+2+3)',
  },
  '7/4': {
    id: '7/4',
    numerator: 7,
    denominator: 4,
    barBeats: 7,
    pulseBeats: 1,
    pulseOffsets: [0, 1, 2, 3, 4, 5, 6],
    label: '7/4 Odd (4+3)',
  },
};

export const STRICTNESS_TOLERANCE_MS: Record<RhythmStrictness, number> = {
  relaxed: 65,
  standard: 40,
  studio: 22,
};

export const POLYRHYTHM_RATIOS: Record<
  PolyrhythmRatioId,
  { id: PolyrhythmRatioId; right: number; left: number; label: string }
> = {
  '3:2': { id: '3:2', right: 3, left: 2, label: '3 against 2' },
  '2:3': { id: '2:3', right: 2, left: 3, label: '2 against 3' },
  '4:3': { id: '4:3', right: 4, left: 3, label: '4 against 3' },
  '3:4': { id: '3:4', right: 3, left: 4, label: '3 against 4' },
  '5:2': { id: '5:2', right: 5, left: 2, label: '5 against 2' },
  '2:5': { id: '2:5', right: 2, left: 5, label: '2 against 5' },
  '5:3': { id: '5:3', right: 5, left: 3, label: '5 against 3' },
  '3:5': { id: '3:5', right: 3, left: 5, label: '3 against 5' },
  '5:4': { id: '5:4', right: 5, left: 4, label: '5 against 4' },
  '4:5': { id: '4:5', right: 4, left: 5, label: '4 against 5' },
  '6:5': { id: '6:5', right: 6, left: 5, label: '6 against 5' },
  '5:6': { id: '5:6', right: 5, left: 6, label: '5 against 6' },
  '7:2': { id: '7:2', right: 7, left: 2, label: '7 against 2' },
  '2:7': { id: '2:7', right: 2, left: 7, label: '2 against 7' },
  '7:3': { id: '7:3', right: 7, left: 3, label: '7 against 3' },
  '3:7': { id: '3:7', right: 3, left: 7, label: '3 against 7' },
  '7:4': { id: '7:4', right: 7, left: 4, label: '7 against 4' },
  '4:7': { id: '4:7', right: 4, left: 7, label: '4 against 7' },
};

export const CANONICAL_POLYRHYTHM_PAIRS: ReadonlyArray<{
  primary: PolyrhythmRatioId;
  mirrored: PolyrhythmRatioId;
}> = [
  { primary: '3:2', mirrored: '2:3' },
  { primary: '4:3', mirrored: '3:4' },
  { primary: '5:2', mirrored: '2:5' },
  { primary: '5:3', mirrored: '3:5' },
  { primary: '5:4', mirrored: '4:5' },
  { primary: '6:5', mirrored: '5:6' },
  { primary: '7:2', mirrored: '2:7' },
  { primary: '7:3', mirrored: '3:7' },
  { primary: '7:4', mirrored: '4:7' },
];

export function swapPolyrhythmRatio(ratio: PolyrhythmRatioId): PolyrhythmRatioId {
  for (const pair of CANONICAL_POLYRHYTHM_PAIRS) {
    if (pair.primary === ratio) return pair.mirrored;
    if (pair.mirrored === ratio) return pair.primary;
  }
  return '3:2';
}

export const RHYTHM_LEVEL_LABELS: Record<RhythmLevel, string> = {
  1: 'Core Pulse',
  2: 'Eighths & Dots',
  3: 'Syncopation',
  4: '16ths & Triplets',
  5: 'Tuplets & Odd',
};

export const RHYTHM_FOCUS_LABELS: Record<RhythmFocusId, string> = {
  all: 'Level Mix',
  core: 'Whole / Half / Qtr',
  eighths: 'Eighths',
  dotted: 'Dotted & Ties',
  syncopation: 'Syncopation',
  sixteenths: '16ths',
  triplets: 'Triplets',
  quintuplets: 'Quintuplets (5)',
  sextuplets: 'Sextuplets (6)',
  thirtyseconds: '32nd Bursts',
};

interface CellToken {
  dur: number;
  isRest?: boolean;
  tuplet?: 3 | 5 | 6;
  accent?: boolean;
  tiesForward?: boolean;
  isTiedContinuation?: boolean;
}

interface BeatCell {
  beats: number;
  tokens: CellToken[];
}

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

// ============================================================================
// CURATED BEAT-CELL LIBRARIES (1-BEAT, 2-BEAT, 3/4-BEAT, AND 1.5-BEAT COMPOUND)
// ============================================================================

const CELLS_1BEAT_L1: readonly BeatCell[] = [
  { beats: 1, tokens: [{ dur: 1, accent: true }] },
  { beats: 1, tokens: [{ dur: 1 }] },
  { beats: 1, tokens: [{ dur: 1 }] },
  { beats: 1, tokens: [{ dur: 1, isRest: true }] },
];

const CELLS_2BEAT_L1: readonly BeatCell[] = [
  { beats: 2, tokens: [{ dur: 2 }] },
  { beats: 2, tokens: [{ dur: 1 }, { dur: 1 }] },
  { beats: 2, tokens: [{ dur: 2, isRest: true }] },
];

const CELLS_3BEAT_CORE: readonly BeatCell[] = [
  { beats: 3, tokens: [{ dur: 3 }] },
  { beats: 3, tokens: [{ dur: 2 }, { dur: 1 }] },
  { beats: 3, tokens: [{ dur: 1 }, { dur: 2 }] },
];

const CELLS_4BEAT_CORE: readonly BeatCell[] = [
  { beats: 4, tokens: [{ dur: 4 }] },
  { beats: 4, tokens: [{ dur: 3 }, { dur: 1 }] },
  { beats: 4, tokens: [{ dur: 2 }, { dur: 2 }] },
];

const CELLS_1BEAT_L2: readonly BeatCell[] = [
  { beats: 1, tokens: [{ dur: 0.5 }, { dur: 0.5 }] },
  { beats: 1, tokens: [{ dur: 0.5 }, { dur: 0.5 }] },
  { beats: 1, tokens: [{ dur: 1 }] },
  { beats: 1, tokens: [{ dur: 0.5, isRest: true }, { dur: 0.5 }] },
  { beats: 1, tokens: [{ dur: 0.5 }, { dur: 0.5, isRest: true }] },
  { beats: 1, tokens: [{ dur: 1, isRest: true }] },
];

const CELLS_2BEAT_L2: readonly BeatCell[] = [
  { beats: 2, tokens: [{ dur: 1.5 }, { dur: 0.5 }] },
  { beats: 2, tokens: [{ dur: 2 }] },
  { beats: 2, tokens: [{ dur: 0.5 }, { dur: 0.5 }, { dur: 1 }] },
];

const CELLS_1BEAT_L3: readonly BeatCell[] = [
  { beats: 1, tokens: [{ dur: 0.5, isRest: true }, { dur: 0.5, accent: true }] },
  { beats: 1, tokens: [{ dur: 0.75 }, { dur: 0.25 }] },
  { beats: 1, tokens: [{ dur: 0.25 }, { dur: 0.75 }] },
  { beats: 1, tokens: [{ dur: 0.5 }, { dur: 0.5 }] },
  { beats: 1, tokens: [{ dur: 1 }] },
];

const CELLS_2BEAT_L3: readonly BeatCell[] = [
  { beats: 2, tokens: [{ dur: 0.5 }, { dur: 1, accent: true }, { dur: 0.5 }] },
  {
    beats: 2,
    tokens: [
      { dur: 0.5 },
      { dur: 0.5, tiesForward: true },
      { dur: 0.5, isTiedContinuation: true },
      { dur: 0.5 },
    ],
  },
  { beats: 2, tokens: [{ dur: 1.5 }, { dur: 0.5 }] },
];

const CELLS_1BEAT_L4: readonly BeatCell[] = [
  { beats: 1, tokens: [{ dur: 0.25 }, { dur: 0.25 }, { dur: 0.25 }, { dur: 0.25 }] },
  { beats: 1, tokens: [{ dur: 0.5 }, { dur: 0.25 }, { dur: 0.25 }] },
  { beats: 1, tokens: [{ dur: 0.25 }, { dur: 0.25 }, { dur: 0.5 }] },
  { beats: 1, tokens: [{ dur: 0.25 }, { dur: 0.5 }, { dur: 0.25 }] },
  {
    beats: 1,
    tokens: [
      { dur: 1 / 3, tuplet: 3 },
      { dur: 1 / 3, tuplet: 3 },
      { dur: 1 / 3, tuplet: 3 },
    ],
  },
  { beats: 1, tokens: [{ dur: 0.5 }, { dur: 0.5 }] },
  { beats: 1, tokens: [{ dur: 0.75 }, { dur: 0.25 }] },
];

const CELLS_1BEAT_L5: readonly BeatCell[] = [
  { beats: 1, tokens: [{ dur: 0.25, isRest: true }, { dur: 0.25 }, { dur: 0.25 }, { dur: 0.25 }] },
  { beats: 1, tokens: [{ dur: 0.25 }, { dur: 0.25, isRest: true }, { dur: 0.5 }] },
  { beats: 1, tokens: [{ dur: 0.25 }, { dur: 0.5, accent: true }, { dur: 0.25 }] },
  {
    beats: 1,
    tokens: [
      { dur: 1 / 3, tuplet: 3 },
      { dur: 1 / 3, tuplet: 3 },
      { dur: 1 / 3, tuplet: 3 },
    ],
  },
  {
    beats: 1,
    tokens: [
      { dur: 0.2, tuplet: 5 },
      { dur: 0.2, tuplet: 5 },
      { dur: 0.2, tuplet: 5 },
      { dur: 0.2, tuplet: 5 },
      { dur: 0.2, tuplet: 5 },
    ],
  },
  {
    beats: 1,
    tokens: [
      { dur: 1 / 6, tuplet: 6 },
      { dur: 1 / 6, tuplet: 6 },
      { dur: 1 / 6, tuplet: 6 },
      { dur: 1 / 6, tuplet: 6 },
      { dur: 1 / 6, tuplet: 6 },
      { dur: 1 / 6, tuplet: 6 },
    ],
  },
  { beats: 1, tokens: [{ dur: 0.75 }, { dur: 0.25 }] },
  { beats: 1, tokens: [{ dur: 0.5, isRest: true }, { dur: 0.25 }, { dur: 0.25 }] },
  { beats: 1, tokens: [{ dur: 0.25 }, { dur: 0.25 }, { dur: 0.25 }, { dur: 0.25 }] },
];

// Dedicated Rhythmic-Interval Focus Libraries
const CELLS_1BEAT_DOTTED: readonly BeatCell[] = [
  { beats: 1, tokens: [{ dur: 0.75 }, { dur: 0.25 }] },
  { beats: 1, tokens: [{ dur: 0.75 }, { dur: 0.25 }] },
  { beats: 1, tokens: [{ dur: 0.25 }, { dur: 0.75 }] },
  { beats: 1, tokens: [{ dur: 1 }] },
];

const CELLS_2BEAT_DOTTED: readonly BeatCell[] = [
  { beats: 2, tokens: [{ dur: 1.5 }, { dur: 0.5 }] },
  { beats: 2, tokens: [{ dur: 1.5 }, { dur: 0.5 }] },
  { beats: 2, tokens: [{ dur: 0.5 }, { dur: 1.5 }] },
];

const CELLS_1BEAT_SYNCOPATION: readonly BeatCell[] = [
  { beats: 1, tokens: [{ dur: 0.5, isRest: true }, { dur: 0.5, accent: true }] },
  { beats: 1, tokens: [{ dur: 0.25 }, { dur: 0.5, accent: true }, { dur: 0.25 }] },
  { beats: 1, tokens: [{ dur: 0.25, isRest: true }, { dur: 0.5, accent: true }, { dur: 0.25 }] },
  { beats: 1, tokens: [{ dur: 0.5 }, { dur: 0.5 }] },
];

const CELLS_1BEAT_SIXTEENTHS: readonly BeatCell[] = [
  { beats: 1, tokens: [{ dur: 0.25 }, { dur: 0.25 }, { dur: 0.25 }, { dur: 0.25 }] },
  { beats: 1, tokens: [{ dur: 0.5 }, { dur: 0.25 }, { dur: 0.25 }] },
  { beats: 1, tokens: [{ dur: 0.25 }, { dur: 0.25 }, { dur: 0.5 }] },
  { beats: 1, tokens: [{ dur: 0.25 }, { dur: 0.5 }, { dur: 0.25 }] },
  { beats: 1, tokens: [{ dur: 0.25, isRest: true }, { dur: 0.25 }, { dur: 0.25 }, { dur: 0.25 }] },
  { beats: 1, tokens: [{ dur: 0.25 }, { dur: 0.25, isRest: true }, { dur: 0.5 }] },
  { beats: 1, tokens: [{ dur: 0.5, isRest: true }, { dur: 0.25 }, { dur: 0.25 }] },
];

const CELLS_1BEAT_TRIPLETS: readonly BeatCell[] = [
  {
    beats: 1,
    tokens: [
      { dur: 1 / 3, tuplet: 3 },
      { dur: 1 / 3, tuplet: 3 },
      { dur: 1 / 3, tuplet: 3 },
    ],
  },
  {
    beats: 1,
    tokens: [
      { dur: 1 / 3, tuplet: 3 },
      { dur: 1 / 3, isRest: true, tuplet: 3 },
      { dur: 1 / 3, tuplet: 3 },
    ],
  },
  {
    beats: 1,
    tokens: [
      { dur: 2 / 3, tuplet: 3 },
      { dur: 1 / 3, tuplet: 3 },
    ],
  },
  { beats: 1, tokens: [{ dur: 1 }] },
];

const CELLS_2BEAT_TRIPLETS: readonly BeatCell[] = [
  // Quarter-note triplets (3 evenly spaced hits across 2 beats)
  {
    beats: 2,
    tokens: [
      { dur: 2 / 3, tuplet: 3, accent: true },
      { dur: 2 / 3, tuplet: 3 },
      { dur: 2 / 3, tuplet: 3 },
    ],
  },
  {
    beats: 2,
    tokens: [
      { dur: 1 / 3, tuplet: 3 },
      { dur: 1 / 3, tuplet: 3 },
      { dur: 1 / 3, tuplet: 3 },
      { dur: 1 },
    ],
  },
];

const CELLS_1BEAT_QUINTUPLETS: readonly BeatCell[] = [
  {
    beats: 1,
    tokens: [
      { dur: 0.2, tuplet: 5, accent: true },
      { dur: 0.2, tuplet: 5 },
      { dur: 0.2, tuplet: 5 },
      { dur: 0.2, tuplet: 5 },
      { dur: 0.2, tuplet: 5 },
    ],
  },
  {
    beats: 1,
    tokens: [
      { dur: 0.2, tuplet: 5, accent: true },
      { dur: 0.2, tuplet: 5 },
      { dur: 0.2, tuplet: 5 },
      { dur: 0.2, tuplet: 5 },
      { dur: 0.2, tuplet: 5 },
    ],
  },
  { beats: 1, tokens: [{ dur: 1 }] },
  { beats: 1, tokens: [{ dur: 0.5 }, { dur: 0.5 }] },
];

const CELLS_1BEAT_SEXTUPLETS: readonly BeatCell[] = [
  {
    beats: 1,
    tokens: [
      { dur: 1 / 6, tuplet: 6, accent: true },
      { dur: 1 / 6, tuplet: 6 },
      { dur: 1 / 6, tuplet: 6 },
      { dur: 1 / 6, tuplet: 6 },
      { dur: 1 / 6, tuplet: 6 },
      { dur: 1 / 6, tuplet: 6 },
    ],
  },
  {
    beats: 1,
    tokens: [
      { dur: 1 / 6, tuplet: 6, accent: true },
      { dur: 1 / 6, tuplet: 6 },
      { dur: 1 / 6, tuplet: 6 },
      { dur: 1 / 6, tuplet: 6, accent: true },
      { dur: 1 / 6, tuplet: 6 },
      { dur: 1 / 6, tuplet: 6 },
    ],
  },
  { beats: 1, tokens: [{ dur: 1 }] },
  { beats: 1, tokens: [{ dur: 0.5 }, { dur: 0.5 }] },
];

const CELLS_1BEAT_THIRTYSECONDS: readonly BeatCell[] = [
  {
    beats: 1,
    tokens: [{ dur: 0.5 }, { dur: 0.125 }, { dur: 0.125 }, { dur: 0.125 }, { dur: 0.125 }],
  },
  {
    beats: 1,
    tokens: [{ dur: 0.125 }, { dur: 0.125 }, { dur: 0.125 }, { dur: 0.125 }, { dur: 0.5 }],
  },
  {
    beats: 1,
    tokens: [
      { dur: 0.25 },
      { dur: 0.25 },
      { dur: 0.125 },
      { dur: 0.125 },
      { dur: 0.125 },
      { dur: 0.125 },
    ],
  },
  { beats: 1, tokens: [{ dur: 0.5 }, { dur: 0.5 }] },
  { beats: 1, tokens: [{ dur: 1 }] },
];

// Compound 1.5-beat pulse cells (for 3/8, 6/8, 9/8, 12/8 and the 3-eighth tail of 5/8, 7/8)
const CELLS_COMPOUND_L1: readonly BeatCell[] = [
  { beats: 1.5, tokens: [{ dur: 1.5 }] },
  { beats: 1.5, tokens: [{ dur: 1.5 }] },
  { beats: 1.5, tokens: [{ dur: 1.5, isRest: true }] },
];

const CELLS_COMPOUND_L2: readonly BeatCell[] = [
  { beats: 1.5, tokens: [{ dur: 0.5 }, { dur: 0.5 }, { dur: 0.5 }] },
  { beats: 1.5, tokens: [{ dur: 1 }, { dur: 0.5 }] },
  { beats: 1.5, tokens: [{ dur: 0.5 }, { dur: 1 }] },
  { beats: 1.5, tokens: [{ dur: 1.5 }] },
];

const CELLS_COMPOUND_L3: readonly BeatCell[] = [
  { beats: 1.5, tokens: [{ dur: 0.5 }, { dur: 0.5, isRest: true }, { dur: 0.5 }] },
  { beats: 1.5, tokens: [{ dur: 0.5, isRest: true }, { dur: 0.5 }, { dur: 0.5 }] },
  { beats: 1.5, tokens: [{ dur: 0.75 }, { dur: 0.25 }, { dur: 0.5 }] },
  { beats: 1.5, tokens: [{ dur: 1 }, { dur: 0.5 }] },
  { beats: 1.5, tokens: [{ dur: 0.5 }, { dur: 0.5 }, { dur: 0.5 }] },
];

const CELLS_COMPOUND_L4: readonly BeatCell[] = [
  { beats: 1.5, tokens: [{ dur: 0.25 }, { dur: 0.25 }, { dur: 0.5 }, { dur: 0.5 }] },
  { beats: 1.5, tokens: [{ dur: 0.5 }, { dur: 0.25 }, { dur: 0.25 }, { dur: 0.5 }] },
  { beats: 1.5, tokens: [{ dur: 0.5 }, { dur: 0.5 }, { dur: 0.25 }, { dur: 0.25 }] },
  { beats: 1.5, tokens: [{ dur: 0.75 }, { dur: 0.25 }, { dur: 0.5 }] },
  { beats: 1.5, tokens: [{ dur: 0.5 }, { dur: 0.5 }, { dur: 0.5 }] },
];

const CELLS_COMPOUND_L5: readonly BeatCell[] = [
  {
    beats: 1.5,
    tokens: [{ dur: 0.25 }, { dur: 0.25 }, { dur: 0.25 }, { dur: 0.25 }, { dur: 0.5 }],
  },
  {
    beats: 1.5,
    tokens: [{ dur: 0.5, isRest: true }, { dur: 0.25 }, { dur: 0.25 }, { dur: 0.5 }],
  },
  {
    beats: 1.5,
    tokens: [{ dur: 0.25 }, { dur: 0.25 }, { dur: 0.5 }, { dur: 0.5, isRest: true }],
  },
  {
    beats: 1.5,
    tokens: [
      { dur: 0.25 },
      { dur: 0.25 },
      { dur: 0.25 },
      { dur: 0.25 },
      { dur: 0.25 },
      { dur: 0.25 },
    ],
  },
  { beats: 1.5, tokens: [{ dur: 0.75 }, { dur: 0.25 }, { dur: 0.5 }] },
  { beats: 1.5, tokens: [{ dur: 0.5 }, { dur: 0.25 }, { dur: 0.25 }, { dur: 0.5 }] },
];

const CELLS_COMPOUND_QUINTUPLETS: readonly BeatCell[] = [
  {
    beats: 1.5,
    tokens: [
      { dur: 0.3, tuplet: 5, accent: true },
      { dur: 0.3, tuplet: 5 },
      { dur: 0.3, tuplet: 5 },
      { dur: 0.3, tuplet: 5 },
      { dur: 0.3, tuplet: 5 },
    ],
  },
  { beats: 1.5, tokens: [{ dur: 0.5 }, { dur: 0.5 }, { dur: 0.5 }] },
  { beats: 1.5, tokens: [{ dur: 1.5 }] },
];

const CELLS_COMPOUND_THIRTYSECONDS: readonly BeatCell[] = [
  {
    beats: 1.5,
    tokens: [
      { dur: 0.5 },
      { dur: 0.125 },
      { dur: 0.125 },
      { dur: 0.125 },
      { dur: 0.125 },
      { dur: 0.5 },
    ],
  },
  {
    beats: 1.5,
    tokens: [
      { dur: 0.5 },
      { dur: 0.5 },
      { dur: 0.125 },
      { dur: 0.125 },
      { dur: 0.125 },
      { dur: 0.125 },
    ],
  },
  { beats: 1.5, tokens: [{ dur: 0.5 }, { dur: 0.5 }, { dur: 0.5 }] },
];

function get1BeatLibrary(level: RhythmLevel, focus: RhythmFocusId): readonly BeatCell[] {
  if (focus !== 'all') {
    switch (focus) {
      case 'core':
        return CELLS_1BEAT_L1;
      case 'eighths':
        return CELLS_1BEAT_L2;
      case 'dotted':
        return CELLS_1BEAT_DOTTED;
      case 'syncopation':
        return CELLS_1BEAT_SYNCOPATION;
      case 'sixteenths':
        return CELLS_1BEAT_SIXTEENTHS;
      case 'triplets':
        return CELLS_1BEAT_TRIPLETS;
      case 'quintuplets':
        return CELLS_1BEAT_QUINTUPLETS;
      case 'sextuplets':
        return CELLS_1BEAT_SEXTUPLETS;
      case 'thirtyseconds':
        return CELLS_1BEAT_THIRTYSECONDS;
    }
  }
  switch (level) {
    case 1:
      return CELLS_1BEAT_L1;
    case 2:
      return CELLS_1BEAT_L2;
    case 3:
      return CELLS_1BEAT_L3;
    case 4:
      return CELLS_1BEAT_L4;
    case 5:
      return CELLS_1BEAT_L5;
  }
}

function get2BeatLibrary(level: RhythmLevel, focus: RhythmFocusId): readonly BeatCell[] {
  if (focus !== 'all') {
    switch (focus) {
      case 'core':
        return CELLS_2BEAT_L1;
      case 'eighths':
        return CELLS_2BEAT_L2;
      case 'dotted':
        return CELLS_2BEAT_DOTTED;
      case 'syncopation':
        return CELLS_2BEAT_L3;
      case 'triplets':
        return CELLS_2BEAT_TRIPLETS;
      default:
        return CELLS_2BEAT_L2;
    }
  }
  switch (level) {
    case 1:
      return CELLS_2BEAT_L1;
    case 2:
      return CELLS_2BEAT_L2;
    case 3:
    case 4:
    case 5:
      return CELLS_2BEAT_L3;
  }
}

function getCompoundLibrary(level: RhythmLevel, focus: RhythmFocusId): readonly BeatCell[] {
  if (focus !== 'all') {
    switch (focus) {
      case 'core':
        return CELLS_COMPOUND_L1;
      case 'eighths':
        return CELLS_COMPOUND_L2;
      case 'dotted':
      case 'syncopation':
        return CELLS_COMPOUND_L3;
      case 'sixteenths':
      case 'sextuplets':
        return CELLS_COMPOUND_L5;
      case 'triplets':
        return CELLS_COMPOUND_L2;
      case 'quintuplets':
        return CELLS_COMPOUND_QUINTUPLETS;
      case 'thirtyseconds':
        return CELLS_COMPOUND_THIRTYSECONDS;
    }
  }
  switch (level) {
    case 1:
      return CELLS_COMPOUND_L1;
    case 2:
      return CELLS_COMPOUND_L2;
    case 3:
      return CELLS_COMPOUND_L3;
    case 4:
      return CELLS_COMPOUND_L4;
    case 5:
      return CELLS_COMPOUND_L5;
  }
}

function buildBarCells(
  level: RhythmLevel,
  ts: TimeSignatureId,
  focus: RhythmFocusId
): BeatCell[] {
  const libComp = getCompoundLibrary(level, focus);
  const lib1 = get1BeatLibrary(level, focus);
  const lib2 = get2BeatLibrary(level, focus);

  if (ts === '3/8') return [pick(libComp)];
  if (ts === '6/8') return [pick(libComp), pick(libComp)];
  if (ts === '9/8') return [pick(libComp), pick(libComp), pick(libComp)];
  if (ts === '12/8') return [pick(libComp), pick(libComp), pick(libComp), pick(libComp)];
  if (ts === '5/8') return [pick(lib1), pick(libComp)];
  if (ts === '7/8') return [pick(lib1), pick(lib1), pick(libComp)];

  const barBeats = TIME_SIGNATURES[ts].barBeats;
  const cells: BeatCell[] = [];
  let remaining = barBeats;

  while (remaining > 0.001) {
    // Allow whole / dotted-half cells in Core focus or L1
    if (
      (focus === 'core' || (focus === 'all' && level === 1)) &&
      remaining >= 4 &&
      Math.random() < 0.25
    ) {
      const cell = pick(CELLS_4BEAT_CORE);
      cells.push(cell);
      remaining -= cell.beats;
      continue;
    }
    if (
      (focus === 'core' || focus === 'dotted') &&
      remaining >= 3 &&
      Math.random() < 0.28
    ) {
      const cell = pick(CELLS_3BEAT_CORE);
      cells.push(cell);
      remaining -= cell.beats;
      continue;
    }

    const allowTwoBeat =
      remaining >= 2 &&
      (focus === 'core' ||
        focus === 'dotted' ||
        focus === 'syncopation' ||
        focus === 'triplets' ||
        (focus === 'all' && level <= 3)) &&
      Math.random() <
        (focus === 'dotted' || focus === 'syncopation' || focus === 'triplets'
          ? 0.42
          : level === 3
            ? 0.38
            : 0.25);

    if (allowTwoBeat) {
      const cell = pick(lib2);
      cells.push(cell);
      remaining -= cell.beats;
    } else {
      const cell = pick(lib1);
      cells.push(cell);
      remaining -= cell.beats;
    }
  }
  return cells;
}

export function generateRhythmPattern(
  level: RhythmLevel,
  timeSignature: TimeSignatureId,
  bars?: number,
  focus: RhythmFocusId = 'all'
): RhythmPattern {
  const defaultBars =
    timeSignature === '2/4' ||
    timeSignature === '3/4' ||
    timeSignature === '3/8' ||
    timeSignature === '5/8' ||
    (timeSignature === '6/8' && level === 1)
      ? 2
      : 1;
  const barCount = Math.max(1, Math.min(2, bars ?? defaultBars));
  const spec = TIME_SIGNATURES[timeSignature];
  const totalBeats = Math.round(spec.barBeats * barCount * 10000) / 10000;

  // Retry up to 12 times to guarantee >= 4 sounding attacks (or >= 3 in 1-bar 3/8)
  const minAttacks = totalBeats <= 2 ? 3 : 4;
  for (let attempt = 0; attempt < 12; attempt++) {
    const allCells: BeatCell[] = [];
    for (let b = 0; b < barCount; b++) {
      allCells.push(...buildBarCells(level, timeSignature, focus));
    }

    const events: RhythmEvent[] = [];
    let cursor = 0;
    let beamCounter = 1;
    let evtCounter = 1;

    for (const cell of allCells) {
      const cellStart = cursor;
      const cellEvents: RhythmEvent[] = [];

      for (const tok of cell.tokens) {
        // Quarter-note triplets (dur=2/3) are NOT beamed; only durations <= 0.55 are beamed
        const isBeamable = !tok.isRest && tok.dur <= 0.55;
        const ev: RhythmEvent = {
          id: `re_${evtCounter++}`,
          beatOffset: Math.round(cursor * 10000) / 10000,
          durationBeats: tok.dur,
          isRest: Boolean(tok.isRest),
          ...(tok.tuplet ? { tuplet: tok.tuplet } : {}),
          ...(tok.accent || (cellStart === 0 && tok === cell.tokens[0] && !tok.isRest)
            ? { accent: true }
            : {}),
          ...(tok.tiesForward ? { tiesForward: true } : {}),
          ...(tok.isTiedContinuation ? { isTiedContinuation: true } : {}),
          ...(isBeamable ? { beamGroup: beamCounter } : {}),
        };
        cellEvents.push(ev);
        cursor += tok.dur;
      }

      // Only keep beamGroup if >= 2 contiguous beamable notes share it
      let run: RhythmEvent[] = [];
      const flushRun = () => {
        if (run.length < 2) {
          for (const r of run) delete r.beamGroup;
        } else {
          const gid = beamCounter++;
          for (const r of run) r.beamGroup = gid;
        }
        run = [];
      };
      for (const ev of cellEvents) {
        if (ev.beamGroup !== undefined && !ev.isRest) {
          run.push(ev);
        } else {
          flushRun();
        }
      }
      flushRun();

      events.push(...cellEvents);
    }

    // Optional cross-beat tie in syncopation/dotted focus or L3/L5
    if (
      (focus === 'syncopation' ||
        focus === 'dotted' ||
        (focus === 'all' && (level === 3 || level === 5))) &&
      events.length >= 4 &&
      Math.random() < 0.35
    ) {
      for (let i = 0; i < events.length - 1; i++) {
        const a = events[i];
        const b = events[i + 1];
        if (
          !a.isRest &&
          !b.isRest &&
          !a.isTiedContinuation &&
          !a.tiesForward &&
          !b.tiesForward &&
          a.tuplet === undefined &&
          b.tuplet === undefined &&
          a.durationBeats <= 0.5 &&
          b.durationBeats <= 0.5 &&
          Math.floor(a.beatOffset + 1e-4) !== Math.floor(b.beatOffset + 1e-4)
        ) {
          a.tiesForward = true;
          b.isTiedContinuation = true;
          break;
        }
      }
    }

    const attackCount = events.filter((e) => !e.isRest && !e.isTiedContinuation).length;
    if (attackCount >= minAttacks || attempt === 11) {
      if (attackCount < minAttacks) {
        for (const ev of events) {
          if (ev.isRest) {
            ev.isRest = false;
            if (events.filter((e) => !e.isRest && !e.isTiedContinuation).length >= minAttacks) {
              break;
            }
          }
        }
      }
      while (events.filter((e) => !e.isRest && !e.isTiedContinuation).length < minAttacks) {
        const tiedIdx = events.findIndex((e) => !e.isRest && e.isTiedContinuation);
        if (tiedIdx !== -1) {
          delete events[tiedIdx].isTiedContinuation;
          if (tiedIdx > 0) delete events[tiedIdx - 1].tiesForward;
          continue;
        }
        const longIdx = events.findIndex(
          (e) => !e.isRest && !e.isTiedContinuation && e.durationBeats >= 0.75
        );
        if (longIdx === -1) break;
        const orig = events[longIdx];
        const firstDur = orig.durationBeats >= 2 ? 1 : orig.durationBeats >= 1 ? 0.5 : 0.25;
        const secondDur = Math.round((orig.durationBeats - firstDur) * 10000) / 10000;
        const secondEv: RhythmEvent = {
          id: `${orig.id}_b`,
          beatOffset: Math.round((orig.beatOffset + firstDur) * 10000) / 10000,
          durationBeats: secondDur,
          isRest: false,
        };
        orig.durationBeats = firstDur;
        delete orig.tiesForward;
        events.splice(longIdx + 1, 0, secondEv);
      }
      return {
        id: `pat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        level,
        timeSignature,
        focus,
        bars: barCount,
        totalBeats,
        events,
      };
    }
  }

  return {
    id: `pat_${Date.now().toString(36)}`,
    level,
    timeSignature,
    focus,
    bars: barCount,
    totalBeats,
    events: [],
  };
}

export function getAttackOnsetsMs(
  pattern: RhythmPattern,
  bpm: number
): Array<{ eventId: string; beatOffset: number; ms: number }> {
  const msPerBeat = 60_000 / Math.max(20, bpm);
  return pattern.events
    .filter((e) => !e.isRest && !e.isTiedContinuation)
    .map((e) => ({
      eventId: e.id,
      beatOffset: e.beatOffset,
      ms: e.beatOffset * msPerBeat,
    }));
}

export function gradeRhythmPerformance(
  expected: Array<{ eventId: string; beatOffset: number; ms: number }>,
  actualTapsMs: number[],
  toleranceMs: number
): RhythmGradeResult {
  const matchWindow = Math.min(190, Math.max(toleranceMs * 2.4, 110));

  const candidates: Array<{ expIdx: number; tapIdx: number; absErr: number }> = [];
  for (let ei = 0; ei < expected.length; ei++) {
    for (let ti = 0; ti < actualTapsMs.length; ti++) {
      const absErr = Math.abs(actualTapsMs[ti] - expected[ei].ms);
      if (absErr <= matchWindow) {
        candidates.push({ expIdx: ei, tapIdx: ti, absErr });
      }
    }
  }
  candidates.sort((a, b) => a.absErr - b.absErr);

  const matchedTapForExp = new Map<number, number>();
  const usedTaps = new Set<number>();

  for (const c of candidates) {
    if (matchedTapForExp.has(c.expIdx) || usedTaps.has(c.tapIdx)) continue;
    matchedTapForExp.set(c.expIdx, c.tapIdx);
    usedTaps.add(c.tapIdx);
  }

  let hitCount = 0;
  const matchedOffsets: number[] = [];

  const onsets: GradedOnset[] = expected.map((exp, ei) => {
    const ti = matchedTapForExp.get(ei);
    if (ti === undefined) {
      return {
        eventId: exp.eventId,
        expectedBeatOffset: exp.beatOffset,
        expectedMs: Math.round(exp.ms),
        actualMs: null,
        offsetMs: null,
        status: 'missed',
      };
    }

    const actualMs = actualTapsMs[ti];
    const offsetMs = Math.round(actualMs - exp.ms);
    matchedOffsets.push(offsetMs);

    let status: GradedOnset['status'];
    if (Math.abs(offsetMs) <= toleranceMs) {
      status = 'perfect';
      hitCount += 1;
    } else if (offsetMs < 0) {
      status = 'early';
    } else {
      status = 'late';
    }

    return {
      eventId: exp.eventId,
      expectedBeatOffset: exp.beatOffset,
      expectedMs: Math.round(exp.ms),
      actualMs: Math.round(actualMs),
      offsetMs,
      status,
    };
  });

  const extraTapsMs = actualTapsMs
    .filter((_, idx) => !usedTaps.has(idx))
    .map((ms) => Math.round(ms))
    .sort((a, b) => a - b);

  const totalExpected = expected.length;
  const accuracyPct =
    totalExpected > 0 ? Math.round((hitCount / totalExpected) * 1000) / 10 : 0;

  let meanAbsErrorMs: number | null = null;
  let meanSignedBiasMs: number | null = null;
  let spreadSdMs: number | null = null;

  if (matchedOffsets.length > 0) {
    const absSum = matchedOffsets.reduce((s, v) => s + Math.abs(v), 0);
    const signedSum = matchedOffsets.reduce((s, v) => s + v, 0);
    meanAbsErrorMs = Math.round(absSum / matchedOffsets.length);
    const rawMeanSigned = signedSum / matchedOffsets.length;
    meanSignedBiasMs = Math.round(rawMeanSigned);

    if (matchedOffsets.length >= 2) {
      const variance =
        matchedOffsets.reduce((s, v) => s + (v - rawMeanSigned) ** 2, 0) /
        matchedOffsets.length;
      spreadSdMs = Math.round(Math.sqrt(variance));
    }
  }

  return {
    onsets,
    extraTapsMs,
    accuracyPct,
    hitCount,
    totalExpected,
    meanAbsErrorMs,
    meanSignedBiasMs,
    spreadSdMs,
  };
}

export function buildPolyrhythmCycle(
  ratioId: PolyrhythmRatioId,
  cycleDurationMs: number
): {
  rightMs: number[];
  leftMs: number[];
  rightNorm: number[];
  leftNorm: number[];
} {
  const spec = POLYRHYTHM_RATIOS[ratioId];
  const rightNorm = Array.from({ length: spec.right }, (_, i) => i / spec.right);
  const leftNorm = Array.from({ length: spec.left }, (_, i) => i / spec.left);
  return {
    rightMs: rightNorm.map((p) => p * cycleDurationMs),
    leftMs: leftNorm.map((p) => p * cycleDurationMs),
    rightNorm,
    leftNorm,
  };
}
