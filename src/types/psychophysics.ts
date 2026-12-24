import type { RhythmSessionRecord } from './rhythm';
import type { CoachMessage } from './coach';
export type { RhythmSessionRecord } from './rhythm';
export type {
  CoachMessage,
  CoachProposalStatus,
  CoachSettingDiff,
  CoachSettingsProposal,
} from './coach';

export type EarWipeStyle = 'piano_clutter' | 'heavy_scramble' | 'soft_noise';

export type PitchClass = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;

export type EnharmonicConvention = 'mixed' | 'sharps';

export const PITCH_NAMES_MIXED: readonly string[] = [
  'C',
  'C#',
  'D',
  'Eb',
  'E',
  'F',
  'F#',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
] as const;

export const PITCH_NAMES_SHARPS: readonly string[] = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
] as const;

/** Default backward-compatible reference (Mixed convention) */
export const PITCH_NAMES = PITCH_NAMES_MIXED;

export const ALL_PITCH_CLASSES: readonly PitchClass[] = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
] as const;

/** Strict default active MIDI range: C3 (48) to C6 (84), A4 = 440 Hz equal temperament */
export const MIN_MIDI = 48; // C3
export const MAX_MIDI = 84; // C6
export const ABS_MIN_MIDI = 36; // C2
export const ABS_MAX_MIDI = 96; // C7

export type TierId = 1 | 2 | 3 | 4 | 5;

export interface TierDefinition {
  id: TierId;
  name: string;
  subtitle: string;
  addedPitchClasses: readonly PitchClass[];
  pitchClasses: readonly PitchClass[];
  rationale: string;
}

/**
 * 5-Tier Symmetric Progression (Anti-White-Key Bias)
 * Tier 1: F (5), A (9), C# (1)
 * Tier 2: + G (7), B (11), Eb/D# (3)
 * Tier 3: + C (0), F# (6)
 * Tier 4: + D (2), Ab/G# (8)
 * Tier 5: + E (4), Bb/A# (10)
 */
export const TIERS: readonly TierDefinition[] = [
  {
    id: 1,
    name: 'Tier 1',
    subtitle: 'Augmented Axis (3 Notes)',
    addedPitchClasses: [5, 9, 1],
    pitchClasses: [5, 9, 1],
    rationale:
      'Symmetric major-third triad across the pitch helix to eliminate C-major white-key bias.',
  },
  {
    id: 2,
    name: 'Tier 2',
    subtitle: 'Whole-Tone Grid (6 Notes)',
    addedPitchClasses: [7, 11, 3],
    pitchClasses: [5, 9, 1, 7, 11, 3],
    rationale:
      'Interleaves the complementary augmented axis to establish a balanced 6-note chromatic frame.',
  },
  {
    id: 3,
    name: 'Tier 3',
    subtitle: 'Primary Tritone (8 Notes)',
    addedPitchClasses: [0, 6],
    pitchClasses: [5, 9, 1, 7, 11, 3, 0, 6],
    rationale:
      'Adds the diametrically opposed C / F# tritone pair at equal 180-degree spacing.',
  },
  {
    id: 4,
    name: 'Tier 4',
    subtitle: 'Secondary Tritone (10 Notes)',
    addedPitchClasses: [2, 8],
    pitchClasses: [5, 9, 1, 7, 11, 3, 0, 6, 2, 8],
    rationale:
      'Adds the orthogonal D / Ab tritone pair to increase chromatic neighborhood density.',
  },
  {
    id: 5,
    name: 'Tier 5',
    subtitle: 'Chromatic Completion (12 Notes)',
    addedPitchClasses: [4, 10],
    pitchClasses: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    rationale:
      'Completes the full 12-chroma pitch helix with the final E / Bb tritone axis.',
  },
] as const;

/**
 * Built-in acoustic / synth timbre identifiers.
 * Legacy `fm_epiano` records in localStorage are seamlessly normalized to `grand_piano`.
 */
export type BuiltinTimbreId =
  | 'grand_piano'
  | 'bowed_string'
  | 'woodwind_clarinet'
  | 'plucked_harp';

/**
 * TimbreId accepts built-in voices as well as bundled (`public/soundpacks/`)
 * and custom IndexedDB sound pack IDs.
 */
export type TimbreId = BuiltinTimbreId | (string & {});

export type LegacyTimbreId = TimbreId | 'fm_epiano';

export type AudioEngineMode = 'sampled' | 'synth';

export type TimbreSelectionMode = 'mixed' | 'single';

export interface TimbreDefinition {
  id: BuiltinTimbreId;
  label: string;
  shortLabel: string;
  isPianoLike: boolean;
  description: string;
}

export interface SoundPackMeta {
  id: TimbreId;
  label: string;
  shortLabel: string;
  isPianoLike: boolean;
  source: 'builtin' | 'bundled' | 'custom';
  description?: string;
  sampleCount?: number;
}

export interface BundledSoundPackManifestEntry {
  id: string;
  name: string;
  isPianoLike: boolean;
  description?: string;
  samples: Record<string, string>;
}

export interface CustomSoundPackSample {
  midi: number;
  filename: string;
  mimeType: string;
  data: ArrayBuffer;
}

export interface CustomSoundPackRecord {
  id: string;
  name: string;
  isPianoLike: boolean;
  createdAtIso: string;
  samples: CustomSoundPackSample[];
}

export const TIMBRES: readonly TimbreDefinition[] = [
  {
    id: 'grand_piano',
    label: 'Grand Piano',
    shortLabel: 'Grand Piano',
    isPianoLike: true,
    description:
      'Steinway Concert Grand via SplendidGrandPiano (instant offline Salamander Grand & pure Web Audio synth fallback).',
  },
  {
    id: 'bowed_string',
    label: 'Concert Violin',
    shortLabel: 'Violin',
    isPianoLike: false,
    description:
      'Studio-mastered concert violin multi-samples with crisp bow onset and matched Steinway loudness.',
  },
  {
    id: 'woodwind_clarinet',
    label: 'Studio Clarinet',
    shortLabel: 'Clarinet',
    isPianoLike: false,
    description:
      'Studio-mastered concert clarinet multi-samples with clear cylindrical-bore articulation.',
  },
  {
    id: 'plucked_harp',
    label: 'Concert Harp',
    shortLabel: 'Harp',
    isPianoLike: false,
    description:
      'Studio-mastered concert harp multi-samples with resonant acoustic pluck and zero-lag onset.',
  },
] as const;

export const NON_PIANO_TIMBRES: readonly BuiltinTimbreId[] = [
  'bowed_string',
  'woodwind_clarinet',
  'plucked_harp',
] as const;

export type OctaveBucket = 'oct3' | 'oct4' | 'oct5_6';

export const OCTAVE_BUCKET_LABELS: Record<OctaveBucket, string> = {
  oct3: 'Low Register (≤ B3)',
  oct4: 'Middle Register (C4–B4)',
  oct5_6: 'High Register (≥ C5)',
};

export type AppRoute =
  | 'home'
  | 'hub'
  | 'block1_calibration'
  | 'block2_drill'
  | 'block3_reset'
  | 'block4_verification'
  | 'cold_boot'
  | 'ap_singing'
  | 'singing_calibration'
  | 'rp_intervals'
  | 'rp_chords'
  | 'rhythm_tap'
  | 'rhythm_echo'
  | 'rhythm_pulse'
  | 'rhythm_poly'
  | 'ai_coach'
  | 'telemetry'
  | 'settings'
  | 'protocol';

export type TrainingMode =
  | 'block1_calibration'
  | 'block2_drill'
  | 'block4_verification';

export type SessionMode = 'block2_drill' | 'block4_verification' | 'cold_boot';

export type TrialOutcome = 'hit' | 'miss' | 'timeout';

export type TrialPhase =
  | 'idle'
  | 'arming'
  | 'stimulus_active'
  | 'feedback'
  | 'ear_wipe'
  | 'silent_gap'
  | 'paused'
  | 'complete';

export interface TrialSpec {
  trialIndex: number;
  targetPitchClass: PitchClass;
  targetMidi: number;
  octaveBucket: OctaveBucket;
  timbre: TimbreId;
}

export interface TrialResult extends TrialSpec {
  guessedPitchClass: PitchClass | null;
  reactionTimeMs: number | null;
  cutoffMs: number;
  outcome: TrialOutcome;
  /** Signed circular chroma distance (-6 to +6); null on timeout */
  semitoneError: number | null;
  isPlusMinusOneDrift: boolean;
  earWipeMs: number;
  silentGapMs: number;
  timestampIso: string;
}

export interface SessionRecord {
  id: string;
  mode: SessionMode;
  tier: TierId;
  localDate: string; // YYYY-MM-DD in user's local timezone
  startedAtIso: string;
  completedAtIso: string;
  cutoffMs: number;
  cutoffEnabled?: boolean;
  wheelRotationDeg: number;
  qualiaColorsEnabled: boolean;
  earWipeEnabled?: boolean;
  minMidi?: number;
  maxMidi?: number;
  isCustomPool?: boolean;
  timbreSelectionMode?: TimbreSelectionMode;
  formantBadgesEnabled?: boolean;
  trials: TrialResult[];
}

// =========================================================================
// ACTIVE SINGING LAB TYPES
// =========================================================================

export interface SingingTrialResult {
  trialIndex: number;
  targetPitchClass: PitchClass;
  detectedPitchClass: PitchClass | null;
  detectedOctave: number | null;
  centsError: number | null;
  timeToLockMs: number | null;
  outcome: 'hit' | 'skipped';
  timestampIso: string;
}

export interface SingingSessionRecord {
  id: string;
  tier: TierId;
  localDate: string;
  startedAtIso: string;
  completedAtIso: string;
  ignoreOctave: boolean;
  toleranceCents: number;
  holdMs: number;
  guidedMeter: boolean;
  trials: SingingTrialResult[];
}

// =========================================================================
// RELATIVE PITCH GYM TYPES (SEPARATED FROM AP MASTERY)
// =========================================================================

export type IntervalDirection = 'ascending' | 'descending' | 'harmonic' | 'mixed';

export type ChordQuality = 'major' | 'minor' | 'diminished' | 'augmented';

export type ChordVoicing = 'arpeggiated' | 'blocked' | 'mixed';

export type ArpDirection = 'up' | 'down' | 'random';

export type TriadInversion = 0 | 1 | 2;

export interface IntervalDefinition {
  semitones: number;
  shortLabel: string;
  name: string;
  group: 'simple' | 'compound';
  isMajorMinorPair: boolean;
}

export const INTERVAL_DEFINITIONS: readonly IntervalDefinition[] = [
  // Simple intervals (P1 – P8, 0–12 semitones)
  { semitones: 0, shortLabel: 'P1', name: 'Unison', group: 'simple', isMajorMinorPair: false },
  { semitones: 1, shortLabel: 'm2', name: 'Minor 2nd', group: 'simple', isMajorMinorPair: true },
  { semitones: 2, shortLabel: 'M2', name: 'Major 2nd', group: 'simple', isMajorMinorPair: true },
  { semitones: 3, shortLabel: 'm3', name: 'Minor 3rd', group: 'simple', isMajorMinorPair: true },
  { semitones: 4, shortLabel: 'M3', name: 'Major 3rd', group: 'simple', isMajorMinorPair: true },
  { semitones: 5, shortLabel: 'P4', name: 'Perfect 4th', group: 'simple', isMajorMinorPair: false },
  { semitones: 6, shortLabel: 'TT', name: 'Tritone', group: 'simple', isMajorMinorPair: false },
  { semitones: 7, shortLabel: 'P5', name: 'Perfect 5th', group: 'simple', isMajorMinorPair: false },
  { semitones: 8, shortLabel: 'm6', name: 'Minor 6th', group: 'simple', isMajorMinorPair: true },
  { semitones: 9, shortLabel: 'M6', name: 'Major 6th', group: 'simple', isMajorMinorPair: true },
  { semitones: 10, shortLabel: 'm7', name: 'Minor 7th', group: 'simple', isMajorMinorPair: true },
  { semitones: 11, shortLabel: 'M7', name: 'Major 7th', group: 'simple', isMajorMinorPair: true },
  { semitones: 12, shortLabel: 'P8', name: 'Octave', group: 'simple', isMajorMinorPair: false },
  // Compound intervals (m9 – P15, 13–24 semitones)
  { semitones: 13, shortLabel: 'm9', name: 'Minor 9th', group: 'compound', isMajorMinorPair: true },
  { semitones: 14, shortLabel: 'M9', name: 'Major 9th', group: 'compound', isMajorMinorPair: true },
  { semitones: 15, shortLabel: 'm10', name: 'Minor 10th', group: 'compound', isMajorMinorPair: true },
  { semitones: 16, shortLabel: 'M10', name: 'Major 10th', group: 'compound', isMajorMinorPair: true },
  { semitones: 17, shortLabel: 'P11', name: 'Perfect 11th', group: 'compound', isMajorMinorPair: false },
  { semitones: 18, shortLabel: 'A11', name: 'Aug 11th', group: 'compound', isMajorMinorPair: false },
  { semitones: 19, shortLabel: 'P12', name: 'Perfect 12th', group: 'compound', isMajorMinorPair: false },
  { semitones: 20, shortLabel: 'm13', name: 'Minor 13th', group: 'compound', isMajorMinorPair: true },
  { semitones: 21, shortLabel: 'M13', name: 'Major 13th', group: 'compound', isMajorMinorPair: true },
  { semitones: 22, shortLabel: 'm14', name: 'Minor 14th', group: 'compound', isMajorMinorPair: true },
  { semitones: 23, shortLabel: 'M14', name: 'Major 14th', group: 'compound', isMajorMinorPair: true },
  { semitones: 24, shortLabel: 'P15', name: 'Double Octave', group: 'compound', isMajorMinorPair: false },
] as const;

export const SIMPLE_INTERVAL_SEMITONES: readonly number[] = INTERVAL_DEFINITIONS
  .filter((i) => i.group === 'simple')
  .map((i) => i.semitones);

export const COMPOUND_INTERVAL_SEMITONES: readonly number[] = INTERVAL_DEFINITIONS
  .filter((i) => i.group === 'compound')
  .map((i) => i.semitones);

export const ALL_INTERVAL_SEMITONES: readonly number[] = INTERVAL_DEFINITIONS.map(
  (i) => i.semitones
);

export const DIATONIC_INTERVAL_SEMITONES: readonly number[] = [0, 2, 4, 5, 7, 9, 11, 12];

export const MAJOR_MINOR_SIMPLE_SEMITONES: readonly number[] = INTERVAL_DEFINITIONS
  .filter((i) => i.group === 'simple' && i.isMajorMinorPair)
  .map((i) => i.semitones);

export const CHORD_QUALITY_LABELS: Record<ChordQuality, string> = {
  major: 'Major',
  minor: 'Minor',
  diminished: 'Diminished',
  augmented: 'Augmented',
};

export interface RelativePitchTrialResult {
  exercise: 'intervals' | 'chords';
  targetLabel: string;
  guessedLabel: string;
  correct: boolean;
  timestampIso: string;
}

export interface RelativePitchSessionRecord {
  id: string;
  exercise: 'intervals' | 'chords';
  localDate: string;
  timestampIso: string;
  total: number;
  correct: number;
  trials: RelativePitchTrialResult[];
}

// =========================================================================
// SETTINGS & STORE SCHEMA
// =========================================================================

export type QualiaPalette = Record<PitchClass, string>;

export interface PitchFormantCue {
  shortBadge: string;
  vowel: string;
  cloudDesc: string;
}

/**
 * Acoustic vowel-formant & 3D overtone cloud descriptors (Discovery #2 & #3).
 */
export const PITCH_FORMANT_CUES: Record<PitchClass, PitchFormantCue> = {
  0: {
    shortBadge: '"OH" Tube',
    vowel: 'OH / OO',
    cloudDesc: 'Hollow open cylinder, round & plain white/woody, zero nasal buzz.',
  },
  1: {
    shortBadge: '"EE" Edge',
    vowel: 'EE / IH',
    cloudDesc: 'Tight bright crystalline sliver with cool metallic edge.',
  },
  2: {
    shortBadge: '"AW" Bell',
    vowel: 'AW / OH',
    cloudDesc: 'Open resonant wooden bell, clear warm mid-chest ring.',
  },
  3: {
    shortBadge: '"OO" Velvet',
    vowel: 'OO / UH',
    cloudDesc: 'Dark dusky velvet cushion with mellow rounded warmth.',
  },
  4: {
    shortBadge: '"AY" Shine',
    vowel: 'AY / EH',
    cloudDesc: 'Bright forward shimmer with sunlit open upper sheen.',
  },
  5: {
    shortBadge: '"UH" Pillow',
    vowel: 'UH / AW',
    cloudDesc: 'Warm chest pillow (~350/700 Hz), soft, heavy & grounded inward.',
  },
  6: {
    shortBadge: '"IH" Glass',
    vowel: 'IH / EE',
    cloudDesc: 'Suspended prism sparkle with crisp glassy clarity.',
  },
  7: {
    shortBadge: '"OH" Brass',
    vowel: 'OH / AH',
    cloudDesc: 'Sturdy golden horn body with balanced open projection.',
  },
  8: {
    shortBadge: '"OO" Dusk',
    vowel: 'OO / AW',
    cloudDesc: 'Deep velvety dusk cloud with plush dark resonance.',
  },
  9: {
    shortBadge: '"AH" Nasal',
    vowel: 'AH / EH',
    cloudDesc: '2,640 Hz ear-canal bullseye: golden, buzzing, pointed & vocal.',
  },
  10: {
    shortBadge: '"AW" Horn',
    vowel: 'AW / UH',
    cloudDesc: 'Full rounded horn cushion with broad warm weight.',
  },
  11: {
    shortBadge: '"EE" Laser',
    vowel: 'EE / AY',
    cloudDesc: 'High silver needle with sharp forward lift.',
  },
};

export const DEFAULT_QUALIA_PALETTE: QualiaPalette = {
  0: '#38BDF8', // C
  1: '#A78BFA', // C#
  2: '#FBBF24', // D
  3: '#FB7185', // Eb
  4: '#34D399', // E
  5: '#22D3EE', // F
  6: '#818CF8', // F#
  7: '#F97316', // G
  8: '#C084FC', // Ab
  9: '#4ADE80', // A
  10: '#F472B6', // Bb
  11: '#60A5FA', // B
};

export interface LabSettings {
  // Pitch & Tier
  activeTier: TierId;
  useCustomPitchPool: boolean;
  customPitchClasses: PitchClass[];
  enharmonicConvention: EnharmonicConvention;
  minMidi: number; // default 48 (C3)
  maxMidi: number; // default 84 (C6)

  // Timing & Firewall
  cutoffEnabled: boolean; // default true
  cutoffMs: number; // 500 - 5000, default 1200
  trialCount: number; // 10 - 100, default 48
  stimulusDurationSec: number; // 0.25 - 3.50, default 0.92
  hitFeedbackHoldMs: number; // 100 - 2000, default 500
  missFeedbackHoldMs: number; // 200 - 3000, default 1050

  // Working-Memory Eraser (Ear-Wipe)
  earWipeEnabled: boolean; // default true
  earWipeStyle: EarWipeStyle; // default 'piano_clutter'
  earWipeMinMs: number; // 400 - 3500, default 1400
  earWipeMaxMs: number; // 400 - 3500, default 1850
  silentGapMinMs: number; // 50 - 1200, default 360
  silentGapMaxMs: number; // 50 - 1200, default 560
  openingEarWipeBlock2: boolean; // default false

  // Studio Audio Engine, Envelope & Room Acoustics
  audioEngineMode: AudioEngineMode; // 'sampled' | 'synth', default 'sampled'
  timbreSelectionMode: TimbreSelectionMode; // 'mixed' | 'single', default 'mixed'
  singleTimbreId: TimbreId; // default 'grand_piano'
  enabledTimbres: TimbreId[];
  masterVolume: number; // 0.2 - 1.0, default 0.85
  noteReleaseSec: number; // 0.05 - 1.50, default 0.35
  noteAttackMs: number; // 0 - 40, default 4
  noteVelocity: number; // 40 - 127, default 100
  reverbMix: number; // 0.0 - 0.45, default 0.16

  // Singing Lab
  singingIgnoreOctave: boolean; // default true
  singingToleranceCents: number; // 15 - 50, default 35
  singingHoldMs: number; // 150 - 600, default 300
  singingGuidedMeter: boolean; // default true
  singingEarWipe: boolean; // default true
  singingRefTimbre: TimbreId; // default 'grand_piano'

  // Wheel & UI
  randomWheelRotation: boolean;
  stillPondPacerEnabled: boolean; // default true: 2-beat Silent Absorption -> Tap Now pacer
  formantBadgesEnabled: boolean; // default true: vowel formant badges in Calibration/Drill (OFF in Block 4)
  qualiaColorsCalibration: boolean;
  qualiaColorsDrill: boolean;
  qualiaColorsVerification: boolean; // default false
  qualiaPalette: QualiaPalette;
  calibrationMinutes: number; // default 3
  resetBreakMinutes: number; // default 2
  theme: 'dark' | 'light';

  // Relative Pitch Gym — Intervals & Chords
  rpIntervals: number[];
  rpDirection: IntervalDirection;
  rpIntervalOverlapSustain: boolean; // default true
  rpNote1DurationSec: number; // 0.25 - 2.50, default 0.70
  rpNote2DurationSec: number; // 0.25 - 2.50, default 1.00
  rpIntervalDelaySec: number; // 0.15 - 1.50, default 0.55
  rpHarmonicDurationSec: number; // 0.50 - 3.00, default 1.35
  rpAutoAdvance: boolean; // default false
  rpAutoAdvanceDelayMs: number; // 600 - 2500, default 1100

  rpChordQualities: ChordQuality[];
  rpChordVoicing: ChordVoicing;
  rpChordArpSustain: boolean; // default true
  rpChordArpDelayMs: number; // 40 - 500, default 180
  rpChordArpDirection: ArpDirection; // 'up' | 'down' | 'random', default 'up'
  rpChordDurationSec: number; // 0.50 - 3.50, default 1.45
  rpChordInversions: TriadInversion[]; // [0, 1, 2], min 1
  rpTimbre: TimbreId;
}

export interface LabStoreData {
  schemaVersion: 2;
  settings: LabSettings;
  settingsUpdatedAtIso?: string;
  sessions: SessionRecord[];
  singingSessions: SingingSessionRecord[];
  rpSessions: RelativePitchSessionRecord[];
  rhythmSessions: RhythmSessionRecord[];
  coachHistory?: CoachMessage[];
}

export interface PitchClassMetrics {
  pitchClass: PitchClass;
  label: string;
  total: number;
  trueApHits: number;
  misses: number;
  timeouts: number;
  accuracyPct: number;
  meanRtMs: number | null;
  medianRtMs: number | null;
  plusMinusOneDriftCount: number;
}

export interface BucketMetrics {
  key: string;
  label: string;
  total: number;
  hits: number;
  misses: number;
  timeouts: number;
  accuracyPct: number;
  meanRtMs: number | null;
}

export interface AcMixupStats {
  aToC: number;
  cToA: number;
  total: number;
  byOctave: Record<OctaveBucket, number>;
  pianoTotal: number;
  nonPianoTotal: number;
}

export interface AggregatedMetrics {
  totalTrials: number;
  trueApHits: number;
  misses: number;
  timeouts: number;
  overallAccuracyPct: number;
  trueApHitRatePct: number;
  meanRtMs: number | null;
  medianRtMs: number | null;
  hitMeanRtMs: number | null;
  hitMedianRtMs: number | null;
  plusMinusOneDriftCount: number;
  randomMissCount: number;
  driftShareOfMissesPct: number;
  extremeOctaveAccuracyPct: number | null;
  extremeOctaveTotal: number;
  nonPianoAccuracyPct: number | null;
  nonPianoTotal: number;
  byPitchClass: PitchClassMetrics[];
  byOctave: Record<OctaveBucket, BucketMetrics>;
  byTimbre: Record<string, BucketMetrics>;
  /** matrix[targetPitchClass][guessedPitchClass] = count */
  confusionMatrix: number[][];
  timeoutByTarget: number[];
  acMixup: AcMixupStats;
}

export interface MasteryDayCheck {
  localDate: string;
  passed: boolean;
  bestAccuracyPct: number;
  bestMeanRtMs: number | null;
  bestExtremeOctavePct: number | null;
  bestNonPianoPct: number | null;
  block4Count: number;
  qualifiedSessionCount: number;
}

export interface TierMasteryStatus {
  tier: TierId;
  unlockedByMastery: boolean;
  currentConsecutiveDays: number;
  longestConsecutiveDays: number;
  requiredDays: 3;
  latestPassingCriteria: {
    accuracyMet: boolean;
    rtMet: boolean;
    extremeOctaveMet: boolean;
    nonPianoMet: boolean;
    oct3Met: boolean;
    oct4Met: boolean;
    oct5Met: boolean;
    pianoMet: boolean;
  };
  recentDays: MasteryDayCheck[];
}
