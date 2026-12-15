import React from 'react';
import { ArrowRight, Play, RotateCw, SlidersHorizontal, Volume2 } from 'lucide-react';
import { dspEngine } from '../audio/dspEngine';
import {
  ABS_MAX_MIDI,
  ABS_MIN_MIDI,
  ALL_INTERVAL_SEMITONES,
  CHORD_QUALITY_LABELS,
  COMPOUND_INTERVAL_SEMITONES,
  ChordQuality,
  ChordVoicing,
  DIATONIC_INTERVAL_SEMITONES,
  INTERVAL_DEFINITIONS,
  IntervalDefinition,
  IntervalDirection,
  LabSettings,
  MAJOR_MINOR_SIMPLE_SEMITONES,
  RelativePitchSessionRecord,
  RelativePitchTrialResult,
  SIMPLE_INTERVAL_SEMITONES,
} from '../types/psychophysics';
import { getLocalDateString, midiToNoteLabel } from '../utils/psychophysics';
import { generateSessionId } from '../storage/labStore';

interface RelativePitchViewProps {
  mode: 'rp_intervals' | 'rp_chords';
  settings: LabSettings;
  onUpdateSettings: (patch: Partial<LabSettings>) => void;
  onRecordRpTrial: (session: RelativePitchSessionRecord) => void;
}

interface IntervalQuestion {
  lowMidi: number;
  highMidi: number;
  semitones: number;
  shortLabel: string;
  name: string;
  direction: Exclude<IntervalDirection, 'mixed'>;
}

interface ChordQuestion {
  rootMidi: number;
  midis: number[];
  quality: ChordQuality;
  inversionLabel: string;
  voicing: Exclude<ChordVoicing, 'mixed'>;
}

const CHORD_FORMULAS: Record<ChordQuality, [number, number, number]> = {
  major: [0, 4, 7],
  minor: [0, 3, 7],
  diminished: [0, 3, 6],
  augmented: [0, 4, 8],
};

interface IntervalPreset {
  id: string;
  label: string;
  semitones: readonly number[];
}

const INTERVAL_PRESETS: readonly IntervalPreset[] = [
  { id: 'simple', label: 'Simple (P1–P8)', semitones: SIMPLE_INTERVAL_SEMITONES },
  { id: 'compound', label: 'Compound (m9–P15)', semitones: COMPOUND_INTERVAL_SEMITONES },
  { id: 'all', label: 'All 25 (P1–P15)', semitones: ALL_INTERVAL_SEMITONES },
  { id: 'diatonic', label: 'Diatonic', semitones: DIATONIC_INTERVAL_SEMITONES },
  { id: 'major_minor', label: 'Major / Minor', semitones: MAJOR_MINOR_SIMPLE_SEMITONES },
];

const DIRECTION_OPTIONS: ReadonlyArray<{ id: IntervalDirection; label: string }> = [
  { id: 'ascending', label: 'Asc' },
  { id: 'descending', label: 'Desc' },
  { id: 'harmonic', label: 'Harm' },
  { id: 'mixed', label: 'Mixed' },
];

function setsMatch(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  return b.every((v) => a.includes(v));
}

export const RelativePitchView: React.FC<RelativePitchViewProps> = ({
  mode,
  settings,
  onUpdateSettings,
  onRecordRpTrial,
}) => {
  const [intervalQ, setIntervalQ] = React.useState<IntervalQuestion | null>(null);
  const [chordQ, setChordQ] = React.useState<ChordQuestion | null>(null);
  const [answered, setAnswered] = React.useState<{
    guessed: string;
    correct: boolean;
  } | null>(null);
  const [sessionTrials, setSessionTrials] = React.useState<RelativePitchTrialResult[]>([]);
  const [showCustomPicker, setShowCustomPicker] = React.useState<boolean>(false);

  const sessionIdRef = React.useRef<string>(generateSessionId('rp'));
  const autoAdvanceTimerRef = React.useRef<number | null>(null);
  const conv = settings.enharmonicConvention;

  const clearAutoAdvanceTimer = React.useCallback(() => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    clearAutoAdvanceTimer();
    setIntervalQ(null);
    setChordQ(null);
    setAnswered(null);
    setSessionTrials([]);
    sessionIdRef.current = generateSessionId('rp');
    return () => {
      clearAutoAdvanceTimer();
      dspEngine.stopAll(0.015);
    };
  }, [mode, clearAutoAdvanceTimer]);

  const activeIntervalDefs = React.useMemo(
    () =>
      INTERVAL_DEFINITIONS.filter((i) => settings.rpIntervals.includes(i.semitones)),
    [settings.rpIntervals]
  );

  const simpleActiveDefs = React.useMemo(
    () => activeIntervalDefs.filter((i) => i.group === 'simple'),
    [activeIntervalDefs]
  );

  const compoundActiveDefs = React.useMemo(
    () => activeIntervalDefs.filter((i) => i.group === 'compound'),
    [activeIntervalDefs]
  );

  const simpleAllDefs = React.useMemo(
    () => INTERVAL_DEFINITIONS.filter((i) => i.group === 'simple'),
    []
  );

  const compoundAllDefs = React.useMemo(
    () => INTERVAL_DEFINITIONS.filter((i) => i.group === 'compound'),
    []
  );

  const toggleIntervalInPool = React.useCallback(
    (semitones: number) => {
      const current = settings.rpIntervals;
      const exists = current.includes(semitones);
      if (exists && current.length <= 2) return;
      const next = exists
        ? current.filter((s) => s !== semitones)
        : [...current, semitones].sort((a, b) => a - b);
      onUpdateSettings({ rpIntervals: next });
    },
    [onUpdateSettings, settings.rpIntervals]
  );

  const playIntervalWithSettings = React.useCallback(
    (q: IntervalQuestion) => {
      dspEngine.playInterval(q.lowMidi, q.highMidi, settings.rpTimbre, q.direction, {
        overlapSustain: settings.rpIntervalOverlapSustain,
        note1DurationSec: settings.rpNote1DurationSec,
        note2DurationSec: settings.rpNote2DurationSec,
        delaySec: settings.rpIntervalDelaySec,
        harmonicDurationSec: settings.rpHarmonicDurationSec,
      });
    },
    [
      settings.rpHarmonicDurationSec,
      settings.rpIntervalDelaySec,
      settings.rpIntervalOverlapSustain,
      settings.rpNote1DurationSec,
      settings.rpNote2DurationSec,
      settings.rpTimbre,
    ]
  );

  const playChordWithSettings = React.useCallback(
    (q: ChordQuestion) => {
      dspEngine.playChord(q.midis, settings.rpTimbre, q.voicing, {
        arpSustain: settings.rpChordArpSustain,
        arpDelayMs: settings.rpChordArpDelayMs,
        arpDirection: settings.rpChordArpDirection,
        chordDurationSec: settings.rpChordDurationSec,
      });
    },
    [
      settings.rpChordArpDelayMs,
      settings.rpChordArpDirection,
      settings.rpChordArpSustain,
      settings.rpChordDurationSec,
      settings.rpTimbre,
    ]
  );

  const nextIntervalQuestion = React.useCallback(() => {
    clearAutoAdvanceTimer();
    dspEngine.unlock();
    const pool =
      activeIntervalDefs.length > 0 ? activeIntervalDefs : INTERVAL_DEFINITIONS;
    const picked = pool[Math.floor(Math.random() * pool.length)];

    let minRoot = settings.minMidi;
    let maxRoot = settings.maxMidi - picked.semitones;
    if (maxRoot < minRoot) {
      // Safely widen temporary range so compound intervals (up to P15 / 24 semitones) always play accurately
      minRoot = Math.max(ABS_MIN_MIDI, Math.min(minRoot, ABS_MAX_MIDI - picked.semitones));
      maxRoot = Math.max(minRoot, Math.min(ABS_MAX_MIDI - picked.semitones, Math.max(settings.maxMidi - picked.semitones, minRoot + 12)));
    }
    const lowMidi = Math.floor(minRoot + Math.random() * (maxRoot - minRoot + 1));
    const highMidi = lowMidi + picked.semitones;

    const dirs: Exclude<IntervalDirection, 'mixed'>[] = [
      'ascending',
      'descending',
      'harmonic',
    ];
    const dir =
      settings.rpDirection === 'mixed'
        ? dirs[Math.floor(Math.random() * dirs.length)]
        : settings.rpDirection;

    const q: IntervalQuestion = {
      lowMidi,
      highMidi,
      semitones: picked.semitones,
      shortLabel: picked.shortLabel,
      name: picked.name,
      direction: dir,
    };

    setIntervalQ(q);
    setAnswered(null);
    playIntervalWithSettings(q);
  }, [
    activeIntervalDefs,
    clearAutoAdvanceTimer,
    playIntervalWithSettings,
    settings.maxMidi,
    settings.minMidi,
    settings.rpDirection,
  ]);

  const nextChordQuestion = React.useCallback(() => {
    clearAutoAdvanceTimer();
    dspEngine.unlock();
    const qualities: ChordQuality[] =
      settings.rpChordQualities.length > 0
        ? settings.rpChordQualities
        : ['major', 'minor'];
    const quality = qualities[Math.floor(Math.random() * qualities.length)];
    const formula = CHORD_FORMULAS[quality];

    // Comfortable middle chord register within user range
    const lowBound = Math.max(settings.minMidi, 48);
    const highBound = Math.min(settings.maxMidi - 12, 68);
    const rootMidi = Math.floor(
      lowBound + Math.random() * Math.max(1, highBound - lowBound + 1)
    );

    // Pick strictly from active user-selected Triad Inversions
    const invPool =
      settings.rpChordInversions.length > 0 ? settings.rpChordInversions : [0, 1, 2];
    const inv = invPool[Math.floor(Math.random() * invPool.length)];
    let midis = formula.map((semi) => rootMidi + semi);
    let inversionLabel = 'Root position';
    if (inv === 1) {
      midis = [midis[1], midis[2], midis[0] + 12];
      inversionLabel = '1st inversion';
    } else if (inv === 2) {
      midis = [midis[2], midis[0] + 12, midis[1] + 12];
      inversionLabel = '2nd inversion';
    }

    const voicings: Exclude<ChordVoicing, 'mixed'>[] = ['arpeggiated', 'blocked'];
    const voicing =
      settings.rpChordVoicing === 'mixed'
        ? voicings[Math.floor(Math.random() * voicings.length)]
        : settings.rpChordVoicing;

    const q: ChordQuestion = {
      rootMidi,
      midis,
      quality,
      inversionLabel,
      voicing,
    };

    setChordQ(q);
    setAnswered(null);
    playChordWithSettings(q);
  }, [
    clearAutoAdvanceTimer,
    playChordWithSettings,
    settings.maxMidi,
    settings.minMidi,
    settings.rpChordInversions,
    settings.rpChordQualities,
    settings.rpChordVoicing,
  ]);

  const handleReplay = () => {
    clearAutoAdvanceTimer();
    dspEngine.unlock();
    if (mode === 'rp_intervals' && intervalQ) {
      playIntervalWithSettings(intervalQ);
    } else if (mode === 'rp_chords' && chordQ) {
      playChordWithSettings(chordQ);
    }
  };

  const recordAnswer = (targetLabel: string, guessedLabel: string, correct: boolean) => {
    clearAutoAdvanceTimer();
    const trial: RelativePitchTrialResult = {
      exercise: mode === 'rp_intervals' ? 'intervals' : 'chords',
      targetLabel,
      guessedLabel,
      correct,
      timestampIso: new Date().toISOString(),
    };
    const nextTrials = [...sessionTrials, trial];
    setSessionTrials(nextTrials);
    setAnswered({ guessed: guessedLabel, correct });

    const correctCount = nextTrials.filter((t) => t.correct).length;
    onRecordRpTrial({
      id: sessionIdRef.current,
      exercise: trial.exercise,
      localDate: getLocalDateString(),
      timestampIso: new Date().toISOString(),
      total: nextTrials.length,
      correct: correctCount,
      trials: nextTrials,
    });

    if (settings.rpAutoAdvance) {
      autoAdvanceTimerRef.current = window.setTimeout(() => {
        autoAdvanceTimerRef.current = null;
        if (mode === 'rp_intervals') {
          nextIntervalQuestion();
        } else {
          nextChordQuestion();
        }
      }, settings.rpAutoAdvanceDelayMs);
    }
  };

  const correctCount = sessionTrials.filter((t) => t.correct).length;
  const accuracy =
    sessionTrials.length > 0
      ? Math.round((correctCount / sessionTrials.length) * 100)
      : 0;

  return (
    <div className="mx-auto max-w-4xl px-5 sm:px-8 py-6 space-y-6">
      {/* Open Exercise Stage */}
      <div className="space-y-6">
        <div className="pb-4 border-b border-zinc-900/[0.06] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="text-lg font-bold text-zinc-900 dark:text-white">
              {mode === 'rp_intervals' ? 'Intervals' : 'Chords'}
            </h1>
            <span className="tabular-nums text-xs font-semibold px-2.5 py-1 rounded-full bg-zinc-900/[0.05] dark:bg-white/[0.06] text-zinc-700 dark:text-slate-200">
              {correctCount}/{sessionTrials.length} ({accuracy}%)
            </span>
          </div>

          {mode === 'rp_intervals' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex p-0.5 rounded-full bg-zinc-900/[0.05] dark:bg-white/[0.06]">
                {DIRECTION_OPTIONS.map((opt) => {
                  const active = settings.rpDirection === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateSettings({ rpDirection: opt.id })}
                      className={`px-2.5 py-1 text-xs rounded-full transition-colors cursor-pointer ${
                        active
                          ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                          : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setShowCustomPicker((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer shrink-0 ${
                  showCustomPicker
                    ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                    : 'bg-zinc-900/[0.045] dark:bg-white/[0.06] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.1]'
                }`}
              >
                <SlidersHorizontal className="w-3 h-3" />
                Select ({activeIntervalDefs.length})
              </button>
            </div>
          )}
        </div>

        {/* Interval Pool Presets & Optional Customizer */}
        {mode === 'rp_intervals' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {INTERVAL_PRESETS.map((preset) => {
                const active = setsMatch(settings.rpIntervals, preset.semitones);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ rpIntervals: [...preset.semitones] })
                    }
                    className={`px-3 py-1.5 text-xs rounded-full transition-colors cursor-pointer ${
                      active
                        ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                        : 'bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-900/[0.08] dark:hover:bg-white/[0.09]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {showCustomPicker && (
              <div className="py-3.5 border-y border-zinc-900/[0.07] dark:border-white/[0.07] space-y-3">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    Simple (P1 – P8)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {simpleAllDefs.map((intv) => {
                      const on = settings.rpIntervals.includes(intv.semitones);
                      return (
                        <button
                          key={intv.semitones}
                          type="button"
                          onClick={() => toggleIntervalInPool(intv.semitones)}
                          title={intv.name}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            on
                              ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214]'
                              : 'bg-zinc-900/[0.04] dark:bg-white/[0.045] text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          {intv.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    Compound (m9 – P15)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {compoundAllDefs.map((intv) => {
                      const on = settings.rpIntervals.includes(intv.semitones);
                      return (
                        <button
                          key={intv.semitones}
                          type="button"
                          onClick={() => toggleIntervalInPool(intv.semitones)}
                          title={intv.name}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            on
                              ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214]'
                              : 'bg-zinc-900/[0.04] dark:bg-white/[0.045] text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          {intv.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Open Play / Replay / Feedback Area */}
        <div className="py-6 text-center space-y-4">
          {mode === 'rp_intervals' ? (
            !intervalQ ? (
              <button
                type="button"
                onClick={nextIntervalQuestion}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-semibold bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                Play Interval
              </button>
            ) : (
              <>
                <div className="text-xs text-zinc-500 dark:text-slate-400 tabular-nums">
                  {answered
                    ? `${midiToNoteLabel(intervalQ.lowMidi, conv)} → ${midiToNoteLabel(intervalQ.highMidi, conv)}`
                    : intervalQ.direction}
                </div>
                <div
                  className={`text-2xl font-bold ${
                    !answered
                      ? 'text-zinc-900 dark:text-white'
                      : answered.correct
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {answered
                    ? answered.correct
                      ? `${intervalQ.name} (${intervalQ.shortLabel})`
                      : `Answer: ${intervalQ.name} (${intervalQ.shortLabel})`
                    : 'Choose Interval'}
                </div>
                <div className="flex items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handleReplay}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium bg-zinc-900/[0.06] dark:bg-white/[0.07] text-zinc-800 dark:text-slate-200 hover:bg-zinc-900/[0.1] dark:hover:bg-white/[0.12] cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    Replay
                  </button>
                  {answered && (
                    <button
                      type="button"
                      onClick={nextIntervalQuestion}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-xs font-semibold bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 cursor-pointer"
                    >
                      Next
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </>
            )
          ) : !chordQ ? (
            <button
              type="button"
              onClick={nextChordQuestion}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-semibold bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 cursor-pointer"
            >
              <Volume2 className="w-4 h-4" />
              Play Chord
            </button>
          ) : (
            <>
              <div className="text-xs text-zinc-500 dark:text-slate-400 tabular-nums">
                {answered
                  ? `${midiToNoteLabel(chordQ.rootMidi, conv)} ${CHORD_QUALITY_LABELS[chordQ.quality]} · ${chordQ.inversionLabel}`
                  : chordQ.voicing}
              </div>
              <div
                className={`text-2xl font-bold ${
                  !answered
                    ? 'text-zinc-900 dark:text-white'
                    : answered.correct
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {answered
                  ? answered.correct
                    ? `${CHORD_QUALITY_LABELS[chordQ.quality]}`
                    : `Answer: ${CHORD_QUALITY_LABELS[chordQ.quality]}`
                  : 'Choose Chord'}
              </div>
              <div className="flex items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleReplay}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium bg-zinc-900/[0.06] dark:bg-white/[0.07] text-zinc-800 dark:text-slate-200 hover:bg-zinc-900/[0.1] dark:hover:bg-white/[0.12] cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  Replay
                </button>
                {answered && (
                  <button
                    type="button"
                    onClick={nextChordQuestion}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-xs font-semibold bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 cursor-pointer"
                  >
                    Next
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* Soft Borderless Choice Grid */}
        {mode === 'rp_intervals' ? (
          (() => {
            const renderIntervalButtons = (list: IntervalDefinition[]) => (
              <div
                className={
                  activeIntervalDefs.length > 13
                    ? 'grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2'
                    : 'grid grid-cols-3 sm:grid-cols-4 gap-2.5'
                }
              >
                {list.map((intv) => {
                  const disabled = !intervalQ || Boolean(answered);
                  const isTrueAnswer = answered && intervalQ?.shortLabel === intv.shortLabel;
                  const isWrongPick =
                    answered && !answered.correct && answered.guessed === intv.shortLabel;

                  return (
                    <button
                      key={intv.semitones}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        if (!intervalQ || answered) return;
                        recordAnswer(
                          intervalQ.shortLabel,
                          intv.shortLabel,
                          intv.semitones === intervalQ.semitones
                        );
                      }}
                      className={`${
                        activeIntervalDefs.length > 13 ? 'py-2.5 px-2' : 'py-3.5 px-2'
                      } rounded-2xl text-center transition-colors cursor-pointer disabled:cursor-default ${
                        isTrueAnswer
                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-200 ring-1 ring-emerald-500/50'
                          : isWrongPick
                            ? 'bg-rose-500/20 text-rose-700 dark:text-rose-200 ring-1 ring-rose-500/50'
                            : 'bg-zinc-900/[0.04] dark:bg-white/[0.045] text-zinc-900 dark:text-white hover:bg-zinc-900/[0.08] dark:hover:bg-white/[0.09] disabled:opacity-45'
                      }`}
                    >
                      <div className="text-sm font-bold">{intv.shortLabel}</div>
                      <div className="text-[11px] text-zinc-500 dark:text-slate-400 mt-0.5 truncate">
                        {intv.name}
                      </div>
                    </button>
                  );
                })}
              </div>
            );

            if (simpleActiveDefs.length > 0 && compoundActiveDefs.length > 0) {
              return (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                      Simple (P1 – P8)
                    </div>
                    {renderIntervalButtons(simpleActiveDefs)}
                  </div>
                  <div className="space-y-2 pt-3 border-t border-zinc-900/[0.06] dark:border-white/[0.06]">
                    <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                      Compound (m9 – P15)
                    </div>
                    {renderIntervalButtons(compoundActiveDefs)}
                  </div>
                </div>
              );
            }

            return renderIntervalButtons(activeIntervalDefs);
          })()
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {settings.rpChordQualities.map((q) => {
              const disabled = !chordQ || Boolean(answered);
              const isTrueAnswer = answered && chordQ?.quality === q;
              const isWrongPick = answered && !answered.correct && answered.guessed === q;

              return (
                <button
                  key={q}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    if (!chordQ || answered) return;
                    recordAnswer(chordQ.quality, q, q === chordQ.quality);
                  }}
                  className={`py-5 px-4 rounded-2xl text-base font-semibold transition-colors cursor-pointer disabled:cursor-default ${
                    isTrueAnswer
                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-200 ring-1 ring-emerald-500/50'
                      : isWrongPick
                        ? 'bg-rose-500/20 text-rose-700 dark:text-rose-200 ring-1 ring-rose-500/50'
                        : 'bg-zinc-900/[0.04] dark:bg-white/[0.045] text-zinc-900 dark:text-white hover:bg-zinc-900/[0.08] dark:hover:bg-white/[0.09] disabled:opacity-45'
                  }`}
                >
                  {CHORD_QUALITY_LABELS[q]}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
