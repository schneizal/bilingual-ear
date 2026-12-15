import {
  ABS_MAX_MIDI,
  ABS_MIN_MIDI,
  ArpDirection,
  AudioEngineMode,
  ChordQuality,
  ChordVoicing,
  EarWipeStyle,
  EnharmonicConvention,
  INTERVAL_DEFINITIONS,
  IntervalDirection,
  LabSettings,
  LabStoreData,
  MAX_MIDI,
  MIN_MIDI,
  OctaveBucket,
  PitchClass,
  RelativePitchSessionRecord,
  SessionMode,
  SessionRecord,
  SingingSessionRecord,
  SingingTrialResult,
  TierId,
  TimbreSelectionMode,
  TriadInversion,
  TrialOutcome,
  TrialResult,
} from '../types/psychophysics';
import { normalizeTimbreId } from '../storage/labStore';
import {
  buildLabDirectorReport,
  getCircularSemitoneError,
  getLocalDateString,
  getPitchName,
  getTierDefinition,
  midiToNoteLabel,
  midiToOctaveBucket,
  midiToPitchClass,
} from './psychophysics';

// =========================================================================
// RFC-4180 CSV EXPORT & FILE DOWNLOAD HELPERS
// =========================================================================

const CSV_HEADERS = [
  'session_id',
  'local_date',
  'mode',
  'tier',
  'trial_index',
  'target_note',
  'target_midi',
  'octave_bucket',
  'timbre',
  'guessed_note',
  'outcome',
  'reaction_time_ms',
  'cutoff_ms',
  'semitone_error',
  'is_plus_minus_1_drift',
  'singing_cents_error',
  'ear_wipe_ms',
  'qualia_enabled',
] as const;

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportTrialsToCsv(store: LabStoreData): string {
  const conv = store.settings.enharmonicConvention;
  const rows: string[] = [CSV_HEADERS.join(',')];

  // 1. Absolute Pitch Listening & Cold-Boot Sessions
  const sortedApSessions = [...store.sessions].sort((a, b) =>
    a.startedAtIso.localeCompare(b.startedAtIso)
  );
  for (const session of sortedApSessions) {
    for (const t of session.trials) {
      const cells = [
        session.id,
        session.localDate,
        session.mode,
        session.tier,
        t.trialIndex,
        midiToNoteLabel(t.targetMidi, conv),
        t.targetMidi,
        t.octaveBucket,
        normalizeTimbreId(t.timbre),
        t.guessedPitchClass !== null ? getPitchName(t.guessedPitchClass, conv) : '',
        t.outcome,
        t.reactionTimeMs !== null ? t.reactionTimeMs : '',
        t.cutoffMs,
        t.semitoneError !== null ? t.semitoneError : '',
        t.isPlusMinusOneDrift ? 'true' : 'false',
        '',
        t.earWipeMs,
        session.qualiaColorsEnabled ? 'true' : 'false',
      ];
      rows.push(cells.map(escapeCsvCell).join(','));
    }
  }

  // 2. Active Singing AP Sessions
  const sortedSinging = [...store.singingSessions].sort((a, b) =>
    a.startedAtIso.localeCompare(b.startedAtIso)
  );
  for (const session of sortedSinging) {
    for (const t of session.trials) {
      const detectedLabel =
        t.detectedPitchClass !== null
          ? `${getPitchName(t.detectedPitchClass, conv)}${t.detectedOctave ?? ''}`
          : '';
      const cells = [
        session.id,
        session.localDate,
        'ap_singing',
        session.tier,
        t.trialIndex,
        getPitchName(t.targetPitchClass, conv),
        '',
        '',
        'microphone',
        detectedLabel,
        t.outcome,
        t.timeToLockMs !== null ? t.timeToLockMs : '',
        '',
        '',
        'false',
        t.centsError !== null ? t.centsError : '',
        '',
        'false',
      ];
      rows.push(cells.map(escapeCsvCell).join(','));
    }
  }

  return rows.join('\r\n');
}

export function exportLogbookReportTxt(store: LabStoreData): string {
  const tierId = store.settings.activeTier;
  const tierDef = getTierDefinition(tierId);
  const tierSessions = store.sessions.filter(
    (s) => s.tier === tierId && s.mode !== 'cold_boot'
  );
  const allApTrials =
    tierSessions.length > 0
      ? tierSessions.flatMap((s) => s.trials)
      : store.sessions.flatMap((s) => s.trials);
  const scopeLabel =
    tierSessions.length > 0
      ? `${tierDef.name} — All Drills & Verification Blocks`
      : 'All Recorded Sessions';

  return buildLabDirectorReport({
    tierId,
    selectedSession: null,
    allSessions: store.sessions,
    singingSessions: store.singingSessions,
    scopeLabel,
    trials: allApTrials,
    convention: store.settings.enharmonicConvention,
  });
}

export function exportFullBackupJson(store: LabStoreData): string {
  return JSON.stringify(
    {
      type: 'chromalab_full_backup',
      exportedAt: new Date().toISOString(),
      schemaVersion: 2,
      settings: store.settings,
      sessions: store.sessions,
      singingSessions: store.singingSessions,
      rpSessions: store.rpSessions,
    },
    null,
    2
  );
}

export function triggerFileDownload(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// =========================================================================
// SMART IMPORT, MERGE & COACH PRESCRIPTION PARSER
// =========================================================================

export interface PrescriptionDiffItem {
  key: string;
  label: string;
  fromValue: string;
  toValue: string;
}

export interface ParsedPrescription {
  kind: 'prescription';
  note: string;
  settingsPatch: Partial<LabSettings>;
  diffs: PrescriptionDiffItem[];
}

export interface ParsedDataMerge {
  kind: 'data_merge';
  sourceFormat: 'json_backup' | 'csv_trials' | 'txt_embedded_json';
  incomingSessions: SessionRecord[];
  incomingSingingSessions: SingingSessionRecord[];
  incomingRpSessions: RelativePitchSessionRecord[];
  incomingSettings: Partial<LabSettings> | null;
  newApCount: number;
  duplicateApCount: number;
  newSingingCount: number;
  duplicateSingingCount: number;
  newRpCount: number;
  duplicateRpCount: number;
}

export interface ParseErrorResult {
  kind: 'error';
  message: string;
}

export type ImportParseResult =
  | ParsedPrescription
  | ParsedDataMerge
  | ParseErrorResult;

export interface MergeSummary {
  mergedSessionsCount: number;
  skippedDuplicatesCount: number;
  appliedSettings: boolean;
}

const NOTE_NAME_TO_PC: Record<string, PitchClass> = {
  C: 0,
  'B#': 0,
  'C#': 1,
  DB: 1,
  D: 2,
  'D#': 3,
  EB: 3,
  E: 4,
  FB: 4,
  F: 5,
  'E#': 5,
  'F#': 6,
  GB: 6,
  G: 7,
  'G#': 8,
  AB: 8,
  A: 9,
  'A#': 10,
  BB: 10,
  B: 11,
  CB: 11,
};

function parsePitchClassToken(raw: unknown): PitchClass | null {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw <= 11) {
    return raw as PitchClass;
  }
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toUpperCase();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) {
    const n = Number(trimmed);
    if (n >= 0 && n <= 11) return n as PitchClass;
  }
  // Strip trailing octave number if present (e.g. "F#4" -> "F#", "Eb3" -> "EB")
  const match = trimmed.match(/^([A-G][#B]?)(-?\d)?$/);
  if (!match) return null;
  const pc = NOTE_NAME_TO_PC[match[1]];
  return pc !== undefined ? pc : null;
}

function parseNoteLabelToMidi(raw: string): number | null {
  const trimmed = raw.trim().toUpperCase();
  const match = trimmed.match(/^([A-G][#B]?)(-?\d)$/);
  if (!match) return null;
  const pc = NOTE_NAME_TO_PC[match[1]];
  const oct = Number(match[2]);
  if (pc === undefined || !Number.isFinite(oct)) return null;
  return (oct + 1) * 12 + pc;
}

/**
 * Strictly validates and sanitizes a partial LabSettings object from an untrusted
 * Coach Prescription or backup file (preventing out-of-range values or invalid types).
 */
export function sanitizeSettingsPatch(
  raw: Record<string, unknown>,
  current: LabSettings
): Partial<LabSettings> {
  const patch: Partial<LabSettings> = {};

  if (typeof raw.activeTier === 'number' && [1, 2, 3, 4, 5].includes(raw.activeTier)) {
    patch.activeTier = raw.activeTier as TierId;
  }
  if (typeof raw.useCustomPitchPool === 'boolean') {
    patch.useCustomPitchPool = raw.useCustomPitchPool;
  }
  if (Array.isArray(raw.customPitchClasses)) {
    const parsedPcs = Array.from(
      new Set(
        raw.customPitchClasses
          .map(parsePitchClassToken)
          .filter((pc): pc is PitchClass => pc !== null)
      )
    ).sort((a, b) => a - b);
    if (parsedPcs.length >= 2) {
      patch.customPitchClasses = parsedPcs;
      if (raw.useCustomPitchPool === undefined) {
        patch.useCustomPitchPool = true;
      }
    }
  }
  if (raw.enharmonicConvention === 'mixed' || raw.enharmonicConvention === 'sharps') {
    patch.enharmonicConvention = raw.enharmonicConvention as EnharmonicConvention;
  }

  let nextMin = current.minMidi;
  let nextMax = current.maxMidi;
  if (typeof raw.minMidi === 'number' && Number.isFinite(raw.minMidi)) {
    nextMin = Math.max(ABS_MIN_MIDI, Math.min(72, Math.round(raw.minMidi)));
    patch.minMidi = nextMin;
  }
  if (typeof raw.maxMidi === 'number' && Number.isFinite(raw.maxMidi)) {
    nextMax = Math.max(60, Math.min(ABS_MAX_MIDI, Math.round(raw.maxMidi)));
    patch.maxMidi = nextMax;
  }
  if (patch.minMidi !== undefined || patch.maxMidi !== undefined) {
    if (nextMax < nextMin + 12) {
      patch.maxMidi = Math.min(ABS_MAX_MIDI, nextMin + 12);
    }
  }

  if (typeof raw.cutoffEnabled === 'boolean') patch.cutoffEnabled = raw.cutoffEnabled;
  if (typeof raw.cutoffMs === 'number' && Number.isFinite(raw.cutoffMs)) {
    patch.cutoffMs = Math.max(500, Math.min(5000, Math.round(raw.cutoffMs)));
  }
  if (typeof raw.trialCount === 'number' && Number.isFinite(raw.trialCount)) {
    patch.trialCount = Math.max(10, Math.min(100, Math.round(raw.trialCount)));
  }
  if (
    typeof raw.stimulusDurationSec === 'number' &&
    Number.isFinite(raw.stimulusDurationSec)
  ) {
    patch.stimulusDurationSec = Math.max(
      0.25,
      Math.min(3.5, Math.round(raw.stimulusDurationSec * 100) / 100)
    );
  }
  if (typeof raw.hitFeedbackHoldMs === 'number' && Number.isFinite(raw.hitFeedbackHoldMs)) {
    patch.hitFeedbackHoldMs = Math.max(
      100,
      Math.min(2000, Math.round(raw.hitFeedbackHoldMs))
    );
  }
  if (
    typeof raw.missFeedbackHoldMs === 'number' &&
    Number.isFinite(raw.missFeedbackHoldMs)
  ) {
    patch.missFeedbackHoldMs = Math.max(
      200,
      Math.min(3000, Math.round(raw.missFeedbackHoldMs))
    );
  }

  if (typeof raw.earWipeEnabled === 'boolean') patch.earWipeEnabled = raw.earWipeEnabled;
  if (
    raw.earWipeStyle === 'piano_clutter' ||
    raw.earWipeStyle === 'heavy_scramble' ||
    raw.earWipeStyle === 'soft_noise'
  ) {
    patch.earWipeStyle = raw.earWipeStyle as EarWipeStyle;
  }
  if (typeof raw.earWipeMinMs === 'number' && Number.isFinite(raw.earWipeMinMs)) {
    patch.earWipeMinMs = Math.max(400, Math.min(3500, Math.round(raw.earWipeMinMs)));
  }
  if (typeof raw.earWipeMaxMs === 'number' && Number.isFinite(raw.earWipeMaxMs)) {
    patch.earWipeMaxMs = Math.max(
      patch.earWipeMinMs ?? current.earWipeMinMs,
      Math.min(3500, Math.round(raw.earWipeMaxMs))
    );
  }
  if (typeof raw.silentGapMinMs === 'number' && Number.isFinite(raw.silentGapMinMs)) {
    patch.silentGapMinMs = Math.max(50, Math.min(1200, Math.round(raw.silentGapMinMs)));
  }
  if (typeof raw.silentGapMaxMs === 'number' && Number.isFinite(raw.silentGapMaxMs)) {
    patch.silentGapMaxMs = Math.max(
      patch.silentGapMinMs ?? current.silentGapMinMs,
      Math.min(1200, Math.round(raw.silentGapMaxMs))
    );
  }
  if (typeof raw.openingEarWipeBlock2 === 'boolean') {
    patch.openingEarWipeBlock2 = raw.openingEarWipeBlock2;
  }

  if (raw.audioEngineMode === 'sampled' || raw.audioEngineMode === 'synth') {
    patch.audioEngineMode = raw.audioEngineMode as AudioEngineMode;
  }
  if (raw.timbreSelectionMode === 'mixed' || raw.timbreSelectionMode === 'single') {
    patch.timbreSelectionMode = raw.timbreSelectionMode as TimbreSelectionMode;
  }
  if (typeof raw.singleTimbreId === 'string' && raw.singleTimbreId.trim()) {
    patch.singleTimbreId = normalizeTimbreId(raw.singleTimbreId);
  }
  if (Array.isArray(raw.enabledTimbres)) {
    const cleaned = Array.from(
      new Set(
        raw.enabledTimbres
          .map((t) => normalizeTimbreId(String(t)))
          .filter(Boolean)
      )
    );
    if (cleaned.length > 0) patch.enabledTimbres = cleaned;
  }
  if (typeof raw.noteReleaseSec === 'number' && Number.isFinite(raw.noteReleaseSec)) {
    patch.noteReleaseSec = Math.max(
      0.05,
      Math.min(1.5, Math.round(raw.noteReleaseSec * 100) / 100)
    );
  }
  if (typeof raw.noteAttackMs === 'number' && Number.isFinite(raw.noteAttackMs)) {
    patch.noteAttackMs = Math.max(0, Math.min(40, Math.round(raw.noteAttackMs)));
  }
  if (typeof raw.noteVelocity === 'number' && Number.isFinite(raw.noteVelocity)) {
    patch.noteVelocity = Math.max(40, Math.min(127, Math.round(raw.noteVelocity)));
  }
  if (typeof raw.reverbMix === 'number' && Number.isFinite(raw.reverbMix)) {
    patch.reverbMix = Math.max(
      0,
      Math.min(0.45, Math.round(raw.reverbMix * 100) / 100)
    );
  }
  if (typeof raw.singingRefTimbre === 'string' && raw.singingRefTimbre.trim()) {
    patch.singingRefTimbre = normalizeTimbreId(raw.singingRefTimbre);
  }

  if (typeof raw.singingIgnoreOctave === 'boolean') {
    patch.singingIgnoreOctave = raw.singingIgnoreOctave;
  }
  if (
    typeof raw.singingToleranceCents === 'number' &&
    Number.isFinite(raw.singingToleranceCents)
  ) {
    patch.singingToleranceCents = Math.max(
      15,
      Math.min(50, Math.round(raw.singingToleranceCents))
    );
  }
  if (typeof raw.singingHoldMs === 'number' && Number.isFinite(raw.singingHoldMs)) {
    patch.singingHoldMs = Math.max(150, Math.min(600, Math.round(raw.singingHoldMs)));
  }
  if (typeof raw.singingGuidedMeter === 'boolean') {
    patch.singingGuidedMeter = raw.singingGuidedMeter;
  }
  if (typeof raw.singingEarWipe === 'boolean') {
    patch.singingEarWipe = raw.singingEarWipe;
  }

  if (typeof raw.randomWheelRotation === 'boolean') {
    patch.randomWheelRotation = raw.randomWheelRotation;
  }
  if (typeof raw.stillPondPacerEnabled === 'boolean') {
    patch.stillPondPacerEnabled = raw.stillPondPacerEnabled;
  }
  if (typeof raw.formantBadgesEnabled === 'boolean') {
    patch.formantBadgesEnabled = raw.formantBadgesEnabled;
  }
  if (typeof raw.qualiaColorsCalibration === 'boolean') {
    patch.qualiaColorsCalibration = raw.qualiaColorsCalibration;
  }
  if (typeof raw.qualiaColorsDrill === 'boolean') {
    patch.qualiaColorsDrill = raw.qualiaColorsDrill;
  }
  if (typeof raw.qualiaColorsVerification === 'boolean') {
    patch.qualiaColorsVerification = raw.qualiaColorsVerification;
  }
  if (
    typeof raw.calibrationMinutes === 'number' &&
    Number.isFinite(raw.calibrationMinutes)
  ) {
    patch.calibrationMinutes = Math.max(
      1,
      Math.min(10, Math.round(raw.calibrationMinutes))
    );
  }
  if (
    typeof raw.resetBreakMinutes === 'number' &&
    Number.isFinite(raw.resetBreakMinutes)
  ) {
    patch.resetBreakMinutes = Math.max(
      1,
      Math.min(10, Math.round(raw.resetBreakMinutes))
    );
  }
  if (raw.theme === 'dark' || raw.theme === 'light') {
    patch.theme = raw.theme;
  }

  if (Array.isArray(raw.rpIntervals)) {
    const cleanInts = Array.from(
      new Set(
        raw.rpIntervals
          .map(Number)
          .filter((n) => Number.isInteger(n) && n >= 0 && n <= 24)
      )
    ).sort((a, b) => a - b);
    if (cleanInts.length > 0) patch.rpIntervals = cleanInts;
  }
  if (
    raw.rpDirection === 'ascending' ||
    raw.rpDirection === 'descending' ||
    raw.rpDirection === 'harmonic' ||
    raw.rpDirection === 'mixed'
  ) {
    patch.rpDirection = raw.rpDirection as IntervalDirection;
  }
  if (Array.isArray(raw.rpChordQualities)) {
    const validQ = new Set<ChordQuality>(['major', 'minor', 'diminished', 'augmented']);
    const cleanQ = Array.from(
      new Set(
        raw.rpChordQualities
          .map((q) => String(q).toLowerCase() as ChordQuality)
          .filter((q) => validQ.has(q))
      )
    );
    if (cleanQ.length > 0) patch.rpChordQualities = cleanQ;
  }
  if (
    raw.rpChordVoicing === 'arpeggiated' ||
    raw.rpChordVoicing === 'blocked' ||
    raw.rpChordVoicing === 'mixed'
  ) {
    patch.rpChordVoicing = raw.rpChordVoicing as ChordVoicing;
  }
  if (typeof raw.rpIntervalOverlapSustain === 'boolean') {
    patch.rpIntervalOverlapSustain = raw.rpIntervalOverlapSustain;
  }
  if (typeof raw.rpNote1DurationSec === 'number' && Number.isFinite(raw.rpNote1DurationSec)) {
    patch.rpNote1DurationSec = Math.max(
      0.25,
      Math.min(2.5, Math.round(raw.rpNote1DurationSec * 100) / 100)
    );
  }
  if (typeof raw.rpNote2DurationSec === 'number' && Number.isFinite(raw.rpNote2DurationSec)) {
    patch.rpNote2DurationSec = Math.max(
      0.25,
      Math.min(2.5, Math.round(raw.rpNote2DurationSec * 100) / 100)
    );
  }
  if (typeof raw.rpIntervalDelaySec === 'number' && Number.isFinite(raw.rpIntervalDelaySec)) {
    patch.rpIntervalDelaySec = Math.max(
      0.15,
      Math.min(1.5, Math.round(raw.rpIntervalDelaySec * 100) / 100)
    );
  }
  if (
    typeof raw.rpHarmonicDurationSec === 'number' &&
    Number.isFinite(raw.rpHarmonicDurationSec)
  ) {
    patch.rpHarmonicDurationSec = Math.max(
      0.5,
      Math.min(3.0, Math.round(raw.rpHarmonicDurationSec * 100) / 100)
    );
  }
  if (typeof raw.rpAutoAdvance === 'boolean') {
    patch.rpAutoAdvance = raw.rpAutoAdvance;
  }
  if (
    typeof raw.rpAutoAdvanceDelayMs === 'number' &&
    Number.isFinite(raw.rpAutoAdvanceDelayMs)
  ) {
    patch.rpAutoAdvanceDelayMs = Math.max(
      600,
      Math.min(2500, Math.round(raw.rpAutoAdvanceDelayMs))
    );
  }
  if (typeof raw.rpChordArpSustain === 'boolean') {
    patch.rpChordArpSustain = raw.rpChordArpSustain;
  }
  if (typeof raw.rpChordArpDelayMs === 'number' && Number.isFinite(raw.rpChordArpDelayMs)) {
    patch.rpChordArpDelayMs = Math.max(40, Math.min(500, Math.round(raw.rpChordArpDelayMs)));
  }
  if (
    raw.rpChordArpDirection === 'up' ||
    raw.rpChordArpDirection === 'down' ||
    raw.rpChordArpDirection === 'random'
  ) {
    patch.rpChordArpDirection = raw.rpChordArpDirection as ArpDirection;
  }
  if (typeof raw.rpChordDurationSec === 'number' && Number.isFinite(raw.rpChordDurationSec)) {
    patch.rpChordDurationSec = Math.max(
      0.5,
      Math.min(3.5, Math.round(raw.rpChordDurationSec * 100) / 100)
    );
  }
  if (Array.isArray(raw.rpChordInversions)) {
    const cleanInvs = Array.from(
      new Set(
        raw.rpChordInversions
          .map(Number)
          .filter((n): n is TriadInversion => n === 0 || n === 1 || n === 2)
      )
    ).sort((a, b) => a - b);
    if (cleanInvs.length > 0) patch.rpChordInversions = cleanInvs;
  }
  if (typeof raw.rpTimbre === 'string' && raw.rpTimbre.trim()) {
    patch.rpTimbre = normalizeTimbreId(raw.rpTimbre);
  }

  return patch;
}

const SETTING_LABELS: Partial<Record<keyof LabSettings, string>> = {
  activeTier: 'Active Tier',
  useCustomPitchPool: 'Custom Pitch Pool',
  customPitchClasses: 'Custom Pitch Notes',
  enharmonicConvention: 'Enharmonic Naming',
  minMidi: 'Min Pitch',
  maxMidi: 'Max Pitch',
  cutoffEnabled: 'RT Cutoff Enabled',
  cutoffMs: 'RT Cutoff (ms)',
  trialCount: 'Trials per Block',
  stimulusDurationSec: 'Sustain Duration (s)',
  hitFeedbackHoldMs: 'Hit Hold (ms)',
  missFeedbackHoldMs: 'Miss Hold (ms)',
  earWipeEnabled: 'Ear-Wipe Enabled',
  earWipeStyle: 'Ear-Wipe Style',
  earWipeMinMs: 'Ear-Wipe Min (ms)',
  earWipeMaxMs: 'Ear-Wipe Max (ms)',
  silentGapMinMs: 'Silent Gap Min (ms)',
  silentGapMaxMs: 'Silent Gap Max (ms)',
  openingEarWipeBlock2: 'Opening Ear-Wipe (Block 2)',
  audioEngineMode: 'Audio Engine Mode',
  timbreSelectionMode: 'Instrument Pool Mode',
  singleTimbreId: 'Single Instrument Voice',
  enabledTimbres: 'Active Timbres / Packs',
  noteReleaseSec: 'Release Tail (s)',
  noteAttackMs: 'Attack Softness (ms)',
  noteVelocity: 'Note Velocity',
  reverbMix: 'Room Reverb Mix',
  singingIgnoreOctave: 'Singing Ignore Octave',
  singingToleranceCents: 'Singing Tolerance (±¢)',
  singingHoldMs: 'Singing Hold (ms)',
  singingGuidedMeter: 'Singing Guided Meter',
  singingEarWipe: 'Singing Ear-Wipe',
  singingRefTimbre: 'Singing Reference Voice',
  randomWheelRotation: 'Random Wheel Rotation',
  stillPondPacerEnabled: 'Still Pond 2-Beat Pacer',
  formantBadgesEnabled: 'Vowel Formant Badges',
  qualiaColorsCalibration: 'Qualia (Calibration)',
  qualiaColorsDrill: 'Qualia (Drill)',
  qualiaColorsVerification: 'Qualia (Verification)',
  calibrationMinutes: 'Calibration Timer (min)',
  resetBreakMinutes: 'Reset Break Timer (min)',
  theme: 'Theme',
  rpIntervals: 'RP Intervals',
  rpDirection: 'RP Direction',
  rpIntervalOverlapSustain: 'RP Sustain Note 1 Through Note 2',
  rpNote1DurationSec: 'RP Note 1 Duration (s)',
  rpNote2DurationSec: 'RP Note 2 Duration (s)',
  rpIntervalDelaySec: 'RP Inter-Note Delay (s)',
  rpHarmonicDurationSec: 'RP Harmonic Duration (s)',
  rpAutoAdvance: 'RP Auto-Advance',
  rpAutoAdvanceDelayMs: 'RP Auto-Advance Delay (ms)',
  rpChordQualities: 'RP Triad Qualities',
  rpChordVoicing: 'RP Triad Voicing',
  rpChordArpSustain: 'RP Sustain Arpeggiated Notes',
  rpChordArpDelayMs: 'RP Arpeggio Roll Speed (ms)',
  rpChordArpDirection: 'RP Arpeggio Direction',
  rpChordDurationSec: 'RP Chord Sustain (s)',
  rpChordInversions: 'RP Active Triad Inversions',
  rpTimbre: 'RP Voice',
};

function formatSettingVal(
  key: keyof LabSettings,
  val: unknown,
  conv: EnharmonicConvention
): string {
  if (key === 'customPitchClasses' && Array.isArray(val)) {
    return val.map((pc) => getPitchName(pc as PitchClass, conv)).join(', ');
  }
  if ((key === 'minMidi' || key === 'maxMidi') && typeof val === 'number') {
    return `${midiToNoteLabel(val, conv)} (${val})`;
  }
  if (key === 'earWipeStyle') {
    if (val === 'piano_clutter') return 'Piano Clutter';
    if (val === 'heavy_scramble') return 'Heavy Scramble';
    if (val === 'soft_noise') return 'Soft Noise';
  }
  if (key === 'rpIntervals' && Array.isArray(val)) {
    return val
      .map(
        (semi) =>
          INTERVAL_DEFINITIONS.find((d) => d.semitones === semi)?.shortLabel ??
          String(semi)
      )
      .join(', ');
  }
  if (key === 'enabledTimbres' && Array.isArray(val)) {
    return val.join(', ');
  }
  if (typeof val === 'boolean') return val ? 'ON' : 'OFF';
  if (Array.isArray(val)) return val.join(', ');
  return String(val ?? '—');
}

export function buildPrescriptionDiffs(
  current: LabSettings,
  patch: Partial<LabSettings>
): PrescriptionDiffItem[] {
  const conv = patch.enharmonicConvention ?? current.enharmonicConvention;
  const diffs: PrescriptionDiffItem[] = [];
  for (const k of Object.keys(patch) as (keyof LabSettings)[]) {
    diffs.push({
      key: k,
      label: SETTING_LABELS[k] ?? k,
      fromValue: formatSettingVal(k, current[k], conv),
      toValue: formatSettingVal(k, patch[k], conv),
    });
  }
  return diffs;
}

/**
 * Extracts JSON objects from raw JSON text or fenced Markdown ```json ... ``` blocks
 * inside `.txt` reports or chatbot responses.
 */
function extractJsonCandidates(rawText: string): { obj: unknown; fromFence: boolean }[] {
  const trimmed = rawText.trim();
  const candidates: { obj: unknown; fromFence: boolean }[] = [];

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      candidates.push({ obj: JSON.parse(trimmed), fromFence: false });
      return candidates;
    } catch {
      // Fall through to fence/object extraction
    }
  }

  const fenceRegex = /```(?:json)?\s*([\s\S]*?)```/gi;
  let match: RegExpExecArray | null;
  while ((match = fenceRegex.exec(rawText)) !== null) {
    try {
      candidates.push({ obj: JSON.parse(match[1].trim()), fromFence: true });
    } catch {
      // Ignore malformed fence
    }
  }

  // Fallback: locate outermost {...} block in pasted chatbot text
  if (candidates.length === 0) {
    const firstBrace = rawText.indexOf('{');
    const lastBrace = rawText.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        candidates.push({
          obj: JSON.parse(rawText.slice(firstBrace, lastBrace + 1)),
          fromFence: true,
        });
      } catch {
        // Not valid JSON
      }
    }
  }

  return candidates;
}

/**
 * Strict RFC-4180 CSV parser supporting quoted commas, doubled quotes, and CRLF/LF.
 */
function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let field = '';
  let inQuotes = false;

  const clean = text.replace(/^\uFEFF/, ''); // strip UTF-8 BOM if present

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(field);
        field = '';
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && clean[i + 1] === '\n') i += 1;
        currentRow.push(field);
        if (currentRow.some((c) => c.trim() !== '')) {
          rows.push(currentRow);
        }
        currentRow = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }

  if (field.length > 0 || currentRow.length > 0) {
    currentRow.push(field);
    if (currentRow.some((c) => c.trim() !== '')) {
      rows.push(currentRow);
    }
  }

  return rows;
}

function parseCsvToSessions(
  csvText: string,
  existingStore: LabStoreData
): ImportParseResult {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    return { kind: 'error', message: 'CSV file is empty or missing trial rows.' };
  }

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const idx = (name: string) => headers.indexOf(name);

  const iSessionId = idx('session_id');
  const iLocalDate = idx('local_date');
  const iMode = idx('mode');
  const iTier = idx('tier');
  const iTrialIndex = idx('trial_index');
  const iTargetNote = idx('target_note');
  const iTargetMidi = idx('target_midi');
  const iOctaveBucket = idx('octave_bucket');
  const iTimbre = idx('timbre');
  const iGuessedNote = idx('guessed_note');
  const iOutcome = idx('outcome');
  const iRt = idx('reaction_time_ms');
  const iCutoff = idx('cutoff_ms');
  const iSemitoneErr = idx('semitone_error');
  const iDrift = idx('is_plus_minus_1_drift');
  const iSingingCents = idx('singing_cents_error');
  const iEarWipe = idx('ear_wipe_ms');
  const iQualia = idx('qualia_enabled');

  if (iSessionId === -1 || iMode === -1 || (iTargetNote === -1 && iTargetMidi === -1)) {
    return {
      kind: 'error',
      message:
        'Unrecognized CSV format. Expected ChromaLab AP columns (session_id, local_date, mode, target_note/target_midi).',
    };
  }

  const apMap = new Map<string, SessionRecord>();
  const singMap = new Map<string, SingingSessionRecord>();

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const get = (col: number) => (col >= 0 && col < row.length ? row[col].trim() : '');

    const sessionId = get(iSessionId);
    const modeRaw = get(iMode);
    if (!sessionId || !modeRaw) continue;

    const localDate = get(iLocalDate) || getLocalDateString();
    const tierNum = Number(get(iTier));
    const tier: TierId = [1, 2, 3, 4, 5].includes(tierNum) ? (tierNum as TierId) : 1;
    const trialIndex = Number(get(iTrialIndex)) || 0;
    const timestampIso = `${localDate}T12:00:00.000Z`;

    if (modeRaw === 'ap_singing') {
      const targetPc = parsePitchClassToken(get(iTargetNote));
      if (targetPc === null) continue;
      const guessedStr = get(iGuessedNote);
      const detectedPc = parsePitchClassToken(guessedStr);
      const octMatch = guessedStr.match(/(-?\d)$/);
      const detectedOctave = octMatch ? Number(octMatch[1]) : null;
      const centsRaw = get(iSingingCents);
      const centsError = centsRaw !== '' && Number.isFinite(Number(centsRaw)) ? Number(centsRaw) : null;
      const rtRaw = get(iRt);
      const timeToLockMs = rtRaw !== '' && Number.isFinite(Number(rtRaw)) ? Number(rtRaw) : null;
      const outcome = get(iOutcome) === 'hit' ? 'hit' : 'skipped';

      const existing = singMap.get(sessionId) ?? {
        id: sessionId,
        tier,
        localDate,
        startedAtIso: timestampIso,
        completedAtIso: timestampIso,
        ignoreOctave: true,
        toleranceCents: 35,
        holdMs: 300,
        guidedMeter: true,
        trials: [],
      };
      const trial: SingingTrialResult = {
        trialIndex,
        targetPitchClass: targetPc,
        detectedPitchClass: detectedPc,
        detectedOctave,
        centsError,
        timeToLockMs,
        outcome,
        timestampIso,
      };
      existing.trials.push(trial);
      singMap.set(sessionId, existing);
      continue;
    }

    const mode: SessionMode =
      modeRaw === 'block4_verification'
        ? 'block4_verification'
        : modeRaw === 'cold_boot'
          ? 'cold_boot'
          : 'block2_drill';

    const midiFromCol = Number(get(iTargetMidi));
    const parsedMidi =
      Number.isFinite(midiFromCol) && midiFromCol >= ABS_MIN_MIDI && midiFromCol <= ABS_MAX_MIDI
        ? Math.round(midiFromCol)
        : parseNoteLabelToMidi(get(iTargetNote));
    if (parsedMidi === null) continue;

    const targetPc = midiToPitchClass(parsedMidi);
    const guessedPc = parsePitchClassToken(get(iGuessedNote));
    const outcomeRaw = get(iOutcome);
    const outcome: TrialOutcome =
      outcomeRaw === 'hit' || outcomeRaw === 'miss' || outcomeRaw === 'timeout'
        ? outcomeRaw
        : guessedPc === null
          ? 'timeout'
          : guessedPc === targetPc
            ? 'hit'
            : 'miss';

    const rtRaw = get(iRt);
    const reactionTimeMs =
      rtRaw !== '' && Number.isFinite(Number(rtRaw)) ? Math.round(Number(rtRaw)) : null;
    const cutoffRaw = Number(get(iCutoff));
    const cutoffMs = Number.isFinite(cutoffRaw) && cutoffRaw > 0 ? Math.round(cutoffRaw) : 1200;
    const earWipeRaw = Number(get(iEarWipe));
    const earWipeMs = Number.isFinite(earWipeRaw) && earWipeRaw >= 0 ? Math.round(earWipeRaw) : 0;
    const qualiaEnabled = get(iQualia).toLowerCase() === 'true';

    const rawBucket = get(iOctaveBucket);
    const octaveBucket: OctaveBucket =
      rawBucket === 'oct3' || rawBucket === 'oct4' || rawBucket === 'oct5_6'
        ? rawBucket
        : midiToOctaveBucket(parsedMidi);

    const semitoneRaw = get(iSemitoneErr);
    const semitoneError =
      semitoneRaw !== '' && Number.isFinite(Number(semitoneRaw))
        ? Math.round(Number(semitoneRaw))
        : guessedPc !== null
          ? getCircularSemitoneError(targetPc, guessedPc)
          : null;

    const driftCol = get(iDrift).toLowerCase();
    const isPlusMinusOneDrift =
      driftCol === 'true' ||
      (driftCol === '' && outcome === 'miss' && semitoneError !== null && Math.abs(semitoneError) === 1);

    const existing = apMap.get(sessionId) ?? {
      id: sessionId,
      mode,
      tier,
      localDate,
      startedAtIso: timestampIso,
      completedAtIso: timestampIso,
      cutoffMs,
      cutoffEnabled: true,
      wheelRotationDeg: 0,
      qualiaColorsEnabled: qualiaEnabled,
      earWipeEnabled: earWipeMs > 0 || mode === 'cold_boot',
      minMidi: MIN_MIDI,
      maxMidi: MAX_MIDI,
      isCustomPool: false,
      trials: [],
    };

    const trial: TrialResult = {
      trialIndex,
      targetPitchClass: targetPc,
      targetMidi: parsedMidi,
      octaveBucket,
      timbre: normalizeTimbreId(get(iTimbre) || 'grand_piano'),
      guessedPitchClass: guessedPc,
      reactionTimeMs,
      cutoffMs,
      outcome,
      semitoneError,
      isPlusMinusOneDrift,
      earWipeMs,
      silentGapMs: 0,
      timestampIso,
    };
    existing.trials.push(trial);
    apMap.set(sessionId, existing);
  }

  const incomingSessions = Array.from(apMap.values());
  const incomingSingingSessions = Array.from(singMap.values());

  if (incomingSessions.length === 0 && incomingSingingSessions.length === 0) {
    return {
      kind: 'error',
      message: 'No valid ChromaLab AP trial rows could be reconstructed from this CSV.',
    };
  }

  return buildMergePreview(
    'csv_trials',
    incomingSessions,
    incomingSingingSessions,
    [],
    null,
    existingStore
  );
}

function buildMergePreview(
  sourceFormat: ParsedDataMerge['sourceFormat'],
  incomingSessions: SessionRecord[],
  incomingSingingSessions: SingingSessionRecord[],
  incomingRpSessions: RelativePitchSessionRecord[],
  incomingSettings: Partial<LabSettings> | null,
  existingStore: LabStoreData
): ParsedDataMerge {
  const existingApIds = new Set(existingStore.sessions.map((s) => s.id));
  const existingSingIds = new Set(existingStore.singingSessions.map((s) => s.id));
  const existingRpIds = new Set(existingStore.rpSessions.map((s) => s.id));

  let newApCount = 0;
  let duplicateApCount = 0;
  for (const s of incomingSessions) {
    if (existingApIds.has(s.id)) duplicateApCount += 1;
    else newApCount += 1;
  }

  let newSingingCount = 0;
  let duplicateSingingCount = 0;
  for (const s of incomingSingingSessions) {
    if (existingSingIds.has(s.id)) duplicateSingingCount += 1;
    else newSingingCount += 1;
  }

  let newRpCount = 0;
  let duplicateRpCount = 0;
  for (const s of incomingRpSessions) {
    if (existingRpIds.has(s.id)) duplicateRpCount += 1;
    else newRpCount += 1;
  }

  return {
    kind: 'data_merge',
    sourceFormat,
    incomingSessions,
    incomingSingingSessions,
    incomingRpSessions,
    incomingSettings,
    newApCount,
    duplicateApCount,
    newSingingCount,
    duplicateSingingCount,
    newRpCount,
    duplicateRpCount,
  };
}

/**
 * Universal smart importer for `.json`, `.csv`, `.txt`, and pasted Coach Prescriptions.
 */
export function parseImportedPayload(
  rawText: string,
  existingStore: LabStoreData,
  fileName?: string
): ImportParseResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { kind: 'error', message: 'Input is empty. Choose a file or paste text first.' };
  }

  const lowerName = (fileName ?? '').toLowerCase();
  const looksLikeCsv =
    lowerName.endsWith('.csv') ||
    trimmed.toLowerCase().startsWith('session_id,local_date,mode');

  if (looksLikeCsv) {
    return parseCsvToSessions(trimmed, existingStore);
  }

  const jsonCandidates = extractJsonCandidates(trimmed);
  for (const { obj, fromFence } of jsonCandidates) {
    if (!obj || typeof obj !== 'object') continue;
    const rec = obj as Record<string, unknown>;

    // 1. Coach Prescription Schema
    if (
      rec.type === 'chromalab_prescription' &&
      rec.settingsPatch &&
      typeof rec.settingsPatch === 'object'
    ) {
      const sanitized = sanitizeSettingsPatch(
        rec.settingsPatch as Record<string, unknown>,
        existingStore.settings
      );
      if (Object.keys(sanitized).length === 0) {
        return {
          kind: 'error',
          message:
            'Coach Prescription detected, but settingsPatch contained no valid ChromaLab settings keys.',
        };
      }
      return {
        kind: 'prescription',
        note:
          typeof rec.note === 'string' && rec.note.trim()
            ? rec.note.trim()
            : 'Lab Director protocol adjustment ready for review.',
        settingsPatch: sanitized,
        diffs: buildPrescriptionDiffs(existingStore.settings, sanitized),
      };
    }

    // 2. Full Backup JSON (or embedded backup in .txt)
    if (
      Array.isArray(rec.sessions) ||
      Array.isArray(rec.singingSessions) ||
      Array.isArray(rec.rpSessions)
    ) {
      const incomingAp: SessionRecord[] = Array.isArray(rec.sessions)
        ? (rec.sessions as SessionRecord[])
            .filter((s) => s && typeof s.id === 'string' && Array.isArray(s.trials))
            .map((s) => ({
              ...s,
              trials: s.trials.map((t) => ({
                ...t,
                timbre: normalizeTimbreId(String(t.timbre)),
              })),
            }))
        : [];

      const incomingSinging: SingingSessionRecord[] = Array.isArray(rec.singingSessions)
        ? (rec.singingSessions as SingingSessionRecord[]).filter(
            (s) => s && typeof s.id === 'string' && Array.isArray(s.trials)
          )
        : [];

      const incomingRp: RelativePitchSessionRecord[] = Array.isArray(rec.rpSessions)
        ? (rec.rpSessions as RelativePitchSessionRecord[]).filter(
            (s) => s && typeof s.id === 'string'
          )
        : [];

      const incomingSettings =
        rec.settings && typeof rec.settings === 'object'
          ? sanitizeSettingsPatch(
              rec.settings as Record<string, unknown>,
              existingStore.settings
            )
          : null;

      return buildMergePreview(
        fromFence ? 'txt_embedded_json' : 'json_backup',
        incomingAp,
        incomingSinging,
        incomingRp,
        incomingSettings && Object.keys(incomingSettings).length > 0
          ? incomingSettings
          : null,
        existingStore
      );
    }

    // 3. Report summary JSON (friendly guidance if user uploads a .txt summary report)
    if (
      typeof rec.instrument === 'string' &&
      (rec.instrument.toLowerCase().includes('chromalab') ||
        rec.instrument.toLowerCase().includes('bilingual ear')) &&
      rec.summary
    ) {
      return {
        kind: 'error',
        message:
          'This file is a summary-only Logbook Report (for pasting to your Lab Director chatbot). To merge trial records between devices, upload a Full Backup (.JSON) or Trials (.CSV), or paste a Coach Prescription JSON.',
      };
    }
  }

  // Fallback attempt as CSV if not matched as JSON
  if (trimmed.includes(',') && trimmed.includes('\n')) {
    return parseCsvToSessions(trimmed, existingStore);
  }

  return {
    kind: 'error',
    message:
      'Could not find a ChromaLab Backup (.json), Trials (.csv), or Coach Prescription JSON block in the uploaded file/text.',
  };
}

/**
 * Pure merge function that appends non-duplicate sessions by ID without touching existing records.
 */
export function mergeDataIntoStore(
  currentStore: LabStoreData,
  parsed: ParsedDataMerge,
  applyIncomingSettings: boolean
): { nextStore: LabStoreData; summary: MergeSummary } {
  const existingApIds = new Set(currentStore.sessions.map((s) => s.id));
  const existingSingIds = new Set(currentStore.singingSessions.map((s) => s.id));
  const existingRpIds = new Set(currentStore.rpSessions.map((s) => s.id));

  const newAp = parsed.incomingSessions.filter((s) => !existingApIds.has(s.id));
  const newSing = parsed.incomingSingingSessions.filter((s) => !existingSingIds.has(s.id));
  const newRp = parsed.incomingRpSessions.filter((s) => !existingRpIds.has(s.id));

  const mergedSessionsCount = newAp.length + newSing.length + newRp.length;
  const skippedDuplicatesCount =
    parsed.duplicateApCount + parsed.duplicateSingingCount + parsed.duplicateRpCount;

  const nextSettings: LabSettings =
    applyIncomingSettings && parsed.incomingSettings
      ? { ...currentStore.settings, ...parsed.incomingSettings }
      : currentStore.settings;

  return {
    nextStore: {
      ...currentStore,
      settings: nextSettings,
      sessions: [...currentStore.sessions, ...newAp],
      singingSessions: [...currentStore.singingSessions, ...newSing],
      rpSessions: [...currentStore.rpSessions, ...newRp],
    },
    summary: {
      mergedSessionsCount,
      skippedDuplicatesCount,
      appliedSettings: Boolean(applyIncomingSettings && parsed.incomingSettings),
    },
  };
}

export const COACH_PRESCRIPTION_EXAMPLE = `{
  "type": "chromalab_prescription",
  "note": "Tighten RT cutoff to 1,100 ms and focus on non-piano timbres for Tier 1 consolidation.",
  "settingsPatch": {
    "activeTier": 1,
    "useCustomPitchPool": false,
    "cutoffMs": 1100,
    "enabledTimbres": ["bowed_string", "woodwind_clarinet", "plucked_harp"],
    "openingEarWipeBlock2": true
  }
}`;
