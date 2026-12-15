import React from 'react';
import {
  ArrowLeftRight,
  Play,
  RotateCcw,
  SkipForward,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { rhythmAudio } from '../audio/rhythmAudio';
import { generateSessionId } from '../storage/labStore';
import { AppRoute, LabSettings } from '../types/psychophysics';
import {
  PolyrhythmRatioId,
  PulseSubdivision,
  RhythmFocusId,
  RhythmGradeResult,
  RhythmLevel,
  RhythmMode,
  RhythmPattern,
  RhythmSessionRecord,
  RhythmStrictness,
  TimeSignatureId,
} from '../types/rhythm';
import { getLocalDateString, isTypingInFormField } from '../utils/psychophysics';
import {
  buildPolyrhythmCycle,
  CANONICAL_POLYRHYTHM_PAIRS,
  generateRhythmPattern,
  getAttackOnsetsMs,
  gradeRhythmPerformance,
  POLYRHYTHM_RATIOS,
  RHYTHM_FOCUS_LABELS,
  RHYTHM_LEVEL_LABELS,
  STRICTNESS_TOLERANCE_MS,
  swapPolyrhythmRatio,
  TIME_SIGNATURES,
} from '../utils/rhythmEngine';
import { RhythmNotation } from './RhythmNotation';

interface RhythmLabViewProps {
  mode: RhythmMode;
  settings: LabSettings;
  onSaveRhythmSession: (session: RhythmSessionRecord) => void;
  onNavigate: (route: AppRoute) => void;
}

type TapEchoStage = 'idle' | 'count_in' | 'listening' | 'tapping' | 'graded';

const MODE_TABS: ReadonlyArray<{ id: RhythmMode; label: string }> = [
  { id: 'rhythm_tap', label: 'Tap' },
  { id: 'rhythm_echo', label: 'Echo' },
  { id: 'rhythm_pulse', label: 'Pulse & Gap' },
  { id: 'rhythm_poly', label: 'Polyrhythm' },
];

const TIME_SIG_ORDER: readonly TimeSignatureId[] = [
  '4/4',
  '3/4',
  '2/4',
  '2/2',
  '3/8',
  '6/8',
  '9/8',
  '12/8',
  '5/4',
  '5/8',
  '7/8',
  '7/4',
];

const RHYTHM_FOCUS_ORDER: readonly RhythmFocusId[] = [
  'all',
  'core',
  'eighths',
  'dotted',
  'syncopation',
  'sixteenths',
  'triplets',
  'quintuplets',
  'sextuplets',
  'thirtyseconds',
];

const PULSE_SUBDIVISIONS: ReadonlyArray<{ id: PulseSubdivision; label: string }> = [
  { id: 'whole', label: 'Whole' },
  { id: 'half', label: 'Half' },
  { id: 'quarter', label: 'Quarter' },
  { id: 'eighth', label: 'Eighth' },
  { id: 'triplet', label: 'Triplet' },
  { id: 'sixteenth', label: '16th' },
  { id: 'quintuplet', label: '5-let' },
  { id: 'sextuplet', label: '6-let' },
  { id: 'septuplet', label: '7-let' },
  { id: 'offbeat', label: '2 & 4' },
  { id: 'upbeat', label: '& Upbeat' },
  { id: 'dotted_eighth', label: 'Dotted 8th' },
  { id: 'swing', label: 'Swing' },
];

const PULSE_BEATS_OPTIONS = [2, 3, 4, 5, 6, 7] as const;
const PULSE_BARS_ON_OPTIONS = [1, 2, 3, 4] as const;
const PULSE_BARS_OFF_OPTIONS = [1, 2, 3, 4, 8] as const;

function formatBiasLabel(biasMs: number | null): string {
  if (biasMs === null) return '—';
  if (Math.abs(biasMs) <= 4) return 'Centered';
  return biasMs < 0 ? `${biasMs}ms Early` : `+${biasMs}ms Late`;
}

export const RhythmLabView: React.FC<RhythmLabViewProps> = ({
  mode,
  settings,
  onSaveRhythmSession,
  onNavigate,
}) => {
  const isDark = settings.theme === 'dark';

  // Shared Tap / Echo config
  const [level, setLevel] = React.useState<RhythmLevel>(1);
  const [rhythmFocus, setRhythmFocus] = React.useState<RhythmFocusId>('all');
  const [timeSignature, setTimeSignature] = React.useState<TimeSignatureId>('4/4');
  const [bpm, setBpm] = React.useState<number>(88);
  const [strictness, setStrictness] = React.useState<RhythmStrictness>('standard');
  const [bars, setBars] = React.useState<1 | 2>(2);
  const [clickEnabled, setClickEnabled] = React.useState<boolean>(true);
  const [tapSoundEnabled, setTapSoundEnabled] = React.useState<boolean>(true);

  const [pattern, setPattern] = React.useState<RhythmPattern>(() =>
    generateRhythmPattern(1, '4/4', 2, 'all')
  );
  const [stage, setStage] = React.useState<TapEchoStage>('idle');
  const [countInLabel, setCountInLabel] = React.useState<string>('');
  const [playheadProgress, setPlayheadProgress] = React.useState<number | null>(null);
  const [gradeResult, setGradeResult] = React.useState<RhythmGradeResult | null>(null);
  const [tapFlash, setTapFlash] = React.useState<boolean>(false);

  // Pulse & Gap state
  const [pulseRunning, setPulseRunning] = React.useState<boolean>(false);
  const [pulseBpm, setPulseBpm] = React.useState<number>(84);
  const [pulseBeatsPerBar, setPulseBeatsPerBar] = React.useState<number>(4);
  const [barsOn, setBarsOn] = React.useState<1 | 2 | 3 | 4>(2);
  const [barsOff, setBarsOff] = React.useState<1 | 2 | 3 | 4 | 8>(2);
  const [pulseSub, setPulseSub] = React.useState<PulseSubdivision>('quarter');
  const [pulseBeatNum, setPulseBeatNum] = React.useState<number>(1);
  const [pulseInGap, setPulseInGap] = React.useState<boolean>(false);
  const [lastPulseOffsetMs, setLastPulseOffsetMs] = React.useState<number | null>(null);
  const [pulseStats, setPulseStats] = React.useState<{
    taps: number;
    gapAvgMs: number | null;
    reentryMs: number | null;
    biasMs: number | null;
  }>({ taps: 0, gapAvgMs: null, reentryMs: null, biasMs: null });

  // Polyrhythm state
  const [polyRunning, setPolyRunning] = React.useState<boolean>(false);
  const [polyRatio, setPolyRatio] = React.useState<PolyrhythmRatioId>('3:2');
  const [polyBpm, setPolyBpm] = React.useState<number>(72);
  const [muteRight, setMuteRight] = React.useState<boolean>(false);
  const [muteLeft, setMuteLeft] = React.useState<boolean>(false);
  const [polyProgress, setPolyProgress] = React.useState<number>(0);
  const [polyFlashLeft, setPolyFlashLeft] = React.useState<boolean>(false);
  const [polyFlashRight, setPolyFlashRight] = React.useState<boolean>(false);
  const [polyStats, setPolyStats] = React.useState<{
    leftAvgMs: number | null;
    rightAvgMs: number | null;
    leftCount: number;
    rightCount: number;
  }>({ leftAvgMs: null, rightAvgMs: null, leftCount: 0, rightCount: 0 });

  // Refs for precision timing & cleanup
  const runIdRef = React.useRef<number>(0);
  const rafRef = React.useRef<number | null>(null);
  const intervalRef = React.useRef<number | null>(null);
  const timersRef = React.useRef<number[]>([]);
  const tapTimesPerfRef = React.useRef<number[]>([]);
  const tapStartPerfRef = React.useRef<number>(0);
  const sessionStartIsoRef = React.useRef<string>('');
  const previewOnlyRef = React.useRef<boolean>(false);

  // Pulse refs
  const pulseStartPerfRef = React.useRef<number>(0);
  const pulseAllErrorsRef = React.useRef<number[]>([]);
  const pulseGapErrorsRef = React.useRef<number[]>([]);
  const pulseReentryErrorsRef = React.useRef<number[]>([]);
  const pulseSessionStartRef = React.useRef<string>('');

  // Poly refs
  const polyCycleStartPerfRef = React.useRef<number>(0);
  const polyCycleMsRef = React.useRef<number>(2000);
  const polyLeftErrorsRef = React.useRef<number[]>([]);
  const polyRightErrorsRef = React.useRef<number[]>([]);
  const polyLeftSignedRef = React.useRef<number[]>([]);
  const polyRightSignedRef = React.useRef<number[]>([]);
  const polySessionStartRef = React.useRef<string>('');
  const muteRightRef = React.useRef<boolean>(muteRight);
  const muteLeftRef = React.useRef<boolean>(muteLeft);
  muteRightRef.current = muteRight;
  muteLeftRef.current = muteLeft;

  const clearAllSchedulers = React.useCallback(() => {
    runIdRef.current += 1;
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const stopEverything = React.useCallback(() => {
    clearAllSchedulers();
    rhythmAudio.stopAll();
    tapStartPerfRef.current = 0;
    setStage('idle');
    setCountInLabel('');
    setPlayheadProgress(null);
    setPulseRunning(false);
    setPulseInGap(false);
    setPolyRunning(false);
    setPolyProgress(0);
  }, [clearAllSchedulers]);

  React.useEffect(() => {
    rhythmAudio.setVolume(settings.masterVolume);
  }, [settings.masterVolume]);

  // Stop active audio/timers when switching mode or unmounting
  React.useEffect(() => {
    stopEverything();
    return () => {
      stopEverything();
    };
  }, [mode, stopEverything]);

  // Regenerate pattern when config changes while idle/graded
  const rebuildPattern = React.useCallback(
    (
      lvl: RhythmLevel,
      ts: TimeSignatureId,
      barCount: 1 | 2,
      focus: RhythmFocusId = rhythmFocus
    ) => {
      const next = generateRhythmPattern(lvl, ts, barCount, focus);
      setPattern(next);
      setGradeResult(null);
      setPlayheadProgress(null);
      setStage('idle');
    },
    [rhythmFocus]
  );

  // =========================================================================
  // TAP & ECHO RUNNER
  // =========================================================================

  const finalizeTapOrEcho = React.useCallback(
    (activePattern: RhythmPattern, activeBpm: number, activeMode: RhythmMode) => {
      const expected = getAttackOnsetsMs(activePattern, activeBpm);
      const toleranceMs = STRICTNESS_TOLERANCE_MS[strictness];
      const graded = gradeRhythmPerformance(
        expected,
        tapTimesPerfRef.current,
        toleranceMs
      );
      setGradeResult(graded);
      setPlayheadProgress(null);
      setStage('graded');

      onSaveRhythmSession({
        id: generateSessionId('rhy'),
        mode: activeMode,
        level: activePattern.level,
        timeSignature: activePattern.timeSignature,
        bpm: activeBpm,
        localDate: getLocalDateString(),
        startedAtIso: sessionStartIsoRef.current || new Date().toISOString(),
        completedAtIso: new Date().toISOString(),
        totalExpected: graded.totalExpected,
        hitCount: graded.hitCount,
        accuracyPct: graded.accuracyPct,
        meanAbsErrorMs: graded.meanAbsErrorMs,
        meanSignedBiasMs: graded.meanSignedBiasMs,
        spreadSdMs: graded.spreadSdMs,
        detail:
          activePattern.focus && activePattern.focus !== 'all'
            ? `${RHYTHM_FOCUS_LABELS[activePattern.focus]} · ${strictness} (±${toleranceMs}ms)`
            : `${strictness} (±${toleranceMs}ms)`,
      });
    },
    [onSaveRhythmSession, strictness]
  );

  const runTapOrEchoSequence = async (
    targetPattern: RhythmPattern,
    previewOnly: boolean
  ) => {
    stopEverything();
    const runId = runIdRef.current;
    previewOnlyRef.current = previewOnly;
    setGradeResult(null);
    tapTimesPerfRef.current = [];
    sessionStartIsoRef.current = new Date().toISOString();

    await rhythmAudio.unlockAsync();
    if (runId !== runIdRef.current) return;

    const sig = TIME_SIGNATURES[targetPattern.timeSignature];
    const secPerBeat = 60 / bpm;
    const msPerBeat = secPerBeat * 1000;
    const startAudio = rhythmAudio.nowAudioTime() + 0.08;
    const countInAudioEnd = startAudio + sig.barBeats * secPerBeat;
    const patternAudioEnd = countInAudioEnd + targetPattern.totalBeats * secPerBeat;

    // Schedule 1-bar count-in metronome
    sig.pulseOffsets.forEach((offset, idx) => {
      rhythmAudio.playMetronomeClick(startAudio + offset * secPerBeat, idx === 0);
    });

    const isEchoDrill = mode === 'rhythm_echo' && !previewOnly;
    setStage('count_in');

    // Helper to schedule metronome clicks across N bars starting at baseAudio
    const scheduleClicks = (baseAudio: number) => {
      for (let b = 0; b < targetPattern.bars; b++) {
        const barBase = baseAudio + b * sig.barBeats * secPerBeat;
        sig.pulseOffsets.forEach((offset, idx) => {
          rhythmAudio.playMetronomeClick(barBase + offset * secPerBeat, idx === 0);
        });
      }
    };

    // Helper to schedule pattern hits starting at baseAudio
    const schedulePatternHits = (baseAudio: number) => {
      for (const ev of targetPattern.events) {
        if (ev.isRest || ev.isTiedContinuation) continue;
        rhythmAudio.playPatternHit(
          baseAudio + ev.beatOffset * secPerBeat,
          Boolean(ev.accent)
        );
      }
    };

    if (previewOnly) {
      if (clickEnabled) scheduleClicks(countInAudioEnd);
      schedulePatternHits(countInAudioEnd);
    } else if (isEchoDrill) {
      // Phase 1: Listen (hidden) with subtle click + pattern clave
      if (clickEnabled) scheduleClicks(countInAudioEnd);
      schedulePatternHits(countInAudioEnd);
      // Phase 2: Tap Back immediately after listen bar(s)
      const tapBackAudioStart = patternAudioEnd;
      if (clickEnabled) scheduleClicks(tapBackAudioStart);
    } else {
      // Tap Rhythm: user taps directly after count-in
      if (clickEnabled) scheduleClicks(countInAudioEnd);
    }

    const countInPerfStart = rhythmAudio.audioTimeToPerfMs(startAudio);
    const listenPerfStart = rhythmAudio.audioTimeToPerfMs(countInAudioEnd);
    const patternDurationMs = targetPattern.totalBeats * msPerBeat;
    const tapPerfStart = isEchoDrill
      ? rhythmAudio.audioTimeToPerfMs(patternAudioEnd)
      : listenPerfStart;
    tapStartPerfRef.current = tapPerfStart;

    const tick = () => {
      if (runId !== runIdRef.current) return;
      const now = performance.now();

      if (now < listenPerfStart) {
        const elapsedCountIn = Math.max(0, now - countInPerfStart);
        const beatIdx = Math.min(
          sig.pulseOffsets.length,
          Math.floor(
            (elapsedCountIn / (sig.barBeats * msPerBeat)) * sig.pulseOffsets.length
          ) + 1
        );
        setStage('count_in');
        setCountInLabel(`Count-in ${beatIdx} / ${sig.pulseOffsets.length}`);
        setPlayheadProgress(null);
      } else if (previewOnly) {
        const elapsed = now - listenPerfStart;
        if (elapsed >= patternDurationMs + 80) {
          setPlayheadProgress(null);
          setStage('idle');
          return;
        }
        setStage('listening');
        setPlayheadProgress(Math.min(1, elapsed / patternDurationMs));
      } else if (isEchoDrill && now < tapPerfStart) {
        const elapsedListen = now - listenPerfStart;
        setStage('listening');
        setPlayheadProgress(Math.min(1, elapsedListen / patternDurationMs));
      } else {
        const elapsedTap = now - tapPerfStart;
        if (elapsedTap >= patternDurationMs + 140) {
          finalizeTapOrEcho(targetPattern, bpm, mode);
          return;
        }
        setStage('tapping');
        setPlayheadProgress(Math.min(1, Math.max(0, elapsedTap / patternDurationMs)));
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  };

  const handleTapTrigger = React.useCallback(
    (tapPerfMs: number) => {
      if (previewOnlyRef.current || tapStartPerfRef.current <= 0) return;
      const inTapWindow =
        stage === 'tapping' ||
        stage === 'count_in' ||
        (mode === 'rhythm_echo' && stage === 'listening');
      if (!inTapWindow) return;
      const relMs = tapPerfMs - tapStartPerfRef.current;
      if (relMs < -140) return;
      tapTimesPerfRef.current.push(relMs);
      if (tapSoundEnabled) {
        rhythmAudio.playTapFeedback('single');
      }
      setTapFlash(true);
      const t = window.setTimeout(() => setTapFlash(false), 85);
      timersRef.current.push(t);
    },
    [mode, stage, tapSoundEnabled]
  );

  // =========================================================================
  // PULSE & GAP (INTERNAL CLOCK)
  // =========================================================================

  const stopPulseAndSave = React.useCallback(() => {
    const allErrs = [...pulseAllErrorsRef.current];
    const gapErrs = [...pulseGapErrorsRef.current];
    const reentryErrs = [...pulseReentryErrorsRef.current];
    const startedAt = pulseSessionStartRef.current;
    stopEverything();

    if (allErrs.length >= 4) {
      const tol = STRICTNESS_TOLERANCE_MS[strictness];
      const hits = allErrs.filter((e) => Math.abs(e) <= tol).length;
      const meanAbs = Math.round(
        allErrs.reduce((s, v) => s + Math.abs(v), 0) / allErrs.length
      );
      const meanBias = Math.round(
        allErrs.reduce((s, v) => s + v, 0) / allErrs.length
      );
      const variance =
        allErrs.reduce((s, v) => s + (v - meanBias) ** 2, 0) / allErrs.length;
      const reentryStr =
        reentryErrs.length > 0
          ? `, reentry ${Math.round(
              reentryErrs.reduce((s, v) => s + Math.abs(v), 0) / reentryErrs.length
            )}ms`
          : '';

      const pulseTimeSig: TimeSignatureId =
        pulseBeatsPerBar === 2
          ? '2/4'
          : pulseBeatsPerBar === 3
            ? '3/4'
            : pulseBeatsPerBar === 5
              ? '5/4'
              : pulseBeatsPerBar === 6
                ? '6/8'
                : pulseBeatsPerBar === 7
                  ? '7/4'
                  : '4/4';

      onSaveRhythmSession({
        id: generateSessionId('pulse'),
        mode: 'rhythm_pulse',
        level: 1,
        timeSignature: pulseTimeSig,
        bpm: pulseBpm,
        localDate: getLocalDateString(),
        startedAtIso: startedAt || new Date().toISOString(),
        completedAtIso: new Date().toISOString(),
        totalExpected: allErrs.length,
        hitCount: hits,
        accuracyPct: Math.round((hits / allErrs.length) * 1000) / 10,
        meanAbsErrorMs: meanAbs,
        meanSignedBiasMs: meanBias,
        spreadSdMs: Math.round(Math.sqrt(variance)),
        detail: `${barsOn}on/${barsOff}off (${pulseSub}${reentryStr}, gap ${gapErrs.length} taps)`,
      });
    }
  }, [
    barsOff,
    barsOn,
    onSaveRhythmSession,
    pulseBeatsPerBar,
    pulseBpm,
    pulseSub,
    stopEverything,
    strictness,
  ]);

  const startPulseMode = async () => {
    stopEverything();
    const runId = runIdRef.current;
    await rhythmAudio.unlockAsync();
    if (runId !== runIdRef.current) return;

    pulseAllErrorsRef.current = [];
    pulseGapErrorsRef.current = [];
    pulseReentryErrorsRef.current = [];
    pulseSessionStartRef.current = new Date().toISOString();
    setLastPulseOffsetMs(null);
    setPulseStats({ taps: 0, gapAvgMs: null, reentryMs: null, biasMs: null });
    setPulseRunning(true);

    const beatsPerBar = pulseBeatsPerBar;
    const secPerBeat = 60 / pulseBpm;
    const msPerBeat = secPerBeat * 1000;
    const startAudio = rhythmAudio.nowAudioTime() + 0.08;
    pulseStartPerfRef.current = rhythmAudio.audioTimeToPerfMs(startAudio);

    let nextBeatIdx = 0;
    let nextDottedIdx = 0;
    const cycleBars = barsOn + barsOff;

    const scheduler = () => {
      if (runId !== runIdRef.current) return;
      const nowAudio = rhythmAudio.nowAudioTime();

      if (pulseSub === 'dotted_eighth') {
        const stepBeats = 0.75;
        while (startAudio + nextDottedIdx * stepBeats * secPerBeat < nowAudio + 0.24) {
          const beatPos = nextDottedIdx * stepBeats;
          const barIdx = Math.floor(beatPos / beatsPerBar);
          const barInCycle = barIdx % cycleBars;
          if (barInCycle < barsOn) {
            const clickTime = startAudio + beatPos * secPerBeat;
            const isBarStart = Math.abs(beatPos % beatsPerBar) < 0.01;
            rhythmAudio.playMetronomeClick(clickTime, isBarStart, !isBarStart);
          }
          nextDottedIdx += 1;
        }
        return;
      }

      while (startAudio + nextBeatIdx * secPerBeat < nowAudio + 0.24) {
        const beatTime = startAudio + nextBeatIdx * secPerBeat;
        const barIdx = Math.floor(nextBeatIdx / beatsPerBar);
        const beatInBar = nextBeatIdx % beatsPerBar;
        const barInCycle = barIdx % cycleBars;
        const isAudible = barInCycle < barsOn;

        if (isAudible) {
          if (pulseSub === 'whole') {
            if (beatInBar === 0) {
              rhythmAudio.playMetronomeClick(beatTime, true);
            }
          } else if (pulseSub === 'half') {
            if (beatInBar % 2 === 0) {
              rhythmAudio.playMetronomeClick(beatTime, beatInBar === 0);
            }
          } else if (pulseSub === 'offbeat') {
            if (beatInBar % 2 === 1) {
              rhythmAudio.playMetronomeClick(beatTime, false);
            }
          } else if (pulseSub === 'upbeat') {
            rhythmAudio.playMetronomeClick(beatTime + secPerBeat * 0.5, false, true);
          } else if (pulseSub === 'swing') {
            rhythmAudio.playMetronomeClick(beatTime, beatInBar === 0);
            rhythmAudio.playMetronomeClick(beatTime + (secPerBeat * 2) / 3, false, true);
          } else {
            rhythmAudio.playMetronomeClick(beatTime, beatInBar === 0);
            const subDivCount =
              pulseSub === 'eighth'
                ? 2
                : pulseSub === 'triplet'
                  ? 3
                  : pulseSub === 'sixteenth'
                    ? 4
                    : pulseSub === 'quintuplet'
                      ? 5
                      : pulseSub === 'sextuplet'
                        ? 6
                        : pulseSub === 'septuplet'
                          ? 7
                          : 1;
            for (let k = 1; k < subDivCount; k++) {
              rhythmAudio.playMetronomeClick(
                beatTime + (secPerBeat * k) / subDivCount,
                false,
                true
              );
            }
          }
        }
        nextBeatIdx += 1;
      }
    };

    scheduler();
    intervalRef.current = window.setInterval(scheduler, 25);

    const uiTick = () => {
      if (runId !== runIdRef.current) return;
      const elapsed = performance.now() - pulseStartPerfRef.current;
      if (elapsed >= 0) {
        const beatIdx = Math.floor(elapsed / msPerBeat);
        const barIdx = Math.floor(beatIdx / beatsPerBar);
        const barInCycle = barIdx % cycleBars;
        setPulseBeatNum((beatIdx % beatsPerBar) + 1);
        setPulseInGap(barInCycle >= barsOn);
      }
      rafRef.current = window.requestAnimationFrame(uiTick);
    };
    rafRef.current = window.requestAnimationFrame(uiTick);
  };

  const handlePulseTap = React.useCallback(
    (tapPerfMs: number) => {
      if (!pulseRunning) return;
      const msPerBeat = 60_000 / pulseBpm;
      const elapsed = tapPerfMs - pulseStartPerfRef.current;
      if (elapsed < -msPerBeat * 0.4) return;

      const nearestBeatIdx = Math.max(0, Math.round(elapsed / msPerBeat));
      const signedErr = Math.round(elapsed - nearestBeatIdx * msPerBeat);
      const barIdx = Math.floor(nearestBeatIdx / pulseBeatsPerBar);
      const beatInBar = nearestBeatIdx % pulseBeatsPerBar;
      const cycleBars = barsOn + barsOff;
      const barInCycle = barIdx % cycleBars;
      const inGap = barInCycle >= barsOn;
      const isReentryBeat1 = barInCycle === 0 && barIdx >= cycleBars && beatInBar === 0;

      if (tapSoundEnabled) rhythmAudio.playTapFeedback('single');
      setTapFlash(true);
      const t = window.setTimeout(() => setTapFlash(false), 85);
      timersRef.current.push(t);

      pulseAllErrorsRef.current.push(signedErr);
      if (inGap) pulseGapErrorsRef.current.push(signedErr);
      if (isReentryBeat1) pulseReentryErrorsRef.current.push(signedErr);

      const all = pulseAllErrorsRef.current;
      const gap = pulseGapErrorsRef.current;
      const re = pulseReentryErrorsRef.current;

      setLastPulseOffsetMs(signedErr);
      setPulseStats({
        taps: all.length,
        gapAvgMs:
          gap.length > 0
            ? Math.round(gap.reduce((s, v) => s + Math.abs(v), 0) / gap.length)
            : null,
        reentryMs:
          re.length > 0
            ? Math.round(re.reduce((s, v) => s + Math.abs(v), 0) / re.length)
            : null,
        biasMs: Math.round(all.reduce((s, v) => s + v, 0) / all.length),
      });
    },
    [barsOff, barsOn, pulseBeatsPerBar, pulseBpm, pulseRunning, tapSoundEnabled]
  );

  // =========================================================================
  // POLYRHYTHM (TWO-HAND PIANIST TRAINER)
  // =========================================================================

  const stopPolyAndSave = React.useCallback(() => {
    const leftErrs = [...polyLeftErrorsRef.current];
    const rightErrs = [...polyRightErrorsRef.current];
    const allSigned = [...polyLeftSignedRef.current, ...polyRightSignedRef.current];
    const startedAt = polySessionStartRef.current;
    stopEverything();

    const totalTaps = leftErrs.length + rightErrs.length;
    if (totalTaps >= 6) {
      const tol = STRICTNESS_TOLERANCE_MS[strictness];
      const allAbs = [...leftErrs, ...rightErrs];
      const hits = allAbs.filter((e) => e <= tol).length;
      const meanAbs = Math.round(allAbs.reduce((s, v) => s + v, 0) / allAbs.length);
      const meanBias = Math.round(
        allSigned.reduce((s, v) => s + v, 0) / allSigned.length
      );
      const variance =
        allSigned.reduce((s, v) => s + (v - meanBias) ** 2, 0) / allSigned.length;

      onSaveRhythmSession({
        id: generateSessionId('poly'),
        mode: 'rhythm_poly',
        level: 3,
        timeSignature: '4/4',
        bpm: polyBpm,
        localDate: getLocalDateString(),
        startedAtIso: startedAt || new Date().toISOString(),
        completedAtIso: new Date().toISOString(),
        totalExpected: totalTaps,
        hitCount: hits,
        accuracyPct: Math.round((hits / totalTaps) * 1000) / 10,
        meanAbsErrorMs: meanAbs,
        meanSignedBiasMs: meanBias,
        spreadSdMs: Math.round(Math.sqrt(variance)),
        detail: `${polyRatio} (L:${leftErrs.length} R:${rightErrs.length})`,
      });
    }
  }, [onSaveRhythmSession, polyBpm, polyRatio, stopEverything, strictness]);

  const startPolyMode = async () => {
    stopEverything();
    const runId = runIdRef.current;
    await rhythmAudio.unlockAsync();
    if (runId !== runIdRef.current) return;

    polyLeftErrorsRef.current = [];
    polyRightErrorsRef.current = [];
    polyLeftSignedRef.current = [];
    polyRightSignedRef.current = [];
    polySessionStartRef.current = new Date().toISOString();
    setPolyStats({ leftAvgMs: null, rightAvgMs: null, leftCount: 0, rightCount: 0 });
    setPolyRunning(true);

    const spec = POLYRHYTHM_RATIOS[polyRatio];
    const cycleDurationSec = (spec.left * 60) / polyBpm;
    const cycleDurationMs = cycleDurationSec * 1000;
    polyCycleMsRef.current = cycleDurationMs;

    const cycle = buildPolyrhythmCycle(polyRatio, cycleDurationMs);
    const startAudio = rhythmAudio.nowAudioTime() + 0.08;
    polyCycleStartPerfRef.current = rhythmAudio.audioTimeToPerfMs(startAudio);

    let scheduledCycle = 0;
    const scheduler = () => {
      if (runId !== runIdRef.current) return;
      const nowAudio = rhythmAudio.nowAudioTime();
      while (startAudio + scheduledCycle * cycleDurationSec < nowAudio + 0.24) {
        const cycleAudio = startAudio + scheduledCycle * cycleDurationSec;
        if (!muteRightRef.current) {
          cycle.rightNorm.forEach((norm, idx) => {
            rhythmAudio.playPolyVoice(
              cycleAudio + norm * cycleDurationSec,
              'right',
              idx === 0
            );
          });
        }
        if (!muteLeftRef.current) {
          cycle.leftNorm.forEach((norm, idx) => {
            rhythmAudio.playPolyVoice(
              cycleAudio + norm * cycleDurationSec,
              'left',
              idx === 0
            );
          });
        }
        scheduledCycle += 1;
      }
    };

    scheduler();
    intervalRef.current = window.setInterval(scheduler, 25);

    const uiTick = () => {
      if (runId !== runIdRef.current) return;
      const elapsed = performance.now() - polyCycleStartPerfRef.current;
      if (elapsed >= 0) {
        const mod = elapsed % cycleDurationMs;
        setPolyProgress(mod / cycleDurationMs);
      }
      rafRef.current = window.requestAnimationFrame(uiTick);
    };
    rafRef.current = window.requestAnimationFrame(uiTick);
  };

  const handlePolyTap = React.useCallback(
    (hand: 'left' | 'right', tapPerfMs: number) => {
      if (!polyRunning) return;
      const cycleMs = polyCycleMsRef.current;
      const elapsed = tapPerfMs - polyCycleStartPerfRef.current;
      if (elapsed < -100) return;

      const spec = POLYRHYTHM_RATIOS[polyRatio];
      const count = hand === 'left' ? spec.left : spec.right;
      const stepMs = cycleMs / count;
      const nearestIdx = Math.max(0, Math.round(elapsed / stepMs));
      const signedErr = Math.round(elapsed - nearestIdx * stepMs);

      if (tapSoundEnabled) rhythmAudio.playTapFeedback(hand);

      if (hand === 'left') {
        polyLeftErrorsRef.current.push(Math.abs(signedErr));
        polyLeftSignedRef.current.push(signedErr);
        setPolyFlashLeft(true);
        const t = window.setTimeout(() => setPolyFlashLeft(false), 85);
        timersRef.current.push(t);
      } else {
        polyRightErrorsRef.current.push(Math.abs(signedErr));
        polyRightSignedRef.current.push(signedErr);
        setPolyFlashRight(true);
        const t = window.setTimeout(() => setPolyFlashRight(false), 85);
        timersRef.current.push(t);
      }

      const lArr = polyLeftErrorsRef.current;
      const rArr = polyRightErrorsRef.current;
      setPolyStats({
        leftAvgMs:
          lArr.length > 0
            ? Math.round(lArr.reduce((s, v) => s + v, 0) / lArr.length)
            : null,
        rightAvgMs:
          rArr.length > 0
            ? Math.round(rArr.reduce((s, v) => s + v, 0) / rArr.length)
            : null,
        leftCount: lArr.length,
        rightCount: rArr.length,
      });
    },
    [polyRatio, polyRunning, tapSoundEnabled]
  );

  // =========================================================================
  // DESKTOP KEYBOARD SHORTCUTS (Space / J / K / F)
  // =========================================================================

  const keyHandlerRef = React.useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandlerRef.current = (e: KeyboardEvent) => {
    if (isTypingInFormField(e.target) || e.repeat || e.ctrlKey || e.metaKey || e.altKey) {
      return;
    }

    const nowPerf = performance.now();
    const keyLower = e.key.toLowerCase();

    if (mode === 'rhythm_poly') {
      if (keyLower === 'f') {
        e.preventDefault();
        handlePolyTap('left', nowPerf);
        return;
      }
      if (keyLower === 'j') {
        e.preventDefault();
        handlePolyTap('right', nowPerf);
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (polyRunning) stopPolyAndSave();
        else void startPolyMode();
      }
      return;
    }

    if (mode === 'rhythm_pulse') {
      if (e.code === 'Space' || keyLower === 'j' || keyLower === 'k') {
        e.preventDefault();
        if (pulseRunning) {
          handlePulseTap(nowPerf);
        } else if (e.code === 'Space') {
          void startPulseMode();
        }
      }
      return;
    }

    // Tap & Echo
    const inTapWindow =
      !previewOnlyRef.current &&
      tapStartPerfRef.current > 0 &&
      (stage === 'tapping' ||
        stage === 'count_in' ||
        (mode === 'rhythm_echo' && stage === 'listening'));

    if (inTapWindow && nowPerf - tapStartPerfRef.current >= -140) {
      if (e.code === 'Space' || keyLower === 'j' || keyLower === 'k') {
        e.preventDefault();
        handleTapTrigger(nowPerf);
      }
      return;
    }

    if (e.code === 'Space' && (stage === 'idle' || stage === 'graded')) {
      e.preventDefault();
      void runTapOrEchoSequence(pattern, false);
    }
  };

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => keyHandlerRef.current(e);
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const polyCycle = React.useMemo(
    () => buildPolyrhythmCycle(polyRatio, 1000),
    [polyRatio]
  );
  const polySpec = POLYRHYTHM_RATIOS[polyRatio];

  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8 py-5 sm:py-6 space-y-6">
      {/* Top Mode Switcher & Action Bar */}
      <div className="pb-4 border-b border-zinc-900/[0.06] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-0.5 rounded-full bg-zinc-900/[0.05] dark:bg-white/[0.06]">
          {MODE_TABS.map((tab) => {
            const active = tab.id === mode;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onNavigate(tab.id)}
                className={`px-3.5 py-1.5 text-xs rounded-full transition-colors cursor-pointer ${
                  active
                    ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Transport Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {mode === 'rhythm_tap' || mode === 'rhythm_echo' ? (
            stage === 'idle' || stage === 'graded' ? (
              <>
                <button
                  type="button"
                  onClick={() => void runTapOrEchoSequence(pattern, true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-full bg-zinc-900/[0.05] dark:bg-white/[0.06] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.1] cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Hear
                </button>
                <button
                  type="button"
                  onClick={() => rebuildPattern(level, timeSignature, bars)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-full bg-zinc-900/[0.05] dark:bg-white/[0.06] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.1] cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  Next
                </button>
                <button
                  type="button"
                  onClick={() => void runTapOrEchoSequence(pattern, false)}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold rounded-full bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  {stage === 'graded' ? 'Replay' : 'Start'}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={stopEverything}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-full bg-rose-500/12 text-rose-600 dark:text-rose-300 cursor-pointer"
              >
                <Square className="w-3 h-3" />
                Stop
              </button>
            )
          ) : mode === 'rhythm_pulse' ? (
            pulseRunning ? (
              <button
                type="button"
                onClick={stopPulseAndSave}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-full bg-rose-500/12 text-rose-600 dark:text-rose-300 cursor-pointer"
              >
                <Square className="w-3 h-3" />
                Stop
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startPulseMode()}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold rounded-full bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Start
              </button>
            )
          ) : polyRunning ? (
            <button
              type="button"
              onClick={stopPolyAndSave}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-full bg-rose-500/12 text-rose-600 dark:text-rose-300 cursor-pointer"
            >
              <Square className="w-3 h-3" />
              Stop
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void startPolyMode()}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold rounded-full bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              Start
            </button>
          )}
        </div>
      </div>

      {/* Main Landscape Split */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-8 lg:gap-10 items-start">
        {/* LEFT STAGE */}
        <div className="space-y-6">
          {(mode === 'rhythm_tap' || mode === 'rhythm_echo') && (
            <>
              <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                <span>
                  L{level} · {RHYTHM_LEVEL_LABELS[level]} · {timeSignature} · {bpm} BPM
                </span>
                <span className="font-medium text-zinc-900 dark:text-white">
                  {stage === 'count_in'
                    ? countInLabel
                    : stage === 'listening'
                      ? 'Listen'
                      : stage === 'tapping'
                        ? 'Tap Now'
                        : stage === 'graded' && gradeResult
                          ? `${gradeResult.accuracyPct.toFixed(0)}%`
                          : 'Ready'}
                </span>
              </div>

              <div className="py-2">
                <RhythmNotation
                  pattern={pattern}
                  playheadProgress={playheadProgress}
                  gradeResult={gradeResult}
                  hidden={
                    mode === 'rhythm_echo' &&
                    (stage === 'count_in' || stage === 'listening' || stage === 'tapping')
                  }
                  isDarkTheme={isDark}
                  bpm={bpm}
                />
              </div>

              {/* Large Matte Tactile Tap Pad */}
              <div className="flex flex-col items-center gap-2.5">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    handleTapTrigger(performance.now());
                  }}
                  style={{ touchAction: 'manipulation' }}
                  className={`w-full max-w-md h-24 rounded-2xl border transition-transform duration-75 flex flex-col items-center justify-center gap-1 cursor-pointer select-none ${
                    tapFlash
                      ? 'scale-[0.985] bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] border-transparent'
                      : stage === 'tapping'
                        ? 'bg-zinc-900/[0.06] dark:bg-white/[0.08] border-zinc-900/20 dark:border-white/20 text-zinc-900 dark:text-white'
                        : 'bg-zinc-900/[0.03] dark:bg-white/[0.035] border-zinc-900/10 dark:border-white/10 text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  <span className="text-sm font-semibold">
                    {stage === 'tapping' ? 'Tap Beat' : 'Tap Pad'}
                  </span>
                  <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] opacity-75">
                    <kbd className="px-1.5 py-0.5 rounded bg-zinc-900/10 dark:bg-white/10 font-mono text-[10px]">
                      Space
                    </kbd>
                    <span>/</span>
                    <kbd className="px-1.5 py-0.5 rounded bg-zinc-900/10 dark:bg-white/10 font-mono text-[10px]">
                      J
                    </kbd>
                    <span>/</span>
                    <kbd className="px-1.5 py-0.5 rounded bg-zinc-900/10 dark:bg-white/10 font-mono text-[10px]">
                      K
                    </kbd>
                  </span>
                </button>
              </div>

              {/* Quiet Naked Grading Row */}
              <div className="pt-4 border-t border-zinc-900/[0.06] dark:border-white/[0.06] grid grid-cols-4 gap-2 text-center">
                <div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Accuracy</div>
                  <div className="tabular-nums text-base font-semibold text-zinc-900 dark:text-white mt-0.5">
                    {gradeResult ? `${gradeResult.accuracyPct.toFixed(0)}%` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Avg Error</div>
                  <div className="tabular-nums text-base font-semibold text-zinc-900 dark:text-white mt-0.5">
                    {gradeResult?.meanAbsErrorMs !== null && gradeResult
                      ? `±${gradeResult.meanAbsErrorMs}ms`
                      : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Rush / Drag</div>
                  <div className="tabular-nums text-sm font-semibold text-zinc-800 dark:text-zinc-200 mt-1">
                    {gradeResult ? formatBiasLabel(gradeResult.meanSignedBiasMs) : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Spread SD</div>
                  <div className="tabular-nums text-base font-semibold text-zinc-900 dark:text-white mt-0.5">
                    {gradeResult?.spreadSdMs !== null && gradeResult
                      ? `${gradeResult.spreadSdMs}ms`
                      : '—'}
                  </div>
                </div>
              </div>
            </>
          )}

          {mode === 'rhythm_pulse' && (
            <>
              {/* Calm Beat Counter & Gap Indicator */}
              <div className="py-6 text-center space-y-3">
                <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  {pulseRunning
                    ? pulseInGap
                      ? 'Silent Gap — Hold Internal Pulse'
                      : 'Audible Reference'
                    : `${barsOn} Bar On · ${barsOff} Bar Silent`}
                </div>
                <div
                  className={`tabular-nums text-6xl font-bold tracking-tight transition-opacity ${
                    pulseRunning && pulseInGap
                      ? 'text-zinc-400 dark:text-zinc-500'
                      : 'text-zinc-900 dark:text-white'
                  }`}
                >
                  {pulseRunning ? pulseBeatNum : '—'}
                </div>

                {/* Live Horizontal Timing Deviation Gauge */}
                <div className="max-w-md mx-auto pt-3 space-y-1.5">
                  <div className="relative h-2.5 rounded-full bg-zinc-900/[0.07] dark:bg-white/[0.08] overflow-hidden">
                    <div className="absolute top-0 bottom-0 left-1/2 w-0.5 bg-zinc-400 dark:bg-zinc-500 -translate-x-1/2" />
                    {lastPulseOffsetMs !== null && (
                      <div
                        className="absolute top-0 bottom-0 w-3 rounded-full -translate-x-1/2 transition-all duration-75"
                        style={{
                          left: `${Math.max(4, Math.min(96, 50 + (lastPulseOffsetMs / 100) * 50))}%`,
                          backgroundColor:
                            Math.abs(lastPulseOffsetMs) <=
                            STRICTNESS_TOLERANCE_MS[strictness]
                              ? '#3D9970'
                              : Math.abs(lastPulseOffsetMs) <= 80
                                ? '#C68B3C'
                                : '#C85A53',
                        }}
                      />
                    )}
                  </div>
                  <div className="flex justify-between text-[11px] text-zinc-400 dark:text-zinc-500 tabular-nums">
                    <span>← Early</span>
                    <span>
                      {lastPulseOffsetMs !== null
                        ? `${lastPulseOffsetMs > 0 ? '+' : ''}${lastPulseOffsetMs} ms`
                        : '0 ms'}
                    </span>
                    <span>Late →</span>
                  </div>
                </div>
              </div>

              {/* Tactile Beat Tap Pad */}
              <div className="flex justify-center">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    handlePulseTap(performance.now());
                  }}
                  style={{ touchAction: 'manipulation' }}
                  className={`w-full max-w-md h-24 rounded-2xl border transition-transform duration-75 flex flex-col items-center justify-center gap-1 cursor-pointer select-none ${
                    tapFlash
                      ? 'scale-[0.985] bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] border-transparent'
                      : 'bg-zinc-900/[0.05] dark:bg-white/[0.06] border-zinc-900/15 dark:border-white/15 text-zinc-900 dark:text-white'
                  }`}
                >
                  <span className="text-sm font-semibold">Tap Beat</span>
                  <span className="hidden sm:inline text-[11px] opacity-70 font-mono">
                    Space / J / K
                  </span>
                </button>
              </div>

              {/* Live Stats */}
              <div className="pt-4 border-t border-zinc-900/[0.06] dark:border-white/[0.06] grid grid-cols-4 gap-2 text-center">
                <div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Gap Avg</div>
                  <div className="tabular-nums text-base font-semibold text-zinc-900 dark:text-white mt-0.5">
                    {pulseStats.gapAvgMs !== null ? `±${pulseStats.gapAvgMs}ms` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Re-Entry</div>
                  <div className="tabular-nums text-base font-semibold text-zinc-900 dark:text-white mt-0.5">
                    {pulseStats.reentryMs !== null ? `±${pulseStats.reentryMs}ms` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Bias</div>
                  <div className="tabular-nums text-sm font-semibold text-zinc-800 dark:text-zinc-200 mt-1">
                    {formatBiasLabel(pulseStats.biasMs)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Taps</div>
                  <div className="tabular-nums text-base font-semibold text-zinc-900 dark:text-white mt-0.5">
                    {pulseStats.taps}
                  </div>
                </div>
              </div>
            </>
          )}

          {mode === 'rhythm_poly' && (
            <>
              {/* Dual-Lane Cycle Bar */}
              <div className="space-y-4 py-2">
                <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                  <span>
                    {polySpec.label} · {polyBpm} BPM
                  </span>
                  <span>{polyRunning ? 'Active Cycle' : 'Ready'}</span>
                </div>

                <div className="relative py-4 space-y-5 border-y border-zinc-900/[0.07] dark:border-white/[0.07]">
                  {/* Beat 1 Alignment Guide */}
                  <div className="absolute top-2 bottom-2 left-3 w-px bg-zinc-900/20 dark:bg-white/25" />

                  {/* Sweeping Playhead */}
                  {polyRunning && (
                    <div className="pointer-events-none absolute inset-y-1 left-3 right-4">
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-zinc-900 dark:bg-[#EDEDEA] -translate-x-1/2"
                        style={{ left: `${polyProgress * 100}%` }}
                      />
                    </div>
                  )}

                  {/* Top Lane: Right Hand */}
                  <div className="space-y-1.5 pl-3 pr-4">
                    <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                      Right Hand ({polySpec.right})
                    </div>
                    <div className="relative h-6 flex items-center">
                      <div className="w-full h-px bg-zinc-900/15 dark:bg-white/15" />
                      {polyCycle.rightNorm.map((n, i) => (
                        <div
                          key={`rn-${i}`}
                          className={`absolute w-3.5 h-3.5 rounded-full -translate-x-1/2 ${
                            i === 0
                              ? 'bg-zinc-900 dark:bg-[#EDEDEA] ring-2 ring-zinc-900/20 dark:ring-white/20'
                              : 'bg-zinc-700 dark:bg-zinc-300'
                          }`}
                          style={{ left: `${n * 100}%` }}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Bottom Lane: Left Hand */}
                  <div className="space-y-1.5 pl-3 pr-4">
                    <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                      Left Hand ({polySpec.left})
                    </div>
                    <div className="relative h-6 flex items-center">
                      <div className="w-full h-px bg-zinc-900/15 dark:bg-white/15" />
                      {polyCycle.leftNorm.map((n, i) => (
                        <div
                          key={`ln-${i}`}
                          className={`absolute w-3.5 h-3.5 rounded-full -translate-x-1/2 ${
                            i === 0
                              ? 'bg-zinc-900 dark:bg-[#EDEDEA] ring-2 ring-zinc-900/20 dark:ring-white/20'
                              : 'bg-zinc-500 dark:bg-zinc-400'
                          }`}
                          style={{ left: `${n * 100}%` }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Dual-Hand Tap Pads */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    handlePolyTap('left', performance.now());
                  }}
                  style={{ touchAction: 'manipulation' }}
                  className={`h-24 rounded-2xl border transition-transform duration-75 flex flex-col items-center justify-center gap-1 cursor-pointer select-none ${
                    polyFlashLeft
                      ? 'scale-[0.985] bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] border-transparent'
                      : 'bg-zinc-900/[0.045] dark:bg-white/[0.055] border-zinc-900/15 dark:border-white/15 text-zinc-900 dark:text-white'
                  }`}
                >
                  <span className="text-sm font-semibold inline-flex items-center gap-1.5">
                    <kbd className="hidden sm:inline px-1.5 py-0.5 rounded bg-zinc-900/10 dark:bg-white/10 font-mono text-[10px]">
                      F
                    </kbd>
                    Left ({polySpec.left})
                  </span>
                  <span className="tabular-nums text-[11px] opacity-70">
                    {polyStats.leftAvgMs !== null ? `±${polyStats.leftAvgMs}ms` : 'Tap'}
                  </span>
                </button>

                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    handlePolyTap('right', performance.now());
                  }}
                  style={{ touchAction: 'manipulation' }}
                  className={`h-24 rounded-2xl border transition-transform duration-75 flex flex-col items-center justify-center gap-1 cursor-pointer select-none ${
                    polyFlashRight
                      ? 'scale-[0.985] bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] border-transparent'
                      : 'bg-zinc-900/[0.045] dark:bg-white/[0.055] border-zinc-900/15 dark:border-white/15 text-zinc-900 dark:text-white'
                  }`}
                >
                  <span className="text-sm font-semibold inline-flex items-center gap-1.5">
                    <kbd className="hidden sm:inline px-1.5 py-0.5 rounded bg-zinc-900/10 dark:bg-white/10 font-mono text-[10px]">
                      J
                    </kbd>
                    Right ({polySpec.right})
                  </span>
                  <span className="tabular-nums text-[11px] opacity-70">
                    {polyStats.rightAvgMs !== null ? `±${polyStats.rightAvgMs}ms` : 'Tap'}
                  </span>
                </button>
              </div>
            </>
          )}
        </div>

        {/* RIGHT SEAMLESS SIDEBAR */}
        <aside className="lg:border-l lg:border-zinc-900/[0.07] dark:lg:border-white/[0.07] lg:pl-8 space-y-5 pt-1">
          {(mode === 'rhythm_tap' || mode === 'rhythm_echo') && (
            <>
              {/* Level */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-zinc-500 dark:text-zinc-400">
                    Level
                  </span>
                  <span className="text-zinc-700 dark:text-zinc-200 font-medium">
                    {RHYTHM_LEVEL_LABELS[level]}
                  </span>
                </div>
                <div className="flex gap-1.5">
                  {([1, 2, 3, 4, 5] as RhythmLevel[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => {
                        setLevel(lvl);
                        setRhythmFocus('all');
                        rebuildPattern(lvl, timeSignature, bars, 'all');
                      }}
                      className={`flex-1 py-1.5 text-xs rounded-full transition-colors cursor-pointer ${
                        rhythmFocus === 'all' && level === lvl
                          ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                          : 'bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      L{lvl}
                    </button>
                  ))}
                </div>
              </div>

              {/* Rhythmic Interval / Subdivision Focus */}
              <div className="pt-4 border-t border-zinc-900/[0.06] dark:border-white/[0.06] space-y-2">
                <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  Rhythm Intervals
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {RHYTHM_FOCUS_ORDER.map((focusId) => (
                    <button
                      key={focusId}
                      type="button"
                      onClick={() => {
                        setRhythmFocus(focusId);
                        rebuildPattern(level, timeSignature, bars, focusId);
                      }}
                      className={`px-2.5 py-1 text-[11px] rounded-full transition-colors cursor-pointer ${
                        rhythmFocus === focusId
                          ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                          : 'bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {RHYTHM_FOCUS_LABELS[focusId]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Time Signature */}
              <div className="pt-4 border-t border-zinc-900/[0.06] dark:border-white/[0.06] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-zinc-500 dark:text-zinc-400">
                    Time Signature
                  </span>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {TIME_SIGNATURES[timeSignature].label}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {TIME_SIG_ORDER.map((ts) => (
                    <button
                      key={ts}
                      type="button"
                      onClick={() => {
                        setTimeSignature(ts);
                        const autoBars: 1 | 2 =
                          ts === '9/8' || ts === '12/8' || ts === '5/4' || ts === '7/4'
                            ? 1
                            : ts === '3/8' || ts === '2/4' || ts === '5/8'
                              ? 2
                              : bars;
                        setBars(autoBars);
                        rebuildPattern(level, ts, autoBars, rhythmFocus);
                      }}
                      className={`py-1.5 text-xs font-mono rounded-full transition-colors cursor-pointer ${
                        timeSignature === ts
                          ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                          : 'bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {ts}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tempo */}
              <div className="pt-4 border-t border-zinc-900/[0.06] dark:border-white/[0.06] space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-zinc-500 dark:text-zinc-400">
                    Tempo
                  </span>
                  <span className="tabular-nums font-semibold text-zinc-900 dark:text-white">
                    {bpm} BPM
                  </span>
                </div>
                <div className="flex gap-1.5">
                  {[60, 80, 100, 120].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setBpm(val)}
                      className={`flex-1 py-1 text-xs tabular-nums rounded-full transition-colors cursor-pointer ${
                        bpm === val
                          ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                          : 'bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {val}
                    </button>
                  ))}
                </div>
                <input
                  type="range"
                  min={50}
                  max={160}
                  step={2}
                  value={bpm}
                  onChange={(e) => setBpm(Number(e.target.value))}
                  aria-label="Tempo BPM"
                  className="lab-slider w-full"
                />
              </div>

              {/* Strictness & Toggles */}
              <div className="pt-4 border-t border-zinc-900/[0.06] dark:border-white/[0.06] space-y-2.5">
                <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  Strictness
                </div>
                <div className="flex gap-1.5">
                  {(['relaxed', 'standard', 'studio'] as RhythmStrictness[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStrictness(s)}
                      className={`flex-1 py-1.5 text-xs capitalize rounded-full transition-colors cursor-pointer ${
                        strictness === s
                          ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                          : 'bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setClickEnabled((v) => !v)}
                    className={`px-3 py-1 text-xs rounded-full cursor-pointer ${
                      clickEnabled
                        ? 'bg-zinc-900/[0.09] dark:bg-white/[0.12] text-zinc-900 dark:text-white font-medium'
                        : 'bg-zinc-900/[0.04] dark:bg-white/[0.04] text-zinc-400'
                    }`}
                  >
                    Click {clickEnabled ? 'On' : 'Off'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTapSoundEnabled((v) => !v)}
                    className={`px-3 py-1 text-xs rounded-full cursor-pointer ${
                      tapSoundEnabled
                        ? 'bg-zinc-900/[0.09] dark:bg-white/[0.12] text-zinc-900 dark:text-white font-medium'
                        : 'bg-zinc-900/[0.04] dark:bg-white/[0.04] text-zinc-400'
                    }`}
                  >
                    Tap Sound {tapSoundEnabled ? 'On' : 'Off'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextBars = bars === 2 ? 1 : 2;
                      setBars(nextBars);
                      rebuildPattern(level, timeSignature, nextBars);
                    }}
                    className="px-3 py-1 text-xs rounded-full bg-zinc-900/[0.07] dark:bg-white/[0.08] text-zinc-700 dark:text-zinc-200 cursor-pointer"
                  >
                    {bars} {bars === 1 ? 'Bar' : 'Bars'}
                  </button>
                </div>
              </div>
            </>
          )}

          {mode === 'rhythm_pulse' && (
            <>
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-zinc-500 dark:text-zinc-400">
                    Tempo
                  </span>
                  <span className="tabular-nums font-semibold text-zinc-900 dark:text-white">
                    {pulseBpm} BPM
                  </span>
                </div>
                <input
                  type="range"
                  min={45}
                  max={150}
                  step={2}
                  value={pulseBpm}
                  onChange={(e) => {
                    if (pulseRunning) stopEverything();
                    setPulseBpm(Number(e.target.value));
                  }}
                  aria-label="Pulse Tempo BPM"
                  className="lab-slider w-full"
                />
              </div>

              <div className="pt-4 border-t border-zinc-900/[0.06] dark:border-white/[0.06] space-y-2">
                <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  Beats / Bar
                </div>
                <div className="flex gap-1.5">
                  {PULSE_BEATS_OPTIONS.map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => {
                        if (pulseRunning) stopEverything();
                        setPulseBeatsPerBar(b);
                      }}
                      className={`flex-1 py-1 text-xs tabular-nums rounded-full cursor-pointer ${
                        pulseBeatsPerBar === b
                          ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                          : 'bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-zinc-900/[0.06] dark:border-white/[0.06] space-y-2.5">
                <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  Bars On / Silent Gap
                </div>
                <div className="space-y-2">
                  <div className="space-y-1">
                    <div className="text-[11px] text-zinc-400">Audible Bars</div>
                    <div className="flex gap-1">
                      {PULSE_BARS_ON_OPTIONS.map((b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() => {
                            if (pulseRunning) stopEverything();
                            setBarsOn(b);
                          }}
                          className={`flex-1 py-1 text-xs rounded-full cursor-pointer ${
                            barsOn === b
                              ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                              : 'bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-600 dark:text-zinc-300'
                          }`}
                        >
                          {b}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[11px] text-zinc-400">Silent Gap Bars</div>
                    <div className="flex gap-1">
                      {PULSE_BARS_OFF_OPTIONS.map((b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() => {
                            if (pulseRunning) stopEverything();
                            setBarsOff(b);
                          }}
                          className={`flex-1 py-1 text-xs rounded-full cursor-pointer ${
                            barsOff === b
                              ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                              : 'bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-600 dark:text-zinc-300'
                          }`}
                        >
                          {b}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-zinc-900/[0.06] dark:border-white/[0.06] space-y-2">
                <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  Subdivision / Click Interval
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PULSE_SUBDIVISIONS.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => {
                        if (pulseRunning) stopEverything();
                        setPulseSub(sub.id);
                      }}
                      className={`px-2.5 py-1 text-xs rounded-full cursor-pointer ${
                        pulseSub === sub.id
                          ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                          : 'bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {mode === 'rhythm_poly' && (
            <>
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                    Polyrhythm Ratio
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (polyRunning) stopEverything();
                      setPolyRatio((prev) => swapPolyrhythmRatio(prev));
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-full bg-zinc-900/[0.06] dark:bg-white/[0.08] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-900/[0.1] dark:hover:bg-white/[0.12] cursor-pointer"
                    title="Swap Right and Left hand rhythms"
                  >
                    <ArrowLeftRight className="w-3 h-3" />
                    Swap Hands ({polyRatio})
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {CANONICAL_POLYRHYTHM_PAIRS.map((pair) => {
                    const isPrimary = polyRatio === pair.primary;
                    const isMirrored = polyRatio === pair.mirrored;
                    const active = isPrimary || isMirrored;
                    const displayLabel = isMirrored ? pair.mirrored : pair.primary;
                    return (
                      <button
                        key={pair.primary}
                        type="button"
                        onClick={() => {
                          if (polyRunning) stopEverything();
                          setPolyRatio(
                            isPrimary
                              ? pair.mirrored
                              : pair.primary
                          );
                        }}
                        className={`py-1.5 text-xs font-mono rounded-full cursor-pointer transition-colors ${
                          active
                            ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                            : 'bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-600 dark:text-zinc-300'
                        }`}
                      >
                        {displayLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-zinc-900/[0.06] dark:border-white/[0.06] space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-zinc-500 dark:text-zinc-400">
                    Tempo (Left Pulse)
                  </span>
                  <span className="tabular-nums font-semibold text-zinc-900 dark:text-white">
                    {polyBpm} BPM
                  </span>
                </div>
                <input
                  type="range"
                  min={45}
                  max={130}
                  step={2}
                  value={polyBpm}
                  onChange={(e) => {
                    if (polyRunning) stopEverything();
                    setPolyBpm(Number(e.target.value));
                  }}
                  aria-label="Polyrhythm Tempo BPM"
                  className="lab-slider w-full"
                />
              </div>

              <div className="pt-4 border-t border-zinc-900/[0.06] dark:border-white/[0.06] flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setMuteLeft((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-full cursor-pointer ${
                    muteLeft
                      ? 'bg-rose-500/12 text-rose-600 dark:text-rose-300'
                      : 'bg-zinc-900/[0.06] dark:bg-white/[0.08] text-zinc-700 dark:text-zinc-200'
                  }`}
                >
                  {muteLeft ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  {muteLeft ? 'Left Muted' : 'Left On'}
                </button>
                <button
                  type="button"
                  onClick={() => setMuteRight((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-full cursor-pointer ${
                    muteRight
                      ? 'bg-rose-500/12 text-rose-600 dark:text-rose-300'
                      : 'bg-zinc-900/[0.06] dark:bg-white/[0.08] text-zinc-700 dark:text-zinc-200'
                  }`}
                >
                  {muteRight ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  {muteRight ? 'Right Muted' : 'Right On'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    polyLeftErrorsRef.current = [];
                    polyRightErrorsRef.current = [];
                    polyLeftSignedRef.current = [];
                    polyRightSignedRef.current = [];
                    setPolyStats({
                      leftAvgMs: null,
                      rightAvgMs: null,
                      leftCount: 0,
                      rightCount: 0,
                    });
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs rounded-full bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-600 dark:text-zinc-300 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
};
