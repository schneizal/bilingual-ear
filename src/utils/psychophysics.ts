import {
  ALL_PITCH_CLASSES,
  AcMixupStats,
  AggregatedMetrics,
  BucketMetrics,
  EnharmonicConvention,
  LabSettings,
  MAX_MIDI,
  MIN_MIDI,
  MasteryDayCheck,
  NON_PIANO_TIMBRES,
  OCTAVE_BUCKET_LABELS,
  OctaveBucket,
  PITCH_NAMES_MIXED,
  PITCH_NAMES_SHARPS,
  PitchClass,
  PitchClassMetrics,
  SessionRecord,
  SingingSessionRecord,
  TIERS,
  TIMBRES,
  TierDefinition,
  TierId,
  TierMasteryStatus,
  TimbreId,
  TrialResult,
  TrialSpec,
} from '../types/psychophysics';
import { normalizeTimbreId } from '../storage/labStore';
import { getSoundPackMeta, isPackNonPiano } from '../storage/soundPackDb';

export function getTierDefinition(tierId: TierId): TierDefinition {
  return TIERS.find((t) => t.id === tierId) ?? TIERS[0];
}

export function getPitchNames(
  convention: EnharmonicConvention = 'mixed'
): readonly string[] {
  return convention === 'sharps' ? PITCH_NAMES_SHARPS : PITCH_NAMES_MIXED;
}

export function getPitchName(
  pc: PitchClass,
  convention: EnharmonicConvention = 'mixed'
): string {
  return getPitchNames(convention)[pc];
}

export function getActivePitchClasses(settings: LabSettings): readonly PitchClass[] {
  if (settings.useCustomPitchPool && settings.customPitchClasses.length >= 2) {
    return settings.customPitchClasses;
  }
  return getTierDefinition(settings.activeTier).pitchClasses;
}

export function midiToPitchClass(midi: number): PitchClass {
  return (((midi % 12) + 12) % 12) as PitchClass;
}

export function midiToOctave(midi: number): number {
  return Math.floor(midi / 12) - 1;
}

export function midiToNoteLabel(
  midi: number,
  convention: EnharmonicConvention = 'mixed'
): string {
  const pc = midiToPitchClass(midi);
  const oct = midiToOctave(midi);
  return `${getPitchName(pc, convention)}${oct}`;
}

export function midiToOctaveBucket(midi: number): OctaveBucket {
  if (midi < 60) return 'oct3';
  if (midi < 72) return 'oct4';
  return 'oct5_6';
}

export function getTimbreLabel(timbre: TimbreId): string {
  const normalized = normalizeTimbreId(timbre);
  return getSoundPackMeta(normalized)?.label ?? normalized;
}

export function getTimbreShortLabel(timbre: TimbreId): string {
  const normalized = normalizeTimbreId(timbre);
  return getSoundPackMeta(normalized)?.shortLabel ?? normalized;
}

export function isNonPianoTimbre(timbre: TimbreId): boolean {
  const normalized = normalizeTimbreId(timbre);
  return isPackNonPiano(normalized);
}

/**
 * Resolves the effective timbre list for Block 1, Block 2, and Block 4 based on
 * Single-Instrument Mode vs. Mixed Pool, falling back to `grand_piano` if deleted.
 */
export function resolveActiveTimbrePool(
  settings: LabSettings,
  availablePackIds?: readonly string[]
): TimbreId[] {
  if (settings.timbreSelectionMode === 'single') {
    const candidate = normalizeTimbreId(settings.singleTimbreId);
    if (!availablePackIds || availablePackIds.includes(candidate)) {
      return [candidate];
    }
    return ['grand_piano'];
  }
  const pool = availablePackIds
    ? settings.enabledTimbres.filter((id) => availablePackIds.includes(id))
    : settings.enabledTimbres;
  return pool.length > 0 ? pool : ['grand_piano'];
}

export interface RtCutoffPreset {
  id: string;
  label: string;
  shortLabel: string;
  cutoffEnabled: boolean;
  cutoffMs?: number;
}

export const RT_CUTOFF_PRESETS: readonly RtCutoffPreset[] = [
  { id: 'strict_1200', label: '1.2s Strict', shortLabel: '1.2s', cutoffEnabled: true, cutoffMs: 1200 },
  { id: 'rt_1800', label: '1.8s', shortLabel: '1.8s', cutoffEnabled: true, cutoffMs: 1800 },
  { id: 'rt_2500', label: '2.5s', shortLabel: '2.5s', cutoffEnabled: true, cutoffMs: 2500 },
  { id: 'rt_3500', label: '3.5s', shortLabel: '3.5s', cutoffEnabled: true, cutoffMs: 3500 },
  { id: 'unlimited', label: 'Unlimited', shortLabel: 'Off', cutoffEnabled: false },
] as const;

export type PacingPresetId = 'relaxed' | 'standard' | 'fast';

export interface PacingPreset {
  id: PacingPresetId;
  label: string;
  shortLabel: string;
  gapHint: string;
  patch: Pick<
    LabSettings,
    | 'hitFeedbackHoldMs'
    | 'missFeedbackHoldMs'
    | 'earWipeMinMs'
    | 'earWipeMaxMs'
    | 'silentGapMinMs'
    | 'silentGapMaxMs'
    | 'stimulusDurationSec'
  >;
}

export const PACING_PRESETS: readonly PacingPreset[] = [
  {
    id: 'relaxed',
    label: 'Relaxed (~3.5s gap)',
    shortLabel: 'Relaxed',
    gapHint: '~3.5s gap',
    patch: {
      hitFeedbackHoldMs: 700,
      missFeedbackHoldMs: 1800,
      earWipeMinMs: 1800,
      earWipeMaxMs: 2300,
      silentGapMinMs: 500,
      silentGapMaxMs: 700,
      stimulusDurationSec: 1.1,
    },
  },
  {
    id: 'standard',
    label: 'Lab Standard (~2.5s gap)',
    shortLabel: 'Standard',
    gapHint: '~2.5s gap',
    patch: {
      hitFeedbackHoldMs: 500,
      missFeedbackHoldMs: 3000,
      earWipeMinMs: 1400,
      earWipeMaxMs: 1850,
      silentGapMinMs: 360,
      silentGapMaxMs: 560,
      stimulusDurationSec: 0.92,
    },
  },
  {
    id: 'fast',
    label: 'Fast (~1.6s gap)',
    shortLabel: 'Fast',
    gapHint: '~1.6s gap',
    patch: {
      hitFeedbackHoldMs: 250,
      missFeedbackHoldMs: 800,
      earWipeMinMs: 1050,
      earWipeMaxMs: 1350,
      silentGapMinMs: 200,
      silentGapMaxMs: 320,
      stimulusDurationSec: 0.72,
    },
  },
] as const;

export function getActivePacingPresetId(settings: LabSettings): PacingPresetId | null {
  for (const preset of PACING_PRESETS) {
    const p = preset.patch;
    if (
      settings.hitFeedbackHoldMs === p.hitFeedbackHoldMs &&
      settings.missFeedbackHoldMs === p.missFeedbackHoldMs &&
      settings.earWipeMinMs === p.earWipeMinMs &&
      settings.earWipeMaxMs === p.earWipeMaxMs &&
      settings.silentGapMinMs === p.silentGapMinMs &&
      settings.silentGapMaxMs === p.silentGapMaxMs
    ) {
      return preset.id;
    }
  }
  return null;
}

export function getValidMidisForPitchClass(
  pc: PitchClass,
  minMidi = MIN_MIDI,
  maxMidi = MAX_MIDI
): number[] {
  const midis: number[] = [];
  for (let m = minMidi; m <= maxMidi; m++) {
    if (midiToPitchClass(m) === pc) {
      midis.push(m);
    }
  }
  return midis;
}

export function getValidMidisForPitchClassAndBucket(
  pc: PitchClass,
  bucket: OctaveBucket,
  minMidi = MIN_MIDI,
  maxMidi = MAX_MIDI
): number[] {
  return getValidMidisForPitchClass(pc, minMidi, maxMidi).filter(
    (m) => midiToOctaveBucket(m) === bucket
  );
}

/**
 * Signed circular chromatic distance in semitones from target to guessed: [-6, +6].
 */
export function getCircularSemitoneError(
  target: PitchClass,
  guessed: PitchClass
): number {
  let diff = (guessed - target + 12) % 12;
  if (diff > 6) diff -= 12;
  return diff;
}

export function getLocalDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function dayDifferenceLocal(a: string, b: string): number {
  const da = parseLocalDate(a);
  const db = parseLocalDate(b);
  const utcA = Date.UTC(da.getFullYear(), da.getMonth(), da.getDate());
  const utcB = Date.UTC(db.getFullYear(), db.getMonth(), db.getDate());
  return Math.round((utcB - utcA) / 86_400_000);
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function pickRandomMidiForPitchClass(
  pc: PitchClass,
  avoidMidi?: number,
  minMidi = MIN_MIDI,
  maxMidi = MAX_MIDI
): { midi: number; bucket: OctaveBucket } {
  const allValid = getValidMidisForPitchClass(pc, minMidi, maxMidi);
  const pool =
    avoidMidi !== undefined && allValid.length > 1
      ? allValid.filter((m) => m !== avoidMidi)
      : allValid;
  const availableBuckets = (['oct3', 'oct4', 'oct5_6'] as OctaveBucket[]).filter(
    (b) => pool.some((m) => midiToOctaveBucket(m) === b)
  );

  if (availableBuckets.length === 0) {
    const fallback = pool[0] ?? allValid[0] ?? Math.max(minMidi, 60 + pc);
    return { midi: fallback, bucket: midiToOctaveBucket(fallback) };
  }

  const bucket = availableBuckets[Math.floor(Math.random() * availableBuckets.length)];
  const candidates = pool.filter((m) => midiToOctaveBucket(m) === bucket);
  const chosen = candidates[Math.floor(Math.random() * candidates.length)] ?? pool[0];
  return { midi: chosen, bucket };
}

function has4RunAt<T extends { pc: PitchClass }>(cells: T[], idx: number): boolean {
  const pc = cells[idx].pc;
  let run = 1;
  for (let k = idx - 1; k >= 0 && cells[k].pc === pc; k--) run++;
  for (let k = idx + 1; k < cells.length && cells[k].pc === pc; k++) run++;
  return run >= 4;
}

function swapPreservesNoNew4Run<T extends { pc: PitchClass }>(
  cells: T[],
  a: number,
  b: number
): boolean {
  [cells[a], cells[b]] = [cells[b], cells[a]];
  const bad = has4RunAt(cells, a) || has4RunAt(cells, b);
  [cells[a], cells[b]] = [cells[b], cells[a]];
  return !bad;
}

function hasAdjacentSameCellAt<
  T extends { pc: PitchClass; bucket: OctaveBucket },
>(cells: T[], idx: number): boolean {
  const cur = cells[idx];
  if (idx > 0 && cells[idx - 1].pc === cur.pc && cells[idx - 1].bucket === cur.bucket) {
    return true;
  }
  if (
    idx < cells.length - 1 &&
    cells[idx + 1].pc === cur.pc &&
    cells[idx + 1].bucket === cur.bucket
  ) {
    return true;
  }
  return false;
}

/**
 * Stratified (PitchClass × OctaveBucket × Timbre) trial generator:
 * - Balances every pitch class across Octaves 3, 4, and 5 and across enabled timbres.
 * - Allows genuine random consecutive pitch-class repeats (blocking only 4+ runs).
 * - Injects >= 2 intentional same-chroma octave jumps per block (>= 12 trials) to test Octave Equivalence.
 * - Never repeats the exact same MIDI note back-to-back.
 */
export function generateStratifiedTrialQueue(
  activePitchClasses: readonly PitchClass[],
  trialCount: number,
  options?: {
    nonPianoOnly?: boolean;
    enabledTimbres?: readonly TimbreId[];
    minMidi?: number;
    maxMidi?: number;
  }
): TrialSpec[] {
  const activePcs = [...activePitchClasses];
  const minMidi = options?.minMidi ?? MIN_MIDI;
  const maxMidi = options?.maxMidi ?? MAX_MIDI;

  const baseTimbres: TimbreId[] =
    options?.enabledTimbres && options.enabledTimbres.length > 0
      ? [...options.enabledTimbres]
      : TIMBRES.map((t) => t.id);

  const timbrePool: TimbreId[] = options?.nonPianoOnly
    ? baseTimbres.filter((t) => isNonPianoTimbre(t))
    : baseTimbres;
  const safeTimbrePool: TimbreId[] =
    timbrePool.length > 0 ? timbrePool : [...NON_PIANO_TIMBRES];

  const allBuckets: OctaveBucket[] = ['oct3', 'oct4', 'oct5_6'];
  const availableBuckets = allBuckets.filter((b) =>
    activePcs.some(
      (pc) => getValidMidisForPitchClassAndBucket(pc, b, minMidi, maxMidi).length > 0
    )
  );
  const safeBuckets = availableBuckets.length > 0 ? availableBuckets : allBuckets;

  // Build stratified (pc, bucket) matrix
  const baseCells: Array<{ pc: PitchClass; bucket: OctaveBucket }> = [];
  for (const pc of activePcs) {
    for (const bucket of safeBuckets) {
      baseCells.push({ pc, bucket });
    }
  }

  const pairedPool: Array<{ pc: PitchClass; bucket: OctaveBucket }> = [];
  while (pairedPool.length < trialCount) {
    pairedPool.push(...shuffleArray(baseCells));
  }
  const cells = shuffleArray(pairedPool.slice(0, trialCount)).map((c) => ({
    ...c,
    timbre: safeTimbrePool[0],
  }));

  // Assign timbres balanced per pitch class
  const pcTimbreQueues = new Map<PitchClass, TimbreId[]>();
  for (const pc of activePcs) {
    pcTimbreQueues.set(pc, shuffleArray(safeTimbrePool));
  }
  for (const cell of cells) {
    let q = pcTimbreQueues.get(cell.pc)!;
    if (q.length === 0) {
      q = shuffleArray(safeTimbrePool);
      pcTimbreQueues.set(cell.pc, q);
    }
    cell.timbre = q.pop()!;
  }

  // Break any 4+ consecutive identical pitch classes (including tail & 2-note pools)
  if (activePcs.length > 1) {
    let changed = true;
    let guard = 0;
    while (changed && guard < cells.length * 2) {
      changed = false;
      guard++;
      for (let i = 3; i < cells.length; i++) {
        if (
          cells[i].pc === cells[i - 1].pc &&
          cells[i].pc === cells[i - 2].pc &&
          cells[i].pc === cells[i - 3].pc
        ) {
          const runPositions = [i, i - 1, i - 2, i - 3];
          let swapped = false;
          for (const pos of runPositions) {
            if (swapped) break;
            for (let idx = 0; idx < cells.length; idx++) {
              if (idx === pos || cells[idx].pc === cells[pos].pc) continue;
              if (swapPreservesNoNew4Run(cells, pos, idx)) {
                [cells[pos], cells[idx]] = [cells[idx], cells[pos]];
                swapped = true;
                changed = true;
                break;
              }
            }
          }
        }
      }
    }
  }

  // Inject >= 2 intentional same-chroma octave jumps per block (>= 12 trials)
  const countJumps = () => {
    let jumps = 0;
    for (let i = 1; i < cells.length; i++) {
      if (cells[i].pc === cells[i - 1].pc && cells[i].bucket !== cells[i - 1].bucket) {
        jumps++;
      }
    }
    return jumps;
  };

  if (trialCount >= 12 && activePcs.length > 1 && safeBuckets.length >= 2) {
    let attempts = 0;
    while (countJumps() < 2 && attempts < 12) {
      attempts++;
      let placed = false;
      for (let anchor = 1; anchor < cells.length - 1 && !placed; anchor++) {
        if (cells[anchor].pc === cells[anchor - 1].pc) continue;
        if (cells[anchor + 1].pc === cells[anchor].pc) continue;
        const donor = cells.findIndex(
          (c, idx) =>
            (idx > anchor + 1 || idx < anchor - 1) &&
            c.pc === cells[anchor].pc &&
            c.bucket !== cells[anchor].bucket &&
            swapPreservesNoNew4Run(cells, anchor + 1, idx)
        );
        if (donor !== -1) {
          [cells[anchor + 1], cells[donor]] = [cells[donor], cells[anchor + 1]];
          placed = true;
        }
      }
      if (!placed) break;
    }
  }

  // Break adjacent identical (pc, bucket) pairs so prevMidi avoidance never overrides bucket balance
  if (cells.length > 2 && safeBuckets.length >= 2) {
    let changed = true;
    let guard = 0;
    while (changed && guard < cells.length * 2) {
      changed = false;
      guard++;
      for (let i = 1; i < cells.length; i++) {
        if (cells[i].pc !== cells[i - 1].pc || cells[i].bucket !== cells[i - 1].bucket) {
          continue;
        }
        const candCount = getValidMidisForPitchClassAndBucket(
          cells[i].pc,
          cells[i].bucket,
          minMidi,
          maxMidi
        ).length;
        if (candCount > 1) continue;

        const pairPositions = [i, i - 1];
        let fixed = false;
        for (const pos of pairPositions) {
          if (fixed) break;
          for (let idx = 0; idx < cells.length; idx++) {
            if (idx === i || idx === i - 1) continue;
            if (!swapPreservesNoNew4Run(cells, pos, idx)) continue;
            [cells[pos], cells[idx]] = [cells[idx], cells[pos]];
            const ok =
              !hasAdjacentSameCellAt(cells, pos) &&
              !hasAdjacentSameCellAt(cells, idx) &&
              (trialCount < 12 || activePcs.length <= 1 || countJumps() >= 2);
            if (ok) {
              fixed = true;
              changed = true;
              break;
            }
            [cells[pos], cells[idx]] = [cells[idx], cells[pos]];
          }
        }
      }
    }
  }

  const queue: TrialSpec[] = [];
  for (let i = 0; i < cells.length; i++) {
    const { pc, bucket: desiredBucket, timbre } = cells[i];
    const prevMidi = i > 0 ? queue[i - 1].targetMidi : -1;

    let candidates = getValidMidisForPitchClassAndBucket(pc, desiredBucket, minMidi, maxMidi);
    if (candidates.length === 0) {
      candidates = getValidMidisForPitchClass(pc, minMidi, maxMidi);
    }

    let nonSameMidi = candidates.filter((m) => m !== prevMidi);
    if (nonSameMidi.length === 0) {
      const allForPc = getValidMidisForPitchClass(pc, minMidi, maxMidi).filter(
        (m) => m !== prevMidi
      );
      nonSameMidi = allForPc.length > 0 ? allForPc : candidates;
    }

    const midi =
      nonSameMidi[Math.floor(Math.random() * nonSameMidi.length)] ??
      candidates[0] ??
      Math.max(minMidi, 60 + pc);

    queue.push({
      trialIndex: i,
      targetPitchClass: pc,
      targetMidi: midi,
      octaveBucket: midiToOctaveBucket(midi),
      timbre,
    });
  }

  return queue;
}

export function computeMean(values: number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return Math.round(sum / values.length);
}

export function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
  }
  return Math.round(sorted[mid]);
}

export function aggregateTrialMetrics(
  trials: TrialResult[],
  convention: EnharmonicConvention = 'mixed'
): AggregatedMetrics {
  const totalTrials = trials.length;
  let trueApHits = 0;
  let misses = 0;
  let timeouts = 0;
  let plusMinusOneDriftCount = 0;
  let randomMissCount = 0;

  const allRts: number[] = [];
  const hitRts: number[] = [];

  const confusionMatrix: number[][] = Array.from({ length: 12 }, () =>
    Array.from({ length: 12 }, () => 0)
  );
  const timeoutByTarget: number[] = Array.from({ length: 12 }, () => 0);

  const pcBuckets = new Map<
    PitchClass,
    { total: number; hits: number; misses: number; timeouts: number; rts: number[]; drift: number }
  >();
  for (const pc of ALL_PITCH_CLASSES) {
    pcBuckets.set(pc, { total: 0, hits: 0, misses: 0, timeouts: 0, rts: [], drift: 0 });
  }

  const octaveAcc: Record<
    OctaveBucket,
    { total: number; hits: number; misses: number; timeouts: number; rts: number[] }
  > = {
    oct3: { total: 0, hits: 0, misses: 0, timeouts: 0, rts: [] },
    oct4: { total: 0, hits: 0, misses: 0, timeouts: 0, rts: [] },
    oct5_6: { total: 0, hits: 0, misses: 0, timeouts: 0, rts: [] },
  };

  const timbreAcc: Record<
    string,
    { total: number; hits: number; misses: number; timeouts: number; rts: number[] }
  > = {
    grand_piano: { total: 0, hits: 0, misses: 0, timeouts: 0, rts: [] },
    bowed_string: { total: 0, hits: 0, misses: 0, timeouts: 0, rts: [] },
    woodwind_clarinet: { total: 0, hits: 0, misses: 0, timeouts: 0, rts: [] },
    plucked_harp: { total: 0, hits: 0, misses: 0, timeouts: 0, rts: [] },
  };

  let extremeOctaveTotal = 0;
  let extremeOctaveHits = 0;
  let nonPianoTotal = 0;
  let nonPianoHits = 0;

  let aToC = 0;
  let cToA = 0;
  let acPianoTotal = 0;
  let acNonPianoTotal = 0;
  const acByOctave: Record<OctaveBucket, number> = {
    oct3: 0,
    oct4: 0,
    oct5_6: 0,
  };

  for (const t of trials) {
    const timbreId = normalizeTimbreId(t.timbre);
    const pcStats = pcBuckets.get(t.targetPitchClass)!;
    const octStats = octaveAcc[t.octaveBucket];
    if (!timbreAcc[timbreId]) {
      timbreAcc[timbreId] = { total: 0, hits: 0, misses: 0, timeouts: 0, rts: [] };
    }
    const timStats = timbreAcc[timbreId];

    pcStats.total += 1;
    octStats.total += 1;
    timStats.total += 1;

    const isExtremeOct = t.octaveBucket === 'oct3' || t.octaveBucket === 'oct5_6';
    const isNonPiano = isNonPianoTimbre(timbreId);
    if (isExtremeOct) extremeOctaveTotal += 1;
    if (isNonPiano) nonPianoTotal += 1;

    if (t.reactionTimeMs !== null) {
      allRts.push(t.reactionTimeMs);
      pcStats.rts.push(t.reactionTimeMs);
      octStats.rts.push(t.reactionTimeMs);
      timStats.rts.push(t.reactionTimeMs);
    }

    if (t.outcome === 'hit') {
      trueApHits += 1;
      pcStats.hits += 1;
      octStats.hits += 1;
      timStats.hits += 1;
      if (t.reactionTimeMs !== null) hitRts.push(t.reactionTimeMs);
      if (isExtremeOct) extremeOctaveHits += 1;
      if (isNonPiano) nonPianoHits += 1;
      if (t.guessedPitchClass !== null) {
        confusionMatrix[t.targetPitchClass][t.guessedPitchClass] += 1;
        if (
          (t.targetPitchClass === 9 && t.guessedPitchClass === 0) ||
          (t.targetPitchClass === 0 && t.guessedPitchClass === 9)
        ) {
          if (t.targetPitchClass === 9) aToC += 1;
          else cToA += 1;
          acByOctave[t.octaveBucket] += 1;
          if (isNonPiano) acNonPianoTotal += 1;
          else acPianoTotal += 1;
        }
      }
    } else if (t.outcome === 'miss') {
      misses += 1;
      pcStats.misses += 1;
      octStats.misses += 1;
      timStats.misses += 1;
      if (t.guessedPitchClass !== null) {
        confusionMatrix[t.targetPitchClass][t.guessedPitchClass] += 1;
        if (
          (t.targetPitchClass === 9 && t.guessedPitchClass === 0) ||
          (t.targetPitchClass === 0 && t.guessedPitchClass === 9)
        ) {
          if (t.targetPitchClass === 9) aToC += 1;
          else cToA += 1;
          acByOctave[t.octaveBucket] += 1;
          if (isNonPiano) acNonPianoTotal += 1;
          else acPianoTotal += 1;
        }
      }
      if (t.isPlusMinusOneDrift) {
        plusMinusOneDriftCount += 1;
        pcStats.drift += 1;
      } else {
        randomMissCount += 1;
      }
    } else {
      timeouts += 1;
      pcStats.timeouts += 1;
      octStats.timeouts += 1;
      timStats.timeouts += 1;
      timeoutByTarget[t.targetPitchClass] += 1;
    }
  }

  const pct = (num: number, den: number) =>
    den > 0 ? Math.round((num / den) * 1000) / 10 : 0;

  const byPitchClass: PitchClassMetrics[] = ALL_PITCH_CLASSES.map((pc) => {
    const s = pcBuckets.get(pc)!;
    return {
      pitchClass: pc,
      label: getPitchName(pc, convention),
      total: s.total,
      trueApHits: s.hits,
      misses: s.misses,
      timeouts: s.timeouts,
      accuracyPct: pct(s.hits, s.total),
      meanRtMs: computeMean(s.rts),
      medianRtMs: computeMedian(s.rts),
      plusMinusOneDriftCount: s.drift,
    };
  });

  const byOctave: Record<OctaveBucket, BucketMetrics> = {
    oct3: {
      key: 'oct3',
      label: OCTAVE_BUCKET_LABELS.oct3,
      total: octaveAcc.oct3.total,
      hits: octaveAcc.oct3.hits,
      misses: octaveAcc.oct3.misses,
      timeouts: octaveAcc.oct3.timeouts,
      accuracyPct: pct(octaveAcc.oct3.hits, octaveAcc.oct3.total),
      meanRtMs: computeMean(octaveAcc.oct3.rts),
    },
    oct4: {
      key: 'oct4',
      label: OCTAVE_BUCKET_LABELS.oct4,
      total: octaveAcc.oct4.total,
      hits: octaveAcc.oct4.hits,
      misses: octaveAcc.oct4.misses,
      timeouts: octaveAcc.oct4.timeouts,
      accuracyPct: pct(octaveAcc.oct4.hits, octaveAcc.oct4.total),
      meanRtMs: computeMean(octaveAcc.oct4.rts),
    },
    oct5_6: {
      key: 'oct5_6',
      label: OCTAVE_BUCKET_LABELS.oct5_6,
      total: octaveAcc.oct5_6.total,
      hits: octaveAcc.oct5_6.hits,
      misses: octaveAcc.oct5_6.misses,
      timeouts: octaveAcc.oct5_6.timeouts,
      accuracyPct: pct(octaveAcc.oct5_6.hits, octaveAcc.oct5_6.total),
      meanRtMs: computeMean(octaveAcc.oct5_6.rts),
    },
  };

  const byTimbre: Record<string, BucketMetrics> = {};
  for (const [timbreId, stats] of Object.entries(timbreAcc)) {
    byTimbre[timbreId] = {
      key: timbreId,
      label: getTimbreLabel(timbreId),
      total: stats.total,
      hits: stats.hits,
      misses: stats.misses,
      timeouts: stats.timeouts,
      accuracyPct: pct(stats.hits, stats.total),
      meanRtMs: computeMean(stats.rts),
    };
  }

  const acMixup: AcMixupStats = {
    aToC,
    cToA,
    total: aToC + cToA,
    byOctave: acByOctave,
    pianoTotal: acPianoTotal,
    nonPianoTotal: acNonPianoTotal,
  };

  return {
    totalTrials,
    trueApHits,
    misses,
    timeouts,
    overallAccuracyPct: pct(trueApHits, totalTrials),
    trueApHitRatePct: pct(trueApHits, totalTrials),
    meanRtMs: computeMean(allRts),
    medianRtMs: computeMedian(allRts),
    hitMeanRtMs: computeMean(hitRts),
    hitMedianRtMs: computeMedian(hitRts),
    plusMinusOneDriftCount,
    randomMissCount,
    driftShareOfMissesPct: pct(plusMinusOneDriftCount, misses),
    extremeOctaveAccuracyPct:
      extremeOctaveTotal > 0 ? pct(extremeOctaveHits, extremeOctaveTotal) : null,
    extremeOctaveTotal,
    nonPianoAccuracyPct: nonPianoTotal > 0 ? pct(nonPianoHits, nonPianoTotal) : null,
    nonPianoTotal,
    byPitchClass,
    byOctave,
    byTimbre,
    confusionMatrix,
    timeoutByTarget,
    acMixup,
  };
}

/**
 * Checks whether a Block 4 Blind Verification session meets strict lab integrity rules:
 * - At least 40 trials (so short practice runs cannot count toward Mastery Gate)
 * - Cutoff enabled and <= 1200 ms
 * - Qualia colors OFF
 * - Ear-Wipe enabled
 * - Pitch range C3-B5/C6 (minMidi === 48, maxMidi >= 83)
 * - Not a custom pitch pool
 * - Includes both piano-like and non-piano timbres (>= 4 trials & >= 20% each)
 */
export function isBlock4MasteryQualified(session: SessionRecord): boolean {
  const total = session.trials.length;
  if (session.mode !== 'block4_verification' || total < 40) return false;
  if (session.cutoffEnabled === false || session.cutoffMs > 1200) return false;
  if (session.qualiaColorsEnabled) return false;
  if (session.earWipeEnabled === false) return false;
  if ((session.minMidi ?? MIN_MIDI) !== MIN_MIDI || (session.maxMidi ?? MAX_MIDI) < 83) {
    return false;
  }
  if (session.isCustomPool) return false;
  const nonPianoCount = session.trials.filter((t) =>
    isNonPianoTimbre(normalizeTimbreId(t.timbre))
  ).length;
  const pianoCount = total - nonPianoCount;
  return (
    pianoCount >= 4 &&
    nonPianoCount >= 4 &&
    pianoCount / total >= 0.2 &&
    nonPianoCount / total >= 0.2
  );
}

/**
 * v2.0 BUG FIX #5 — BLOCK 4 MASTERY GATE INTEGRITY + SAME-DAY TIE-BREAKER FIX:
 * Only strictly qualified Block 4 sessions count toward the 3-Consecutive-Day Mastery Gate.
 * Passing sessions always win the same-day tie-breaker so their criteria checkboxes
 * are never overwritten by a non-passing session from the same calendar day.
 */
export function evaluateTierMastery(
  sessions: SessionRecord[],
  tierId: TierId
): TierMasteryStatus {
  const block4Sessions = sessions.filter(
    (s) => s.mode === 'block4_verification' && s.tier === tierId && s.trials.length > 0
  );

  const byDate = new Map<string, SessionRecord[]>();
  for (const s of block4Sessions) {
    const list = byDate.get(s.localDate) ?? [];
    list.push(s);
    byDate.set(s.localDate, list);
  }

  const sortedDates = Array.from(byDate.keys()).sort();
  const dayChecks: MasteryDayCheck[] = [];
  let latestPassingCriteria = {
    accuracyMet: false,
    rtMet: false,
    extremeOctaveMet: false,
    nonPianoMet: false,
    oct3Met: false,
    oct4Met: false,
    oct5Met: false,
    pianoMet: false,
  };

  for (const dateStr of sortedDates) {
    const daySessions = byDate.get(dateStr)!;
    const qualifiedSessions = daySessions.filter(isBlock4MasteryQualified);

    let passedDay = false;
    let bestAccuracyPct = -1;
    let bestMeanRtMs: number | null = null;
    let bestExtremeOctavePct: number | null = null;
    let bestNonPianoPct: number | null = null;
    let bestDayCriteria = {
      accuracyMet: false,
      rtMet: false,
      extremeOctaveMet: false,
      nonPianoMet: false,
      oct3Met: false,
      oct4Met: false,
      oct5Met: false,
      pianoMet: false,
    };

    for (const session of qualifiedSessions) {
      const m = aggregateTrialMetrics(session.trials);
      const accuracyMet = m.overallAccuracyPct >= 90;

      // Impute cutoffMs for timeout trials so slow timeouts cannot hide behind fast hits
      const effectiveRts = session.trials.map((t) =>
        t.reactionTimeMs !== null ? t.reactionTimeMs : t.cutoffMs || session.cutoffMs
      );
      const effectiveMeanRtMs = computeMean(effectiveRts);
      const rtMet = effectiveMeanRtMs !== null && effectiveMeanRtMs <= 1200;

      const oct3Met = m.byOctave.oct3.total > 0 && m.byOctave.oct3.accuracyPct >= 85;
      const oct4Met = m.byOctave.oct4.total > 0 && m.byOctave.oct4.accuracyPct >= 85;
      const oct5Met = m.byOctave.oct5_6.total > 0 && m.byOctave.oct5_6.accuracyPct >= 85;
      const extremeOctaveMet = oct3Met && oct4Met && oct5Met;

      const pianoTrials = session.trials.filter(
        (t) => !isNonPianoTimbre(normalizeTimbreId(t.timbre))
      );
      const pianoHits = pianoTrials.filter((t) => t.outcome === 'hit').length;
      const pianoAccPct =
        pianoTrials.length > 0 ? (pianoHits / pianoTrials.length) * 100 : 0;
      const pianoMet =
        pianoTrials.length >= 4 &&
        pianoTrials.length / session.trials.length >= 0.2 &&
        pianoAccPct >= 85;

      const nonPianoMet =
        m.nonPianoTotal >= 4 &&
        m.nonPianoTotal / session.trials.length >= 0.2 &&
        m.nonPianoAccuracyPct !== null &&
        m.nonPianoAccuracyPct >= 85;

      const sessionPassed =
        accuracyMet && rtMet && extremeOctaveMet && pianoMet && nonPianoMet;

      // Passing sessions ALWAYS beat non-passing sessions on the same day
      const shouldReplaceBest =
        (sessionPassed && !passedDay) ||
        (sessionPassed === passedDay && m.overallAccuracyPct > bestAccuracyPct);

      if (sessionPassed) passedDay = true;

      if (shouldReplaceBest) {
        bestAccuracyPct = m.overallAccuracyPct;
        bestMeanRtMs = effectiveMeanRtMs;
        bestExtremeOctavePct = m.extremeOctaveAccuracyPct;
        bestNonPianoPct = m.nonPianoAccuracyPct;
        bestDayCriteria = {
          accuracyMet,
          rtMet,
          extremeOctaveMet,
          nonPianoMet,
          oct3Met,
          oct4Met,
          oct5Met,
          pianoMet,
        };
      }
    }

    if (qualifiedSessions.length > 0) {
      latestPassingCriteria = bestDayCriteria;
    }

    dayChecks.push({
      localDate: dateStr,
      passed: passedDay,
      bestAccuracyPct: Math.max(0, bestAccuracyPct),
      bestMeanRtMs,
      bestExtremeOctavePct,
      bestNonPianoPct,
      block4Count: daySessions.length,
      qualifiedSessionCount: qualifiedSessions.length,
    });
  }

  const passingDates = dayChecks.filter((d) => d.passed).map((d) => d.localDate);
  let longestStreak = 0;
  let running = 0;
  for (let i = 0; i < passingDates.length; i++) {
    if (i === 0) {
      running = 1;
    } else if (dayDifferenceLocal(passingDates[i - 1], passingDates[i]) === 1) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > longestStreak) longestStreak = running;
  }

  const todayStr = getLocalDateString();
  let currentStreak = 0;
  if (passingDates.length > 0) {
    const lastPass = passingDates[passingDates.length - 1];
    const daysSinceLast = dayDifferenceLocal(lastPass, todayStr);
    if (daysSinceLast <= 1) {
      currentStreak = 1;
      for (let i = passingDates.length - 2; i >= 0; i--) {
        if (dayDifferenceLocal(passingDates[i], passingDates[i + 1]) === 1) {
          currentStreak += 1;
        } else {
          break;
        }
      }
    }
  }

  return {
    tier: tierId,
    unlockedByMastery: longestStreak >= 3,
    currentConsecutiveDays: currentStreak,
    longestConsecutiveDays: longestStreak,
    requiredDays: 3,
    latestPassingCriteria,
    recentDays: dayChecks.slice(-7).reverse(),
  };
}

export function aggregateSingingMetrics(singingSessions: SingingSessionRecord[]) {
  const trials = singingSessions.flatMap((s) => s.trials);
  const total = trials.length;
  const hits = trials.filter((t) => t.outcome === 'hit').length;
  const absCents = trials
    .map((t) => (t.centsError !== null ? Math.abs(t.centsError) : null))
    .filter((v): v is number => v !== null);
  const lockTimes = trials
    .map((t) => t.timeToLockMs)
    .filter((v): v is number => v !== null);

  return {
    totalTrials: total,
    hits,
    accuracyPct: total > 0 ? Math.round((hits / total) * 1000) / 10 : 0,
    meanAbsCentsError: computeMean(absCents),
    meanTimeToLockMs: computeMean(lockTimes),
  };
}

/**
 * Sums completed passive AP + active singing session durations (in minutes) for a local calendar date,
 * clamping any single session to [0, 60] minutes for safety.
 */
export function computeDailyTrainingMinutes(
  sessions: SessionRecord[],
  singingSessions: SingingSessionRecord[],
  localDate: string
): number {
  let totalMin = 0;
  const addDuration = (startedAtIso: string, completedAtIso: string) => {
    const startMs = Date.parse(startedAtIso);
    const endMs = Date.parse(completedAtIso);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return;
    const mins = (endMs - startMs) / 60_000;
    totalMin += Math.max(0, Math.min(60, mins));
  };

  for (const s of sessions) {
    if (s.localDate === localDate) {
      addDuration(s.startedAtIso, s.completedAtIso);
    }
  }
  for (const s of singingSessions) {
    if (s.localDate === localDate) {
      addDuration(s.startedAtIso, s.completedAtIso);
    }
  }

  return Math.round(totalMin * 10) / 10;
}

/**
 * Generates a clean Markdown + fenced JSON Research Logbook Report
 * for longitudinal analysis by the user's Lab Director.
 */
export function buildLabDirectorReport(params: {
  tierId: TierId;
  selectedSession: SessionRecord | null;
  allSessions: SessionRecord[];
  singingSessions?: SingingSessionRecord[];
  scopeLabel: string;
  trials: TrialResult[];
  convention?: EnharmonicConvention;
}): string {
  const {
    tierId,
    selectedSession,
    allSessions,
    singingSessions = [],
    scopeLabel,
    trials,
    convention = 'mixed',
  } = params;
  const tier = getTierDefinition(tierId);
  const metrics = aggregateTrialMetrics(trials, convention);
  const mastery = evaluateTierMastery(allSessions, tierId);
  const coldBoots = allSessions.filter((s) => s.mode === 'cold_boot');
  const coldBootMetrics = aggregateTrialMetrics(
    coldBoots.flatMap((s) => s.trials),
    convention
  );
  const singingStats = aggregateSingingMetrics(singingSessions);

  // Union of active tier pitch classes + observed pitch classes (or observed-only for custom pools)
  const observedSet = new Set<PitchClass>();
  for (const t of trials) {
    observedSet.add(t.targetPitchClass);
    if (t.guessedPitchClass !== null) observedSet.add(t.guessedPitchClass);
  }
  const hasCustomObserved =
    Boolean(selectedSession?.isCustomPool) ||
    trials.some((t) => !tier.pitchClasses.includes(t.targetPitchClass));
  const reportPitchClasses: PitchClass[] =
    hasCustomObserved && observedSet.size > 0
      ? Array.from(observedSet).sort((a, b) => a - b)
      : Array.from(new Set([...tier.pitchClasses, ...observedSet])).sort((a, b) => a - b);

  const activePcList = reportPitchClasses
    .map((pc) => getPitchName(pc, convention))
    .join(', ');
  const dateStamp = new Date().toISOString();

  const pcRows = reportPitchClasses
    .map((pc) => {
      const m = metrics.byPitchClass[pc];
      return `| ${m.label} | ${m.total} | ${m.trueApHits} | ${m.misses} | ${m.timeouts} | ${m.accuracyPct.toFixed(1)}% | ${m.meanRtMs ?? '—'} ms | ${m.medianRtMs ?? '—'} ms | ${m.plusMinusOneDriftCount} |`;
    })
    .join('\n');

  const octaveRows = (['oct3', 'oct4', 'oct5_6'] as OctaveBucket[])
    .map((key) => {
      const o = metrics.byOctave[key];
      return `| ${o.label} | ${o.total} | ${o.hits} | ${o.timeouts} | ${o.accuracyPct.toFixed(1)}% | ${o.meanRtMs ?? '—'} ms |`;
    })
    .join('\n');

  const timbreRows = Object.values(metrics.byTimbre)
    .filter((b) => b.total > 0)
    .map((b) => {
      const nonPiano = isNonPianoTimbre(b.key);
      return `| ${b.label} | ${nonPiano ? 'Non-piano' : 'Piano-like'} | ${b.total} | ${b.hits} | ${b.timeouts} | ${b.accuracyPct.toFixed(1)}% | ${b.meanRtMs ?? '—'} ms |`;
    })
    .join('\n');

  // Top non-diagonal confusion pairs
  const confusionPairs: Array<{ target: string; guessed: string; count: number }> = [];
  for (const r of reportPitchClasses) {
    for (const c of reportPitchClasses) {
      if (r === c) continue;
      const count = metrics.confusionMatrix[r][c];
      if (count > 0) {
        confusionPairs.push({
          target: getPitchName(r, convention),
          guessed: getPitchName(c, convention),
          count,
        });
      }
    }
  }
  confusionPairs.sort((a, b) => b.count - a.count);

  const recentSessionsTable =
    selectedSession === null && allSessions.length > 0
      ? [...allSessions]
          .sort((a, b) => b.startedAtIso.localeCompare(a.startedAtIso))
          .slice(0, 20)
          .map((s) => {
            const sm = aggregateTrialMetrics(s.trials, convention);
            return `| ${s.localDate} | ${s.mode} | T${s.tier}${s.isCustomPool ? '*' : ''} | ${s.trials.length} | ${sm.overallAccuracyPct.toFixed(1)}% | ${sm.meanRtMs ?? '—'} ms | ${sm.acMixup.total} |`;
          })
          .join('\n')
      : null;

  const compactJson = {
    instrument: 'Bilingual Ear v2.0',
    exportedAt: dateStamp,
    enharmonicConvention:
      convention === 'sharps'
        ? 'All Sharps (C#, D#, F#, G#, A#)'
        : 'Mixed (C#, Eb, F#, Ab, Bb)',
    scope: scopeLabel,
    tier: {
      id: tier.id,
      name: tier.subtitle,
      isCustomPool: Boolean(selectedSession?.isCustomPool),
      pitchClasses: reportPitchClasses.map((pc) => getPitchName(pc, convention)),
    },
    sessionMeta: selectedSession
      ? {
          id: selectedSession.id,
          mode: selectedSession.mode,
          localDate: selectedSession.localDate,
          startedAtIso: selectedSession.startedAtIso,
          completedAtIso: selectedSession.completedAtIso,
          cutoffMs: selectedSession.cutoffMs,
          wheelRotationDeg: selectedSession.wheelRotationDeg,
          qualiaColorsEnabled: selectedSession.qualiaColorsEnabled,
          earWipeEnabled: selectedSession.earWipeEnabled ?? true,
          timbreSelectionMode: selectedSession.timbreSelectionMode,
          formantBadgesEnabled: selectedSession.formantBadgesEnabled,
          masteryQualified:
            selectedSession.mode === 'block4_verification'
              ? isBlock4MasteryQualified(selectedSession)
              : null,
        }
      : null,
    summary: {
      totalTrials: metrics.totalTrials,
      trueApHits: metrics.trueApHits,
      misses: metrics.misses,
      timeoutsRpBlocked: metrics.timeouts,
      overallAccuracyPct: metrics.overallAccuracyPct,
      trueApHitRatePct: metrics.trueApHitRatePct,
      meanRtMs: metrics.meanRtMs,
      medianRtMs: metrics.medianRtMs,
      plusMinusOneDriftCount: metrics.plusMinusOneDriftCount,
      randomMissCount: metrics.randomMissCount,
      extremeOctaveAccuracyPct: metrics.extremeOctaveAccuracyPct,
      nonPianoAccuracyPct: metrics.nonPianoAccuracyPct,
      acMixup: metrics.acMixup,
    },
    confusionMatrix: metrics.confusionMatrix,
    masteryGateBlock4: {
      consecutiveDaysCurrent: mastery.currentConsecutiveDays,
      consecutiveDaysBest: mastery.longestConsecutiveDays,
      gateCleared: mastery.unlockedByMastery,
      latestCriteria: mastery.latestPassingCriteria,
    },
    coldBootLongitudinal: {
      totalAudits: coldBootMetrics.totalTrials,
      accuracyPct: coldBootMetrics.overallAccuracyPct,
      meanRtMs: coldBootMetrics.meanRtMs,
    },
    activeSingingAp: singingStats,
  };

  return `# Bilingual Ear — Research Logbook Report

- **Exported**: ${dateStamp}
- **Scope**: ${scopeLabel}
- **Active Tier**: ${tier.name} — ${tier.subtitle} (\`${activePcList}\`)
- **Acoustic Spec**: A4 = 440 Hz, Grand Piano + Studio-Mastered Packs (<15 ms onset: Concert Violin, Studio Clarinet, Concert Harp, Flute, Cello, Guitar) + Paul Kellet Pink Noise & Microtonal Inharmonic Ear-Wipe
${selectedSession ? `- **Session Config**: Mode \`${selectedSession.mode}\` | Date \`${selectedSession.localDate}\` | RT Cutoff \`${selectedSession.cutoffMs} ms\` | Ear-Wipe \`${selectedSession.earWipeEnabled !== false ? 'ON' : 'OFF'}\` | Qualia \`${selectedSession.qualiaColorsEnabled ? 'ON' : 'OFF'}\`` : ''}

## 1. Core Psychophysics Summary
- **Total Trials**: ${metrics.totalTrials}
- **True AP Hits (< Cutoff)**: ${metrics.trueApHits} (**${metrics.trueApHitRatePct.toFixed(1)}%**)
- **Incorrect Taps (Misses)**: ${metrics.misses} — **±1 Semitone Drift**: ${metrics.plusMinusOneDriftCount} (${metrics.driftShareOfMissesPct.toFixed(1)}% of misses) | **Random Misses**: ${metrics.randomMissCount}
- **Timeouts (TOO SLOW — RP Blocked)**: ${metrics.timeouts}
- **Reaction Time (All Responded)**: Mean **${metrics.meanRtMs ?? '—'} ms** | Median **${metrics.medianRtMs ?? '—'} ms**
- **Extreme Octaves (Low + High Registers)**: ${metrics.extremeOctaveAccuracyPct !== null ? `${metrics.extremeOctaveAccuracyPct.toFixed(1)}% (n=${metrics.extremeOctaveTotal})` : '—'}
- **Non-Piano Timbres**: ${metrics.nonPianoAccuracyPct !== null ? `${metrics.nonPianoAccuracyPct.toFixed(1)}% (n=${metrics.nonPianoTotal})` : '—'}

## 2. 3-Consecutive-Day Mastery Gate (${tier.name} — Strict Block 4)
- **Current Streak**: ${mastery.currentConsecutiveDays} / 3 consecutive days (Best: ${mastery.longestConsecutiveDays} days)
- **Gate Status**: ${mastery.unlockedByMastery ? 'PASSED — Ready for Next Tier' : 'IN PROGRESS'}
- **Latest Qualified Block 4**: Accuracy >=90% (${mastery.latestPassingCriteria.accuracyMet ? 'PASS' : 'PENDING'}) | Mean RT <=1200ms (${mastery.latestPassingCriteria.rtMet ? 'PASS' : 'PENDING'}) | Oct3/4/5 >=85% (${mastery.latestPassingCriteria.oct3Met && mastery.latestPassingCriteria.oct4Met && mastery.latestPassingCriteria.oct5Met ? 'PASS' : 'PENDING'}) | Piano & Non-Piano >=85% (${mastery.latestPassingCriteria.pianoMet && mastery.latestPassingCriteria.nonPianoMet ? 'PASS' : 'PENDING'})

## 3. Pitch-Class Breakdown
| Pitch | Trials | True AP Hits | Misses | Timeouts | Accuracy | Mean RT | Median RT | ±1 Drift |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
${pcRows}

## 4. A ↔ C Mix-Ups & Confusion Matrix
- **A ↔ C Total**: ${metrics.acMixup.total} (**A → C**: ${metrics.acMixup.aToC} | **C → A**: ${metrics.acMixup.cToA})
- **A ↔ C by Octave**: Oct 3: ${metrics.acMixup.byOctave.oct3} | Oct 4: ${metrics.acMixup.byOctave.oct4} | Oct 5–6: ${metrics.acMixup.byOctave.oct5_6}
- **A ↔ C by Class**: Piano: ${metrics.acMixup.pianoTotal} | Non-Piano: ${metrics.acMixup.nonPianoTotal}
- **Top Confusion Pairs**: ${confusionPairs.length > 0 ? confusionPairs.slice(0, 8).map((p) => `${p.target}→${p.guessed} (${p.count})`).join(', ') : 'None'}

## 5. Octave Register Breakdown
| Register | Trials | Hits | Timeouts | Accuracy | Mean RT |
| :--- | ---: | ---: | ---: | ---: | ---: |
${octaveRows}

## 6. Timbre Profile Breakdown
| Timbre | Class | Trials | Hits | Timeouts | Accuracy | Mean RT |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: |
${timbreRows || '| — | — | 0 | 0 | 0 | 0.0% | — ms |'}
${
  recentSessionsTable
    ? `
## 7. Chronological Session Log (Latest 20)
| Date | Mode | Tier | Trials | Accuracy | Mean RT | A↔C |
| :--- | :--- | :--- | ---: | ---: | ---: | ---: |
${recentSessionsTable}
`
    : ''
}
## ${recentSessionsTable ? '8' : '7'}. Morning Cold-Boot & Active Singing AP (Separate Logs)
- **Cold-Boot Audits**: ${coldBootMetrics.totalTrials} notes | **True AP Hit Rate**: ${coldBootMetrics.overallAccuracyPct.toFixed(1)}% | **Mean RT**: ${coldBootMetrics.meanRtMs ?? '—'} ms
- **Active AP Singing**: ${singingStats.totalTrials} prompts | **Accuracy**: ${singingStats.accuracyPct.toFixed(1)}% | **Mean |Cents Error|**: ${singingStats.meanAbsCentsError ?? '—'}¢

\`\`\`json
${JSON.stringify(compactJson, null, 2)}
\`\`\``;
}

const NATURAL_KEY_TO_PC: Record<string, PitchClass> = {
  c: 0,
  d: 2,
  e: 4,
  f: 5,
  g: 7,
  a: 9,
  b: 11,
};

const SHIFT_KEY_TO_PC_MIXED: Record<string, PitchClass> = {
  c: 1, // C#
  d: 3, // Eb / D#
  e: 3, // Eb
  f: 6, // F#
  g: 8, // Ab / G#
  a: 8, // Ab
  b: 10, // Bb
};

const SHIFT_KEY_TO_PC_SHARPS: Record<string, PitchClass> = {
  c: 1, // C#
  d: 3, // D#
  f: 6, // F#
  g: 8, // G#
  a: 10, // A#
};

export function isTypingInFormField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

export const ACTIVE_PITCH_HOTKEYS = [
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '0',
  '-',
  '=',
] as const;

export function getPitchHotkeyMap(
  activePitchClasses: readonly PitchClass[]
): Partial<Record<PitchClass, string>> {
  const sorted = [...activePitchClasses].sort((a, b) => a - b);
  const map: Partial<Record<PitchClass, string>> = {};
  for (let idx = 0; idx < sorted.length && idx < ACTIVE_PITCH_HOTKEYS.length; idx++) {
    map[sorted[idx]] = ACTIVE_PITCH_HOTKEYS[idx];
  }
  return map;
}

const NUMPAD_CODE_TO_INDEX: Record<string, number> = {
  Numpad1: 0,
  Numpad2: 1,
  Numpad3: 2,
  Numpad4: 3,
  Numpad5: 4,
  Numpad6: 5,
  Numpad7: 6,
  Numpad8: 7,
  Numpad9: 8,
  Numpad0: 9,
};

/**
 * Maps a laptop keyboard press to an active pitch class using:
 * 1. Number-row shortcuts (`1..9, 0, -, =`) mapped to active pitch classes in chromatic order (`0..11`).
 * 2. Symbolic note letters (`A–G`, plus `Shift` for sharps/flats) with zero spatial ordering bias.
 */
export function keyEventToPitchClass(
  e: KeyboardEvent,
  convention: EnharmonicConvention,
  activePitchClasses: readonly PitchClass[]
): PitchClass | null {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return null;

  if (!e.shiftKey) {
    let hotkeyIdx = ACTIVE_PITCH_HOTKEYS.indexOf(
      e.key as (typeof ACTIVE_PITCH_HOTKEYS)[number]
    );
    if (hotkeyIdx === -1 && e.code in NUMPAD_CODE_TO_INDEX) {
      hotkeyIdx = NUMPAD_CODE_TO_INDEX[e.code];
    }
    if (hotkeyIdx !== -1) {
      const sorted = [...activePitchClasses].sort((a, b) => a - b);
      return hotkeyIdx < sorted.length ? sorted[hotkeyIdx] : null;
    }
  }

  const letter = e.key.toLowerCase();
  if (!(letter in NATURAL_KEY_TO_PC)) return null;

  const shiftMap =
    convention === 'mixed' ? SHIFT_KEY_TO_PC_MIXED : SHIFT_KEY_TO_PC_SHARPS;

  if (e.shiftKey) {
    const shifted = shiftMap[letter];
    return shifted !== undefined && activePitchClasses.includes(shifted)
      ? shifted
      : null;
  }

  const natural = NATURAL_KEY_TO_PC[letter];
  if (activePitchClasses.includes(natural)) {
    return natural;
  }

  // Ergonomic fallback when e.g. Tier 1 has C# active without C natural
  const fallbackAccidental = shiftMap[letter];
  if (
    fallbackAccidental !== undefined &&
    activePitchClasses.includes(fallbackAccidental)
  ) {
    return fallbackAccidental;
  }

  return null;
}
