import {
  ABS_MAX_MIDI,
  ABS_MIN_MIDI,
  ArpDirection,
  AudioEngineMode,
  CoachMessage,
  DEFAULT_QUALIA_PALETTE,
  EarWipeStyle,
  LabSettings,
  LabStoreData,
  LegacyTimbreId,
  MAX_MIDI,
  MIN_MIDI,
  PitchClass,
  RelativePitchSessionRecord,
  RhythmSessionRecord,
  SessionRecord,
  SingingSessionRecord,
  TimbreId,
  TimbreSelectionMode,
  TriadInversion,
  TrialResult,
} from '../types/psychophysics';
import { isPackNonPiano } from './soundPackDb';

const STORAGE_KEY_V2 = 'chromalab_ap_v2';
const STORAGE_KEY_V1 = 'chromalab_ap_v1';

export const DEFAULT_SETTINGS: LabSettings = {
  activeTier: 1,
  useCustomPitchPool: false,
  customPitchClasses: [5, 9, 1],
  enharmonicConvention: 'mixed',
  minMidi: MIN_MIDI, // 48 (C3)
  maxMidi: MAX_MIDI, // 84 (C6)

  cutoffEnabled: true,
  cutoffMs: 1200,
  trialCount: 48,
  stimulusDurationSec: 0.92,
  hitFeedbackHoldMs: 500,
  missFeedbackHoldMs: 3000,

  earWipeEnabled: true,
  earWipeStyle: 'piano_clutter',
  earWipeMinMs: 1400,
  earWipeMaxMs: 1850,
  silentGapMinMs: 360,
  silentGapMaxMs: 560,
  openingEarWipeBlock2: false,

  audioEngineMode: 'sampled',
  timbreSelectionMode: 'mixed',
  singleTimbreId: 'grand_piano',
  enabledTimbres: [
    'grand_piano',
    'bowed_string',
    'woodwind_clarinet',
    'plucked_harp',
  ],
  masterVolume: 0.85,
  noteReleaseSec: 0.35,
  noteAttackMs: 4,
  noteVelocity: 100,
  reverbMix: 0.16,

  singingIgnoreOctave: true,
  singingToleranceCents: 35,
  singingHoldMs: 300,
  singingGuidedMeter: false,
  singingEarWipe: true,
  singingRefTimbre: 'grand_piano',

  randomWheelRotation: false,
  stillPondPacerEnabled: true,
  formantBadgesEnabled: true,
  qualiaColorsCalibration: true,
  qualiaColorsDrill: false,
  qualiaColorsVerification: false,
  qualiaPalette: { ...DEFAULT_QUALIA_PALETTE },
  calibrationMinutes: 3,
  resetBreakMinutes: 2,
  theme: 'dark',

  rpIntervals: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  rpDirection: 'ascending',
  rpIntervalOverlapSustain: true,
  rpNote1DurationSec: 0.7,
  rpNote2DurationSec: 1.0,
  rpIntervalDelaySec: 0.55,
  rpHarmonicDurationSec: 1.35,
  rpAutoAdvance: false,
  rpAutoAdvanceDelayMs: 1100,

  rpChordQualities: ['major', 'minor'],
  rpChordVoicing: 'mixed',
  rpChordArpSustain: true,
  rpChordArpDelayMs: 180,
  rpChordArpDirection: 'up',
  rpChordDurationSec: 1.45,
  rpChordInversions: [0, 1, 2],
  rpTimbre: 'grand_piano',
};

export function normalizeTimbreId(raw: string): TimbreId {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'fm_epiano' || trimmed === 'grand_piano') {
    return 'grand_piano';
  }
  if (trimmed === 'bowed_string' || trimmed === 'studio_violin') {
    return 'bowed_string';
  }
  if (trimmed === 'woodwind_clarinet' || trimmed === 'studio_clarinet') {
    return 'woodwind_clarinet';
  }
  if (trimmed === 'plucked_harp' || trimmed === 'studio_harp') {
    return 'plucked_harp';
  }
  if (trimmed === 'concert_flute') {
    return 'studio_flute';
  }
  // Preserve bundled or custom IndexedDB pack identifiers
  return trimmed;
}

export function isLabCertifiedConfig(settings: LabSettings): boolean {
  const pianoEnabledCount = settings.enabledTimbres.filter(
    (t) => !isPackNonPiano(t)
  ).length;
  const nonPianoEnabledCount = settings.enabledTimbres.filter((t) =>
    isPackNonPiano(t)
  ).length;
  return (
    !settings.useCustomPitchPool &&
    settings.timbreSelectionMode === 'mixed' &&
    settings.minMidi === MIN_MIDI &&
    settings.maxMidi >= 83 &&
    settings.cutoffEnabled &&
    settings.cutoffMs <= 1200 &&
    settings.earWipeEnabled &&
    !settings.qualiaColorsVerification &&
    pianoEnabledCount >= 1 &&
    nonPianoEnabledCount >= 1 &&
    settings.trialCount >= 40 &&
    settings.trialCount <= 50
  );
}

export function createDefaultStore(): LabStoreData {
  return {
    schemaVersion: 2,
    settings: {
      ...DEFAULT_SETTINGS,
      customPitchClasses: [...DEFAULT_SETTINGS.customPitchClasses],
      enabledTimbres: [...DEFAULT_SETTINGS.enabledTimbres],
      qualiaPalette: { ...DEFAULT_QUALIA_PALETTE },
      rpIntervals: [...DEFAULT_SETTINGS.rpIntervals],
      rpChordQualities: [...DEFAULT_SETTINGS.rpChordQualities],
      rpChordInversions: [...DEFAULT_SETTINGS.rpChordInversions],
    },
    sessions: [],
    singingSessions: [],
    rpSessions: [],
    rhythmSessions: [],
    coachHistory: [],
  };
}

export function normalizeSession(raw: SessionRecord): SessionRecord {
  const normalizedTrials: TrialResult[] = (raw.trials ?? []).map((t) => ({
    ...t,
    timbre: normalizeTimbreId(t.timbre as LegacyTimbreId),
  }));

  return {
    ...raw,
    cutoffEnabled: raw.cutoffEnabled ?? true,
    earWipeEnabled: raw.earWipeEnabled ?? true,
    minMidi: raw.minMidi ?? MIN_MIDI,
    maxMidi: raw.maxMidi ?? MAX_MIDI,
    isCustomPool: raw.isCustomPool ?? false,
    trials: normalizedTrials,
  };
}

function clampNum(val: unknown, fallback: number, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function mergeSettingsWithDefaults(
  rawSettings?: Partial<LabSettings> | null
): LabSettings {
  const mergedSettings: LabSettings = {
    ...DEFAULT_SETTINGS,
    ...(rawSettings ?? {}),
    qualiaPalette: {
      ...DEFAULT_QUALIA_PALETTE,
      ...(rawSettings?.qualiaPalette ?? {}),
    },
  };

  // Preserve built-in, bundled, and custom pack IDs
  const cleanedTimbres = Array.isArray(mergedSettings.enabledTimbres)
    ? Array.from(
        new Set(
          mergedSettings.enabledTimbres
            .map((t) => normalizeTimbreId(String(t)))
            .filter(Boolean)
        )
      )
    : [...DEFAULT_SETTINGS.enabledTimbres];
  mergedSettings.enabledTimbres =
    cleanedTimbres.length > 0 ? cleanedTimbres : [...DEFAULT_SETTINGS.enabledTimbres];
  mergedSettings.rpTimbre = normalizeTimbreId(String(mergedSettings.rpTimbre));
  mergedSettings.singingRefTimbre = normalizeTimbreId(
    String(mergedSettings.singingRefTimbre || 'grand_piano')
  );

  const engineMode = mergedSettings.audioEngineMode;
  mergedSettings.audioEngineMode =
    engineMode === 'synth' || engineMode === 'sampled'
      ? (engineMode as AudioEngineMode)
      : 'sampled';

  const selMode = mergedSettings.timbreSelectionMode;
  mergedSettings.timbreSelectionMode =
    selMode === 'single' || selMode === 'mixed'
      ? (selMode as TimbreSelectionMode)
      : 'mixed';
  mergedSettings.singleTimbreId = normalizeTimbreId(
    String(mergedSettings.singleTimbreId || 'grand_piano')
  );

  mergedSettings.minMidi = Math.round(
    clampNum(mergedSettings.minMidi, MIN_MIDI, ABS_MIN_MIDI, 72)
  );
  mergedSettings.maxMidi = Math.round(
    clampNum(
      mergedSettings.maxMidi,
      MAX_MIDI,
      mergedSettings.minMidi + 12,
      ABS_MAX_MIDI
    )
  );
  mergedSettings.cutoffMs = Math.round(
    clampNum(mergedSettings.cutoffMs, 1200, 500, 5000)
  );
  mergedSettings.trialCount = Math.round(
    clampNum(mergedSettings.trialCount, 48, 10, 100)
  );
  mergedSettings.stimulusDurationSec =
    Math.round(clampNum(mergedSettings.stimulusDurationSec, 0.92, 0.25, 3.5) * 100) /
    100;
  mergedSettings.hitFeedbackHoldMs = Math.round(
    clampNum(mergedSettings.hitFeedbackHoldMs, 500, 100, 2000)
  );
  mergedSettings.missFeedbackHoldMs = Math.round(
    clampNum(mergedSettings.missFeedbackHoldMs, 3000, 200, 3000)
  );
  // Upgrade untouched legacy 650–850 ms ear-wipe defaults to the stronger piano-clutter baseline
  const isUntouchedLegacyWipe =
    rawSettings &&
    rawSettings.earWipeStyle === undefined &&
    rawSettings.earWipeMinMs === 650 &&
    rawSettings.earWipeMaxMs === 850;
  const rawWipeStyle = rawSettings?.earWipeStyle;
  mergedSettings.earWipeStyle =
    rawWipeStyle === 'piano_clutter' ||
    rawWipeStyle === 'heavy_scramble' ||
    rawWipeStyle === 'soft_noise'
      ? (rawWipeStyle as EarWipeStyle)
      : 'piano_clutter';
  mergedSettings.earWipeMinMs = isUntouchedLegacyWipe
    ? DEFAULT_SETTINGS.earWipeMinMs
    : Math.round(clampNum(mergedSettings.earWipeMinMs, DEFAULT_SETTINGS.earWipeMinMs, 400, 3500));
  mergedSettings.earWipeMaxMs = isUntouchedLegacyWipe
    ? DEFAULT_SETTINGS.earWipeMaxMs
    : Math.round(
        clampNum(
          mergedSettings.earWipeMaxMs,
          DEFAULT_SETTINGS.earWipeMaxMs,
          mergedSettings.earWipeMinMs,
          3500
        )
      );
  mergedSettings.silentGapMinMs = Math.round(
    clampNum(mergedSettings.silentGapMinMs, 360, 50, 1200)
  );
  mergedSettings.silentGapMaxMs = Math.round(
    clampNum(mergedSettings.silentGapMaxMs, 560, mergedSettings.silentGapMinMs, 1200)
  );
  mergedSettings.masterVolume = clampNum(mergedSettings.masterVolume, 0.85, 0.2, 1.0);
  mergedSettings.noteReleaseSec =
    Math.round(clampNum(mergedSettings.noteReleaseSec, 0.35, 0.05, 1.5) * 100) / 100;
  mergedSettings.noteAttackMs = Math.round(
    clampNum(mergedSettings.noteAttackMs, 4, 0, 40)
  );
  mergedSettings.noteVelocity = Math.round(
    clampNum(mergedSettings.noteVelocity, 100, 40, 127)
  );
  mergedSettings.reverbMix =
    Math.round(clampNum(mergedSettings.reverbMix, 0.16, 0, 0.45) * 100) / 100;

  mergedSettings.singingToleranceCents = Math.round(
    clampNum(mergedSettings.singingToleranceCents, 35, 15, 50)
  );
  mergedSettings.singingHoldMs = Math.round(
    clampNum(mergedSettings.singingHoldMs, 300, 150, 600)
  );
  mergedSettings.stillPondPacerEnabled =
    typeof mergedSettings.stillPondPacerEnabled === 'boolean'
      ? mergedSettings.stillPondPacerEnabled
      : true;
  mergedSettings.formantBadgesEnabled =
    typeof mergedSettings.formantBadgesEnabled === 'boolean'
      ? mergedSettings.formantBadgesEnabled
      : true;
  mergedSettings.calibrationMinutes = Math.round(
    clampNum(mergedSettings.calibrationMinutes, 3, 1, 10)
  );
  mergedSettings.resetBreakMinutes = Math.round(
    clampNum(mergedSettings.resetBreakMinutes, 2, 1, 10)
  );

  // Relative Pitch Interval & Chord Articulation clamping
  mergedSettings.rpIntervalOverlapSustain =
    typeof mergedSettings.rpIntervalOverlapSustain === 'boolean'
      ? mergedSettings.rpIntervalOverlapSustain
      : true;
  mergedSettings.rpNote1DurationSec =
    Math.round(clampNum(mergedSettings.rpNote1DurationSec, 0.7, 0.25, 2.5) * 100) /
    100;
  mergedSettings.rpNote2DurationSec =
    Math.round(clampNum(mergedSettings.rpNote2DurationSec, 1.0, 0.25, 2.5) * 100) /
    100;
  mergedSettings.rpIntervalDelaySec =
    Math.round(clampNum(mergedSettings.rpIntervalDelaySec, 0.55, 0.15, 1.5) * 100) /
    100;
  mergedSettings.rpHarmonicDurationSec =
    Math.round(clampNum(mergedSettings.rpHarmonicDurationSec, 1.35, 0.5, 3.0) * 100) /
    100;
  mergedSettings.rpAutoAdvance = Boolean(mergedSettings.rpAutoAdvance);
  mergedSettings.rpAutoAdvanceDelayMs = Math.round(
    clampNum(mergedSettings.rpAutoAdvanceDelayMs, 1100, 600, 2500)
  );

  mergedSettings.rpChordArpSustain =
    typeof mergedSettings.rpChordArpSustain === 'boolean'
      ? mergedSettings.rpChordArpSustain
      : true;
  mergedSettings.rpChordArpDelayMs = Math.round(
    clampNum(mergedSettings.rpChordArpDelayMs, 180, 40, 500)
  );
  const arpDir = mergedSettings.rpChordArpDirection;
  mergedSettings.rpChordArpDirection =
    arpDir === 'up' || arpDir === 'down' || arpDir === 'random'
      ? (arpDir as ArpDirection)
      : 'up';
  mergedSettings.rpChordDurationSec =
    Math.round(clampNum(mergedSettings.rpChordDurationSec, 1.45, 0.5, 3.5) * 100) /
    100;

  if (Array.isArray(mergedSettings.rpChordInversions)) {
    const cleanInvs = Array.from(
      new Set(
        mergedSettings.rpChordInversions
          .map(Number)
          .filter((n): n is TriadInversion => n === 0 || n === 1 || n === 2)
      )
    ).sort((a, b) => a - b);
    mergedSettings.rpChordInversions = cleanInvs.length > 0 ? cleanInvs : [0, 1, 2];
  } else {
    mergedSettings.rpChordInversions = [0, 1, 2];
  }

  if (
    !Array.isArray(mergedSettings.customPitchClasses) ||
    mergedSettings.customPitchClasses.length < 2
  ) {
    mergedSettings.customPitchClasses = [5, 9, 1] as PitchClass[];
  }
  if (Array.isArray(mergedSettings.rpIntervals)) {
    const cleanIntervals = Array.from(
      new Set(
        mergedSettings.rpIntervals
          .map(Number)
          .filter((n) => Number.isInteger(n) && n >= 0 && n <= 24)
      )
    ).sort((a, b) => a - b);
    mergedSettings.rpIntervals =
      cleanIntervals.length > 0 ? cleanIntervals : [...DEFAULT_SETTINGS.rpIntervals];
  } else {
    mergedSettings.rpIntervals = [...DEFAULT_SETTINGS.rpIntervals];
  }
  if (
    !Array.isArray(mergedSettings.rpChordQualities) ||
    mergedSettings.rpChordQualities.length === 0
  ) {
    mergedSettings.rpChordQualities = ['major', 'minor'];
  }

  return mergedSettings;
}

export function loadLabStore(): LabStoreData {
  try {
    const rawV2 = window.localStorage.getItem(STORAGE_KEY_V2);
    const rawV1 = !rawV2 ? window.localStorage.getItem(STORAGE_KEY_V1) : null;
    const raw = rawV2 ?? rawV1;
    if (!raw) return createDefaultStore();

    const parsed = JSON.parse(raw) as Partial<LabStoreData> & {
      settings?: Partial<LabSettings>;
    };
    if (!parsed || typeof parsed !== 'object') return createDefaultStore();

    const mergedSettings = mergeSettingsWithDefaults(parsed.settings);

    const validSessions: SessionRecord[] = Array.isArray(parsed.sessions)
      ? parsed.sessions
          .filter(
            (s): s is SessionRecord =>
              Boolean(s) && typeof s.id === 'string' && Array.isArray(s.trials)
          )
          .map(normalizeSession)
      : [];

    const singingSessions: SingingSessionRecord[] = Array.isArray(parsed.singingSessions)
      ? parsed.singingSessions.filter(
          (s): s is SingingSessionRecord =>
            Boolean(s) && typeof s.id === 'string' && Array.isArray(s.trials)
        )
      : [];

    const rpSessions: RelativePitchSessionRecord[] = Array.isArray(parsed.rpSessions)
      ? parsed.rpSessions.filter(
          (s): s is RelativePitchSessionRecord => Boolean(s) && typeof s.id === 'string'
        )
      : [];

    const rhythmSessions: RhythmSessionRecord[] = Array.isArray(parsed.rhythmSessions)
      ? parsed.rhythmSessions.filter(
          (s): s is RhythmSessionRecord => Boolean(s) && typeof s.id === 'string'
        )
      : [];

    const coachHistory: CoachMessage[] = Array.isArray(parsed.coachHistory)
      ? parsed.coachHistory.filter(
          (m): m is CoachMessage =>
            Boolean(m) &&
            typeof m.id === 'string' &&
            (m.role === 'user' || m.role === 'assistant') &&
            typeof m.content === 'string'
        )
      : [];

    const store: LabStoreData = {
      schemaVersion: 2,
      settings: mergedSettings,
      ...(typeof parsed.settingsUpdatedAtIso === 'string'
        ? { settingsUpdatedAtIso: parsed.settingsUpdatedAtIso }
        : {}),
      sessions: validSessions,
      singingSessions,
      rpSessions,
      rhythmSessions,
      coachHistory,
    };

    if (rawV1 && !rawV2) {
      saveLabStore(store);
    }

    return store;
  } catch {
    return createDefaultStore();
  }
}

export function saveLabStore(data: LabStoreData): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function clearLabStore(): LabStoreData {
  const fresh = createDefaultStore();
  saveLabStore(fresh);
  return fresh;
}

export function generateSessionId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}
