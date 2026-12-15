import React from 'react';
import {
  ArrowRight,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Square,
} from 'lucide-react';
import { dspEngine, midiToFrequency } from '../audio/dspEngine';
import {
  AppRoute,
  LabSettings,
  PITCH_FORMANT_CUES,
  PitchClass,
  SessionRecord,
  SoundPackMeta,
  TimbreId,
  TrainingMode,
  TrialPhase,
  TrialResult,
  TrialSpec,
} from '../types/psychophysics';
import {
  aggregateTrialMetrics,
  generateStratifiedTrialQueue,
  getActivePacingPresetId,
  getActivePitchClasses,
  getCircularSemitoneError,
  getLocalDateString,
  getPitchHotkeyMap,
  getPitchName,
  getTierDefinition,
  getTimbreShortLabel,
  isTypingInFormField,
  keyEventToPitchClass,
  midiToNoteLabel,
  PACING_PRESETS,
  pickRandomMidiForPitchClass,
  resolveActiveTimbrePool,
  RT_CUTOFF_PRESETS,
} from '../utils/psychophysics';
import { generateSessionId, isLabCertifiedConfig } from '../storage/labStore';
import { ChromaWheel, WheelFeedbackState } from './ChromaWheel';

interface TrainConsoleProps {
  mode: TrainingMode;
  settings: LabSettings;
  soundPacks: SoundPackMeta[];
  todayActiveMinutes?: number;
  onUpdateSettings: (patch: Partial<LabSettings>) => void;
  onSessionComplete: (session: SessionRecord) => void;
  onOpenTelemetryForSession: (sessionId: string) => void;
  onNavigate: (route: AppRoute) => void;
}

function pickRandomRotationDeg(): number {
  return Math.floor(Math.random() * 12) * 30;
}

function randomBetween(min: number, max: number): number {
  if (max <= min) return min;
  return Math.round(min + Math.random() * (max - min));
}

export const TrainConsole: React.FC<TrainConsoleProps> = ({
  mode,
  settings,
  soundPacks,
  todayActiveMinutes = 0,
  onUpdateSettings,
  onSessionComplete,
  onOpenTelemetryForSession,
  onNavigate,
}) => {
  const [phase, setPhase] = React.useState<TrialPhase>('idle');
  const [rotationDeg, setRotationDeg] = React.useState<number>(0);

  // Block 1 Calibration state
  const calTotalSec = settings.calibrationMinutes * 60;
  const [calSecondsLeft, setCalSecondsLeft] = React.useState<number>(calTotalSec);
  const [calTimerRunning, setCalTimerRunning] = React.useState<boolean>(false);
  const [calTapCount, setCalTapCount] = React.useState<number>(0);
  const [calLastEvent, setCalLastEvent] = React.useState<{
    pc: PitchClass;
    noteLabel: string;
    freqHz: number;
    timbreLabel: string;
  } | null>(null);

  // Block 2 & Block 4 trial runner state
  const [trialIndex, setTrialIndex] = React.useState<number>(0);
  const [totalTrials, setTotalTrials] = React.useState<number>(settings.trialCount);
  const [completedTrials, setCompletedTrials] = React.useState<TrialResult[]>([]);
  const [countdownProgress, setCountdownProgress] = React.useState<number>(1);
  const [remainingMs, setRemainingMs] = React.useState<number>(settings.cutoffMs);
  const [elapsedMs, setElapsedMs] = React.useState<number>(0);
  const [feedback, setFeedback] = React.useState<WheelFeedbackState>({
    outcome: null,
    targetPitchClass: null,
    guessedPitchClass: null,
    reactionTimeMs: null,
  });
  const [cooldownRemainingMs, setCooldownRemainingMs] = React.useState<number | null>(
    null
  );
  const [consecutiveMisses, setConsecutiveMisses] = React.useState<number>(0);
  const [finishedSession, setFinishedSession] = React.useState<SessionRecord | null>(null);

  const queueRef = React.useRef<TrialSpec[]>([]);
  const resultsRef = React.useRef<TrialResult[]>([]);
  const trialIndexRef = React.useRef<number>(0);
  const onsetPerfMsRef = React.useRef<number>(0);
  const trialLockedRef = React.useRef<boolean>(false);
  const sessionStartedAtRef = React.useRef<string>('');
  const sessionRotationRef = React.useRef<number>(0);
  const sessionQualiaRef = React.useRef<boolean>(false);
  const activeRunIdRef = React.useRef<number>(0);
  const rafIdRef = React.useRef<number | null>(null);
  const cooldownIntervalRef = React.useRef<number | null>(null);
  const timersRef = React.useRef<number[]>([]);
  const lastCalMidiRef = React.useRef<number | undefined>(undefined);

  const activePitchClasses = React.useMemo(
    () => getActivePitchClasses(settings),
    [settings]
  );
  const sortedActivePcs = React.useMemo(
    () => [...activePitchClasses].sort((a, b) => a - b),
    [activePitchClasses]
  );
  const hotkeyMap = React.useMemo(
    () => getPitchHotkeyMap(activePitchClasses),
    [activePitchClasses]
  );
  const availablePackIds = React.useMemo(
    () => soundPacks.map((p) => p.id),
    [soundPacks]
  );
  const effectiveTimbrePool = React.useMemo(
    () => resolveActiveTimbrePool(settings, availablePackIds),
    [settings, availablePackIds]
  );
  const activePacingPreset = React.useMemo(
    () => getActivePacingPresetId(settings),
    [settings]
  );
  const tierDef = getTierDefinition(settings.activeTier);
  const conv = settings.enharmonicConvention;
  const isDark = settings.theme === 'dark';
  const labCertified = isLabCertifiedConfig(settings);

  const isRunningSession =
    phase !== 'idle' && phase !== 'complete' && mode !== 'block1_calibration';
  const showQuickSetupBar =
    mode === 'block1_calibration' || phase === 'idle' || phase === 'complete';

  const qualiaEnabledForCurrentMode =
    mode === 'block1_calibration'
      ? settings.qualiaColorsCalibration
      : mode === 'block2_drill'
        ? settings.qualiaColorsDrill
        : settings.qualiaColorsVerification;

  const clearScheduledTimers = React.useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (cooldownIntervalRef.current !== null) {
      window.clearInterval(cooldownIntervalRef.current);
      cooldownIntervalRef.current = null;
    }
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const scheduleTimeout = React.useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  // Reset state cleanly only when route mode changes
  React.useEffect(() => {
    activeRunIdRef.current += 1;
    clearScheduledTimers();
    dspEngine.stopAll(0.015);
    setPhase('idle');
    setCompletedTrials([]);
    setConsecutiveMisses(0);
    setFinishedSession(null);
    setCalTimerRunning(false);
    setCalSecondsLeft(settings.calibrationMinutes * 60);
    setRemainingMs(settings.cutoffMs);
    setElapsedMs(0);
    setTotalTrials(settings.trialCount);
    setRotationDeg(settings.randomWheelRotation ? pickRandomRotationDeg() : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, clearScheduledTimers]);

  // Keep idle display synced with Quick Setup / Settings changes without clearing finished banner
  React.useEffect(() => {
    if (phase === 'idle') {
      setRemainingMs(settings.cutoffMs);
      setTotalTrials(settings.trialCount);
    }
  }, [phase, settings.cutoffMs, settings.trialCount]);

  React.useEffect(() => {
    if (!calTimerRunning) {
      setCalSecondsLeft(settings.calibrationMinutes * 60);
    }
  }, [calTimerRunning, settings.calibrationMinutes]);

  React.useEffect(() => {
    if (phase === 'idle') {
      setRotationDeg(settings.randomWheelRotation ? pickRandomRotationDeg() : 0);
    }
  }, [phase, settings.randomWheelRotation]);

  React.useEffect(() => {
    return () => {
      activeRunIdRef.current += 1;
      clearScheduledTimers();
      dspEngine.stopAll(0.015);
    };
  }, [clearScheduledTimers]);

  React.useEffect(() => {
    dspEngine.setVolume(settings.masterVolume);
  }, [settings.masterVolume]);

  // Calibration countdown timer
  React.useEffect(() => {
    if (!calTimerRunning || mode !== 'block1_calibration') return;
    const interval = window.setInterval(() => {
      setCalSecondsLeft((prev) => {
        if (prev <= 1) {
          setCalTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [calTimerRunning, mode]);

  // Auto-pause if browser tab hides
  React.useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden && isRunningSession && phase !== 'paused') {
        activeRunIdRef.current += 1;
        clearScheduledTimers();
        dspEngine.stopAll(0.015);
        trialLockedRef.current = true;
        setPhase('paused');
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [isRunningSession, phase, clearScheduledTimers]);

  const finishBlockSession = React.useCallback(() => {
    clearScheduledTimers();
    const record: SessionRecord = {
      id: generateSessionId(mode === 'block4_verification' ? 'b4' : 'b2'),
      mode: mode === 'block4_verification' ? 'block4_verification' : 'block2_drill',
      tier: settings.activeTier,
      localDate: getLocalDateString(),
      startedAtIso: sessionStartedAtRef.current,
      completedAtIso: new Date().toISOString(),
      cutoffMs: settings.cutoffMs,
      cutoffEnabled: settings.cutoffEnabled,
      wheelRotationDeg: sessionRotationRef.current,
      qualiaColorsEnabled: sessionQualiaRef.current,
      earWipeEnabled: settings.earWipeEnabled,
      minMidi: settings.minMidi,
      maxMidi: settings.maxMidi,
      isCustomPool: settings.useCustomPitchPool,
      timbreSelectionMode: settings.timbreSelectionMode,
      formantBadgesEnabled: settings.formantBadgesEnabled,
      trials: [...resultsRef.current],
    };
    setFinishedSession(record);
    setPhase('complete');
    onSessionComplete(record);
  }, [
    clearScheduledTimers,
    mode,
    settings.activeTier,
    settings.cutoffMs,
    settings.cutoffEnabled,
    settings.earWipeEnabled,
    settings.formantBadgesEnabled,
    settings.minMidi,
    settings.maxMidi,
    settings.timbreSelectionMode,
    settings.useCustomPitchPool,
    onSessionComplete,
  ]);

  const triggerEarWipeAndAdvance = React.useCallback(
    (
      runId: number,
      partialResult: Omit<TrialResult, 'earWipeMs' | 'silentGapMs'>,
      minHoldMs?: number
    ) => {
      if (runId !== activeRunIdRef.current) return;

      const isLastTrial = trialIndexRef.current >= queueRef.current.length - 1;
      const earWipeMs = settings.earWipeEnabled
        ? randomBetween(settings.earWipeMinMs, settings.earWipeMaxMs)
        : 0;
      const silentGapMs = randomBetween(
        settings.silentGapMinMs,
        settings.silentGapMaxMs
      );

      const fullResult: TrialResult = {
        ...partialResult,
        earWipeMs,
        silentGapMs,
      };
      resultsRef.current = [...resultsRef.current, fullResult];
      setCompletedTrials(resultsRef.current);

      const baseHoldMs =
        partialResult.outcome === 'hit'
          ? settings.hitFeedbackHoldMs
          : settings.missFeedbackHoldMs;
      const feedbackHoldMs =
        minHoldMs !== undefined ? Math.max(baseHoldMs, minHoldMs) : baseHoldMs;

      if (partialResult.outcome !== 'hit') {
        const endPerf = performance.now() + feedbackHoldMs;
        setCooldownRemainingMs(feedbackHoldMs);
        if (cooldownIntervalRef.current !== null) {
          window.clearInterval(cooldownIntervalRef.current);
        }
        cooldownIntervalRef.current = window.setInterval(() => {
          const rem = Math.max(0, endPerf - performance.now());
          setCooldownRemainingMs(rem > 0 ? rem : null);
          if (rem <= 0 && cooldownIntervalRef.current !== null) {
            window.clearInterval(cooldownIntervalRef.current);
            cooldownIntervalRef.current = null;
          }
        }, 80);
      } else {
        setCooldownRemainingMs(null);
      }

      scheduleTimeout(() => {
        if (runId !== activeRunIdRef.current) return;
        setCooldownRemainingMs(null);
        if (cooldownIntervalRef.current !== null) {
          window.clearInterval(cooldownIntervalRef.current);
          cooldownIntervalRef.current = null;
        }

        const proceedToNext = () => {
          if (runId !== activeRunIdRef.current) return;
          if (isLastTrial) {
            finishBlockSession();
            return;
          }
          setPhase('silent_gap');
          trialIndexRef.current += 1;
          setTrialIndex(trialIndexRef.current);

          scheduleTimeout(() => {
            if (runId !== activeRunIdRef.current) return;
            launchTrialRef.current(runId, trialIndexRef.current);
          }, silentGapMs);
        };

        if (settings.earWipeEnabled && earWipeMs > 0) {
          setPhase('ear_wipe');
          dspEngine.stopAll(0.015);
          dspEngine.playWorkingMemoryEraser(earWipeMs);
          scheduleTimeout(proceedToNext, earWipeMs + 35);
        } else {
          dspEngine.stopAll(0.015);
          proceedToNext();
        }
      }, feedbackHoldMs);
    },
    [
      finishBlockSession,
      scheduleTimeout,
      settings.earWipeEnabled,
      settings.earWipeMaxMs,
      settings.earWipeMinMs,
      settings.hitFeedbackHoldMs,
      settings.missFeedbackHoldMs,
      settings.silentGapMaxMs,
      settings.silentGapMinMs,
    ]
  );

  const handleTrialTimeout = React.useCallback(
    (runId: number, spec: TrialSpec) => {
      if (runId !== activeRunIdRef.current || trialLockedRef.current) return;
      trialLockedRef.current = true;
      clearScheduledTimers();

      setPhase('feedback');
      setCountdownProgress(0);
      setRemainingMs(0);
      setConsecutiveMisses((c) => c + 1);
      setFeedback({
        outcome: 'timeout',
        targetPitchClass: spec.targetPitchClass,
        guessedPitchClass: null,
        reactionTimeMs: null,
        noteLabel: midiToNoteLabel(spec.targetMidi, conv),
        timbreLabel: getTimbreShortLabel(spec.timbre),
      });

      dspEngine.stopAll(0.015);
      const replayDelayMs = Math.min(
        650,
        Math.max(120, Math.round(settings.missFeedbackHoldMs * 0.25))
      );
      const replayDurSec = Math.min(0.95, settings.stimulusDurationSec);
      const minReplayHoldMs =
        replayDelayMs + Math.round(replayDurSec * 1000) + 120;
      scheduleTimeout(() => {
        if (runId !== activeRunIdRef.current) return;
        dspEngine.playNote(spec.targetMidi, spec.timbre, {
          durationSec: replayDurSec,
          lookaheadSec: 0.02,
        });
      }, replayDelayMs);

      triggerEarWipeAndAdvance(
        runId,
        {
          ...spec,
          guessedPitchClass: null,
          reactionTimeMs: null,
          cutoffMs: settings.cutoffMs,
          outcome: 'timeout',
          semitoneError: null,
          isPlusMinusOneDrift: false,
          timestampIso: new Date().toISOString(),
        },
        minReplayHoldMs
      );
    },
    [
      clearScheduledTimers,
      conv,
      scheduleTimeout,
      settings.cutoffMs,
      settings.missFeedbackHoldMs,
      settings.stimulusDurationSec,
      triggerEarWipeAndAdvance,
    ]
  );

  const launchTrial = React.useCallback(
    (runId: number, index: number) => {
      if (runId !== activeRunIdRef.current) return;
      const spec = queueRef.current[index];
      if (!spec) {
        finishBlockSession();
        return;
      }

      clearScheduledTimers();
      trialLockedRef.current = false;
      setTrialIndex(index);
      setFeedback({
        outcome: null,
        targetPitchClass: null,
        guessedPitchClass: null,
        reactionTimeMs: null,
      });
      setCountdownProgress(1);
      setRemainingMs(settings.cutoffMs);
      setElapsedMs(0);
      setPhase('arming');

      const timing = dspEngine.playNote(spec.targetMidi, spec.timbre, {
        durationSec: settings.stimulusDurationSec,
      });
      onsetPerfMsRef.current = timing.onsetPerfMs;
      setPhase('stimulus_active');

      const cutoffEnabled = settings.cutoffEnabled;
      const cutoffMs = settings.cutoffMs;

      const tick = () => {
        if (runId !== activeRunIdRef.current || trialLockedRef.current) return;
        const now = performance.now();
        const elapsed = now - onsetPerfMsRef.current;

        if (elapsed < 0) {
          setCountdownProgress(1);
          setRemainingMs(cutoffMs);
          setElapsedMs(0);
        } else {
          setElapsedMs(elapsed);
          if (cutoffEnabled) {
            const rem = Math.max(0, cutoffMs - elapsed);
            setRemainingMs(rem);
            setCountdownProgress(rem / cutoffMs);
            if (elapsed >= cutoffMs) {
              handleTrialTimeout(runId, spec);
              return;
            }
          }
        }
        rafIdRef.current = window.requestAnimationFrame(tick);
      };

      rafIdRef.current = window.requestAnimationFrame(tick);

      if (cutoffEnabled) {
        const totalWaitMs = Math.max(
          50,
          Math.ceil(timing.onsetPerfMs - performance.now() + cutoffMs + 12)
        );
        scheduleTimeout(() => {
          if (runId === activeRunIdRef.current && !trialLockedRef.current) {
            handleTrialTimeout(runId, spec);
          }
        }, totalWaitMs);
      }
    },
    [
      clearScheduledTimers,
      finishBlockSession,
      handleTrialTimeout,
      scheduleTimeout,
      settings.cutoffEnabled,
      settings.cutoffMs,
      settings.stimulusDurationSec,
    ]
  );

  const launchTrialRef = React.useRef(launchTrial);
  React.useEffect(() => {
    launchTrialRef.current = launchTrial;
  }, [launchTrial]);

  const handleStartBlock = async () => {
    await dspEngine.unlockAsync();
    await dspEngine.ensureTimbresReady(effectiveTimbrePool);
    dspEngine.stopAll(0.015);
    clearScheduledTimers();

    const nextRotation = settings.randomWheelRotation ? pickRandomRotationDeg() : 0;
    setRotationDeg(nextRotation);
    sessionRotationRef.current = nextRotation;
    sessionQualiaRef.current = qualiaEnabledForCurrentMode;
    sessionStartedAtRef.current = new Date().toISOString();

    const queue = generateStratifiedTrialQueue(activePitchClasses, settings.trialCount, {
      enabledTimbres: effectiveTimbrePool,
      minMidi: settings.minMidi,
      maxMidi: settings.maxMidi,
    });
    queueRef.current = queue;
    resultsRef.current = [];
    trialIndexRef.current = 0;

    setTotalTrials(queue.length);
    setTrialIndex(0);
    setCompletedTrials([]);
    setConsecutiveMisses(0);
    setFinishedSession(null);

    const runId = activeRunIdRef.current + 1;
    activeRunIdRef.current = runId;

    if (mode === 'block2_drill' && settings.openingEarWipeBlock2 && settings.earWipeEnabled) {
      const wipeMs = randomBetween(settings.earWipeMinMs, settings.earWipeMaxMs);
      const gapMs = randomBetween(settings.silentGapMinMs, settings.silentGapMaxMs);
      setPhase('ear_wipe');
      dspEngine.playWorkingMemoryEraser(wipeMs);
      scheduleTimeout(() => {
        if (runId !== activeRunIdRef.current) return;
        setPhase('silent_gap');
        scheduleTimeout(() => launchTrial(runId, 0), gapMs);
      }, wipeMs + 35);
      return;
    }

    setPhase('arming');
    scheduleTimeout(() => {
      launchTrial(runId, 0);
    }, 300);
  };

  const handlePauseBlock = () => {
    if (!isRunningSession || phase === 'paused') return;
    activeRunIdRef.current += 1;
    clearScheduledTimers();
    dspEngine.stopAll(0.015);
    trialLockedRef.current = true;
    setPhase('paused');
  };

  const handleResumeBlock = async () => {
    if (phase !== 'paused') return;
    const nextIdx = Math.min(resultsRef.current.length, queueRef.current.length);
    if (nextIdx >= queueRef.current.length) {
      finishBlockSession();
      return;
    }

    await dspEngine.unlockAsync();
    const runId = activeRunIdRef.current + 1;
    activeRunIdRef.current = runId;
    trialIndexRef.current = nextIdx;
    setTrialIndex(nextIdx);

    if (settings.earWipeEnabled) {
      const wipeMs = randomBetween(settings.earWipeMinMs, settings.earWipeMaxMs);
      const gapMs = randomBetween(settings.silentGapMinMs, settings.silentGapMaxMs);
      setPhase('ear_wipe');
      dspEngine.playWorkingMemoryEraser(wipeMs);

      scheduleTimeout(() => {
        if (runId !== activeRunIdRef.current) return;
        setPhase('silent_gap');
        scheduleTimeout(() => {
          if (runId !== activeRunIdRef.current) return;
          launchTrial(runId, nextIdx);
        }, gapMs);
      }, wipeMs + 30);
    } else {
      setPhase('arming');
      scheduleTimeout(() => launchTrial(runId, nextIdx), 280);
    }
  };

  const handleAbortBlock = () => {
    activeRunIdRef.current += 1;
    clearScheduledTimers();
    dspEngine.stopAll(0.015);
    trialLockedRef.current = true;
    setPhase('idle');
    setCompletedTrials([]);
    setConsecutiveMisses(0);
    setCountdownProgress(1);
    setRemainingMs(settings.cutoffMs);
    setElapsedMs(0);
    setFeedback({
      outcome: null,
      targetPitchClass: null,
      guessedPitchClass: null,
      reactionTimeMs: null,
    });
  };

  const handleWheelSelect = (pc: PitchClass, tapPerfMs: number) => {
    if (mode === 'block1_calibration') {
      dspEngine.unlock();
      if (!calTimerRunning && calSecondsLeft > 0) {
        setCalTimerRunning(true);
      }
      const { midi } = pickRandomMidiForPitchClass(
        pc,
        lastCalMidiRef.current,
        settings.minMidi,
        settings.maxMidi
      );
      lastCalMidiRef.current = midi;
      const pool = effectiveTimbrePool;
      const randomTimbre: TimbreId = pool[Math.floor(Math.random() * pool.length)];

      dspEngine.stopAll(0.015);
      dspEngine.playNote(midi, randomTimbre, {
        durationSec: settings.stimulusDurationSec,
        lookaheadSec: 0.015,
      });

      setCalTapCount((c) => c + 1);
      setCalLastEvent({
        pc,
        noteLabel: midiToNoteLabel(midi, conv),
        freqHz: midiToFrequency(midi),
        timbreLabel: getTimbreShortLabel(randomTimbre),
      });
      return;
    }

    if (phase !== 'stimulus_active' || trialLockedRef.current) return;
    const rawRtMs = tapPerfMs - onsetPerfMsRef.current;
    if (rawRtMs < 0) return;
    if (settings.stillPondPacerEnabled && rawRtMs < 480) return;

    const rtMs = Math.round(rawRtMs);
    const spec = queueRef.current[trialIndexRef.current];
    if (!spec) return;

    if (settings.cutoffEnabled && rtMs > settings.cutoffMs) {
      handleTrialTimeout(activeRunIdRef.current, spec);
      return;
    }

    trialLockedRef.current = true;
    clearScheduledTimers();

    const isHit = pc === spec.targetPitchClass;
    const semitoneErr = getCircularSemitoneError(spec.targetPitchClass, pc);
    const isPlusMinusOne = !isHit && Math.abs(semitoneErr) === 1;

    setPhase('feedback');
    setConsecutiveMisses((c) => (isHit ? 0 : c + 1));
    setFeedback({
      outcome: isHit ? 'hit' : 'miss',
      targetPitchClass: spec.targetPitchClass,
      guessedPitchClass: pc,
      reactionTimeMs: rtMs,
      noteLabel: midiToNoteLabel(spec.targetMidi, conv),
      timbreLabel: getTimbreShortLabel(spec.timbre),
    });

    let minReplayHoldMs: number | undefined;
    if (!isHit) {
      dspEngine.stopAll(0.015);
      const runId = activeRunIdRef.current;
      const replayDelayMs = Math.min(
        650,
        Math.max(120, Math.round(settings.missFeedbackHoldMs * 0.25))
      );
      const replayDurSec = Math.min(0.95, settings.stimulusDurationSec);
      minReplayHoldMs = replayDelayMs + Math.round(replayDurSec * 1000) + 120;
      scheduleTimeout(() => {
        if (runId !== activeRunIdRef.current) return;
        dspEngine.playNote(spec.targetMidi, spec.timbre, {
          durationSec: replayDurSec,
          lookaheadSec: 0.02,
        });
      }, replayDelayMs);
    }

    triggerEarWipeAndAdvance(
      activeRunIdRef.current,
      {
        ...spec,
        guessedPitchClass: pc,
        reactionTimeMs: rtMs,
        cutoffMs: settings.cutoffMs,
        outcome: isHit ? 'hit' : 'miss',
        semitoneError: semitoneErr,
        isPlusMinusOneDrift: isPlusMinusOne,
        timestampIso: new Date().toISOString(),
      },
      minReplayHoldMs
    );
  };

  const liveMetrics = React.useMemo(
    () => aggregateTrialMetrics(completedTrials, conv),
    [completedTrials, conv]
  );

  // Laptop keyboard shortcuts (symbolic note letters + Space start/pause + R rotate)
  const keyHandlerRef = React.useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandlerRef.current = (e: KeyboardEvent) => {
    if (isTypingInFormField(e.target)) return;

    if (e.code === 'Space' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      if (mode === 'block1_calibration') {
        dspEngine.unlock();
        setCalTimerRunning((r) => !r);
      } else if (phase === 'idle' || phase === 'complete') {
        void handleStartBlock();
      } else if (phase === 'paused') {
        void handleResumeBlock();
      } else {
        handlePauseBlock();
      }
      return;
    }

    if (
      e.key.toLowerCase() === 'r' &&
      !e.shiftKey &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey &&
      !e.repeat &&
      mode !== 'block1_calibration' &&
      (phase === 'idle' || phase === 'complete')
    ) {
      e.preventDefault();
      setRotationDeg(pickRandomRotationDeg());
      return;
    }

    const pc = keyEventToPitchClass(e, conv, activePitchClasses);
    if (pc !== null) {
      const pressPerfMs = performance.now();
      e.preventDefault();
      handleWheelSelect(pc, pressPerfMs);
    }
  };

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => keyHandlerRef.current(e);
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const calMinutes = Math.floor(calSecondsLeft / 60);
  const calSecs = String(calSecondsLeft % 60).padStart(2, '0');

  const NOTE_LENGTH_PRESETS = [0.8, 1.2, 1.8, 2.5] as const;

  return (
    <div
      className={`mx-auto px-5 sm:px-8 py-5 sm:py-6 ${
        showQuickSetupBar ? 'max-w-6xl' : 'max-w-2xl'
      }`}
    >
      <div
        className={
          showQuickSetupBar
            ? 'grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-8 lg:gap-10 items-start'
            : 'space-y-5'
        }
      >
        {/* LEFT / OPEN INSTRUMENT STAGE (No Rectangular Boxes!) */}
        <div className="space-y-5">
          {/* Floating Minimal Top Action Row */}
          <div className="pb-4 border-b border-zinc-900/[0.06] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <span className="text-base font-bold text-zinc-900 dark:text-white">
                {activePitchClasses.map((pc) => getPitchName(pc, conv)).join(' · ')}
              </span>
              <span className="text-xs text-zinc-500 dark:text-slate-400 tabular-nums">
                {midiToNoteLabel(settings.minMidi, conv)}–{midiToNoteLabel(settings.maxMidi, conv)}
                {mode !== 'block1_calibration' && (
                  <>
                    {' · '}
                    {settings.cutoffEnabled
                      ? `${(settings.cutoffMs / 1000).toFixed(1)}s`
                      : 'No limit'}
                  </>
                )}
                {' · '}
                {settings.stimulusDurationSec.toFixed(1)}s note
              </span>
              {todayActiveMinutes >= 15 ? (
                <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400 tabular-nums">
                  15m+ · Rest to lock gains
                </span>
              ) : todayActiveMinutes >= 12 ? (
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                  {Math.round(todayActiveMinutes)}m / 15m
                </span>
              ) : null}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {mode === 'block1_calibration' ? (
                <>
                  <span className="tabular-nums text-sm font-semibold text-zinc-900 dark:text-white mr-1">
                    {calMinutes}:{calSecs}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      dspEngine.unlock();
                      setCalTimerRunning((r) => !r);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    {calTimerRunning ? (
                      <Pause className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    {calTimerRunning ? 'Pause' : 'Timer'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCalTimerRunning(false);
                      setCalSecondsLeft(calTotalSec);
                      setCalTapCount(0);
                      setCalLastEvent(null);
                    }}
                    className="w-8 h-8 inline-flex items-center justify-center rounded-full text-zinc-500 dark:text-slate-400 hover:bg-zinc-900/[0.06] dark:hover:bg-white/[0.07] cursor-pointer"
                    aria-label="Reset timer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </>
              ) : phase === 'idle' || phase === 'complete' ? (
                <>
                  <button
                    type="button"
                    onClick={() => setRotationDeg(pickRandomRotationDeg())}
                    className="w-8 h-8 inline-flex items-center justify-center rounded-full text-zinc-500 dark:text-slate-400 hover:bg-zinc-900/[0.06] dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
                    title="Rotate wheel"
                    aria-label="Rotate wheel"
                  >
                    <Shuffle className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleStartBlock()}
                    className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold rounded-full bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {phase === 'complete' ? 'Again' : 'Start'}
                  </button>
                </>
              ) : (
                <>
                  {phase === 'paused' ? (
                    <button
                      type="button"
                      onClick={() => void handleResumeBlock()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" /> Resume
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handlePauseBlock}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-full bg-zinc-900/[0.06] dark:bg-white/[0.07] text-zinc-700 dark:text-slate-200 cursor-pointer"
                    >
                      <Pause className="w-3.5 h-3.5" /> Pause
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleAbortBlock}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-full bg-rose-500/12 text-rose-600 dark:text-rose-300 cursor-pointer"
                  >
                    <Square className="w-3 h-3" /> Stop
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Open Floating Chroma Wheel */}
          <div className="py-2">
            <ChromaWheel
              activePitchClasses={activePitchClasses}
              enharmonicConvention={conv}
              rotationDeg={rotationDeg}
              phase={mode === 'block1_calibration' ? 'idle' : phase}
              countdownProgress={countdownProgress}
              remainingMs={remainingMs}
              elapsedMs={elapsedMs}
              cutoffEnabled={settings.cutoffEnabled}
              cutoffMs={settings.cutoffMs}
              trialNumber={trialIndex + 1}
              totalTrials={totalTrials}
              qualiaEnabled={qualiaEnabledForCurrentMode}
              qualiaPalette={settings.qualiaPalette}
              stillPondEnabled={mode !== 'block1_calibration' && settings.stillPondPacerEnabled}
              showFormantBadges={
                settings.formantBadgesEnabled &&
                (mode !== 'block4_verification' || settings.qualiaColorsVerification)
              }
              cooldownRemainingMs={cooldownRemainingMs}
              interactive={mode === 'block1_calibration' || phase === 'stimulus_active'}
              calibrationMode={mode === 'block1_calibration'}
              lastCalibrationPitch={calLastEvent?.pc ?? null}
              feedback={feedback}
              isDarkTheme={isDark}
              centerLabel={
                mode === 'block1_calibration'
                  ? calLastEvent
                    ? calLastEvent.noteLabel
                    : 'Tap a Note'
                  : phase === 'complete'
                    ? 'Done'
                    : 'Ready'
              }
              centerSublabel={
                mode === 'block1_calibration'
                  ? calLastEvent
                    ? calLastEvent.timbreLabel
                    : settings.timbreSelectionMode === 'single'
                      ? getTimbreShortLabel(effectiveTimbrePool[0])
                      : `${effectiveTimbrePool.length} sounds`
                  : phase === 'complete'
                    ? `${liveMetrics.overallAccuracyPct.toFixed(0)}% · ${liveMetrics.meanRtMs ?? '—'} ms`
                    : `${settings.trialCount} notes`
              }
              onSelectPitch={handleWheelSelect}
            />

            <div className="hidden sm:flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 mt-3 text-[11px] text-zinc-500 dark:text-zinc-400">
              {sortedActivePcs.length <= 6 ? (
                sortedActivePcs.map((pc) => (
                  <span key={pc} className="inline-flex items-center gap-1">
                    <kbd className="px-1.5 py-0.5 rounded bg-zinc-900/[0.06] dark:bg-white/[0.08] text-zinc-800 dark:text-zinc-200 font-mono text-[10px] font-semibold">
                      {hotkeyMap[pc]}
                    </kbd>
                    <span>{getPitchName(pc, conv)}</span>
                  </span>
                ))
              ) : (
                <span className="inline-flex items-center gap-1.5">
                  <kbd className="px-1.5 py-0.5 rounded bg-zinc-900/[0.06] dark:bg-white/[0.08] text-zinc-800 dark:text-zinc-200 font-mono text-[10px] font-semibold">
                    1–=
                  </kbd>
                  <span>/</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-zinc-900/[0.06] dark:bg-white/[0.08] text-zinc-800 dark:text-zinc-200 font-mono text-[10px] font-semibold">
                    A–G
                  </kbd>
                  <span>Notes</span>
                </span>
              )}
              <span className="text-zinc-300 dark:text-zinc-600">·</span>
              <span className="inline-flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 rounded bg-zinc-900/[0.06] dark:bg-white/[0.08] text-zinc-800 dark:text-zinc-200 font-mono text-[10px] font-semibold">
                  Space
                </kbd>
                <span>
                  {mode === 'block1_calibration' ? 'Timer' : 'Start / Pause'}
                </span>
              </span>
            </div>

            {/* Soft Inline Error / Calibration Cue */}
            {mode !== 'block1_calibration' &&
              phase === 'feedback' &&
              (feedback.outcome === 'miss' || feedback.outcome === 'timeout') &&
              feedback.targetPitchClass !== null && (
                <div className="mt-4 text-center space-y-1">
                  <div className="text-xs text-zinc-700 dark:text-slate-300">
                    <strong className="text-rose-600 dark:text-rose-300">
                      {feedback.noteLabel ?? getPitchName(feedback.targetPitchClass, conv)}
                    </strong>{' '}
                    · {PITCH_FORMANT_CUES[feedback.targetPitchClass].shortBadge} —{' '}
                    {PITCH_FORMANT_CUES[feedback.targetPitchClass].cloudDesc}
                  </div>
                  {consecutiveMisses >= 3 && (
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Pause · Clear inner voice
                    </div>
                  )}
                </div>
              )}

            {mode === 'block1_calibration' && calLastEvent && (
              <div className="mt-4 text-center text-xs text-zinc-600 dark:text-zinc-300">
                <strong className="text-zinc-900 dark:text-white">
                  {calLastEvent.noteLabel}
                </strong>{' '}
                · {PITCH_FORMANT_CUES[calLastEvent.pc].shortBadge} —{' '}
                {PITCH_FORMANT_CUES[calLastEvent.pc].cloudDesc}
              </div>
            )}

            {/* Quiet Naked Stats Row */}
            <div className="mt-6 pt-4 border-t border-zinc-900/[0.06] dark:border-white/[0.06]">
              {mode === 'block1_calibration' ? (
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Played</div>
                    <div className="tabular-nums text-base font-semibold text-zinc-900 dark:text-white mt-0.5">
                      {calTapCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Note</div>
                    <div className="tabular-nums text-base font-semibold text-zinc-900 dark:text-white mt-0.5">
                      {calLastEvent ? calLastEvent.noteLabel : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-zinc-500 dark:text-slate-400">Sound</div>
                    <div className="text-sm font-medium text-zinc-700 dark:text-slate-200 mt-1 truncate">
                      {calLastEvent ? calLastEvent.timbreLabel : '—'}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-4 gap-2 text-center">
                  <div>
                    <div className="text-[11px] text-zinc-500 dark:text-slate-400">Done</div>
                    <div className="tabular-nums text-base font-semibold text-zinc-900 dark:text-white mt-0.5">
                      {completedTrials.length}
                      <span className="text-xs font-normal text-zinc-400 dark:text-slate-500">
                        /{totalTrials}
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-zinc-500 dark:text-slate-400">Correct</div>
                    <div className="tabular-nums text-base font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
                      {liveMetrics.trueApHitRatePct.toFixed(0)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-zinc-500 dark:text-slate-400">±1 / Slow</div>
                    <div className="tabular-nums text-base font-semibold text-amber-600 dark:text-amber-400 mt-0.5">
                      {liveMetrics.plusMinusOneDriftCount}
                      <span className="text-zinc-400 mx-0.5">/</span>
                      <span className="text-rose-600 dark:text-rose-400">
                        {liveMetrics.timeouts}
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-zinc-500 dark:text-slate-400">Avg Time</div>
                    <div className="tabular-nums text-base font-semibold text-zinc-900 dark:text-white mt-0.5">
                      {liveMetrics.meanRtMs !== null ? `${liveMetrics.meanRtMs}ms` : '—'}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Post-Session Inline Summary */}
          {phase === 'complete' && finishedSession && (
            <div className="pt-3 border-t border-zinc-900/[0.1] dark:border-white/[0.1] flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-white tabular-nums">
                Saved · {liveMetrics.trueApHits}/{liveMetrics.totalTrials} (
                {liveMetrics.trueApHitRatePct.toFixed(0)}%) · {liveMetrics.meanRtMs ?? '—'} ms
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {finishedSession.mode === 'block2_drill' && (
                  <button
                    type="button"
                    onClick={() => onNavigate('block3_reset')}
                    className="px-3.5 py-1.5 text-xs font-medium rounded-full bg-zinc-900/[0.06] dark:bg-white/[0.07] text-zinc-700 dark:text-slate-200 cursor-pointer"
                  >
                    Ear Reset
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenTelemetryForSession(finishedSession.id)}
                  className="inline-flex items-center gap-1 px-4 py-1.5 text-xs font-semibold rounded-full bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] cursor-pointer"
                >
                  View Stats
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT SEAMLESS SIDEBAR (No Outer Box — Whisper Hairline Only) */}
        {showQuickSetupBar && (
          <aside className="lg:border-l lg:border-zinc-900/[0.07] dark:lg:border-white/[0.07] lg:pl-8 space-y-5 pt-1">
            {/* 1. Quick Note Pools */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-zinc-500 dark:text-slate-400">
                Notes
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  {
                    id: 'ac_cage',
                    label: 'A vs. C',
                    active:
                      settings.useCustomPitchPool &&
                      settings.customPitchClasses.length === 2 &&
                      settings.customPitchClasses.includes(0) &&
                      settings.customPitchClasses.includes(9),
                    patch: {
                      useCustomPitchPool: true,
                      customPitchClasses: [0, 9] as PitchClass[],
                      timbreSelectionMode: 'mixed' as const,
                      enabledTimbres: ['grand_piano', 'bowed_string'] as TimbreId[],
                      minMidi: 48,
                      maxMidi: 83,
                      cutoffEnabled: true,
                      cutoffMs: 2500,
                      stimulusDurationSec: 1.4,
                      missFeedbackHoldMs: 3000,
                      earWipeEnabled: true,
                      stillPondPacerEnabled: true,
                      formantBadgesEnabled: true,
                    },
                  },
                  {
                    id: 'fac_tier1a',
                    label: 'F · A · C',
                    active:
                      settings.useCustomPitchPool &&
                      settings.customPitchClasses.length === 3 &&
                      settings.customPitchClasses.includes(0) &&
                      settings.customPitchClasses.includes(5) &&
                      settings.customPitchClasses.includes(9),
                    patch: {
                      useCustomPitchPool: true,
                      customPitchClasses: [0, 5, 9] as PitchClass[],
                      timbreSelectionMode: 'mixed' as const,
                      enabledTimbres: ['grand_piano', 'bowed_string'] as TimbreId[],
                      minMidi: 48,
                      maxMidi: 83,
                      cutoffEnabled: true,
                      cutoffMs: 2500,
                      stimulusDurationSec: 1.4,
                      missFeedbackHoldMs: 3000,
                      earWipeEnabled: true,
                      stillPondPacerEnabled: true,
                      formantBadgesEnabled: true,
                    },
                  },
                  {
                    id: 'piano_violin',
                    label: 'Piano + Violin',
                    active:
                      settings.timbreSelectionMode === 'mixed' &&
                      settings.enabledTimbres.length === 2 &&
                      settings.enabledTimbres.includes('grand_piano') &&
                      settings.enabledTimbres.includes('bowed_string'),
                    patch: {
                      timbreSelectionMode: 'mixed' as const,
                      enabledTimbres: ['grand_piano', 'bowed_string'] as TimbreId[],
                    },
                  },
                  {
                    id: 'tier1b',
                    label: 'Tier 1 (F·A·C#)',
                    active: !settings.useCustomPitchPool && settings.activeTier === 1,
                    patch: {
                      useCustomPitchPool: false,
                      activeTier: 1 as const,
                      minMidi: 48,
                      maxMidi: 84,
                    },
                  },
                ].map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onUpdateSettings(preset.patch)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer ${
                      preset.active
                        ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                        : 'bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-700 dark:text-slate-300 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.09]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Sound */}
            <div className="pt-4 border-t border-zinc-900/[0.06] dark:border-white/[0.06] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-500 dark:text-slate-400">
                  Sound
                </span>
                <div className="inline-flex p-0.5 bg-zinc-900/[0.05] dark:bg-white/[0.05] rounded-full">
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ timbreSelectionMode: 'single' })}
                    className={`px-3 py-1 text-xs font-medium rounded-full transition-colors cursor-pointer ${
                      settings.timbreSelectionMode === 'single'
                        ? 'bg-white dark:bg-white/[0.14] text-zinc-900 dark:text-white font-semibold shadow-xs'
                        : 'text-zinc-500 dark:text-slate-400'
                    }`}
                  >
                    Single
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ timbreSelectionMode: 'mixed' })}
                    className={`px-3 py-1 text-xs font-medium rounded-full transition-colors cursor-pointer ${
                      settings.timbreSelectionMode === 'mixed'
                        ? 'bg-white dark:bg-white/[0.14] text-zinc-900 dark:text-white font-semibold shadow-xs'
                        : 'text-zinc-500 dark:text-slate-400'
                    }`}
                  >
                    Mixed ({settings.enabledTimbres.length})
                  </button>
                </div>
              </div>

              {settings.timbreSelectionMode === 'single' && (
                <select
                  value={effectiveTimbrePool[0]}
                  onChange={(e) =>
                    onUpdateSettings({ singleTimbreId: e.target.value as TimbreId })
                  }
                  aria-label="Select Instrument"
                  className="w-full px-3.5 py-2 text-xs rounded-full bg-zinc-900/[0.045] dark:bg-white/[0.06] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400/50"
                >
                  {soundPacks.map((pack) => (
                    <option
                      key={pack.id}
                      value={pack.id}
                      className="bg-white dark:bg-[#111214]"
                    >
                      {pack.label}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* 3. Note Length */}
            <div className="pt-4 border-t border-zinc-900/[0.06] dark:border-white/[0.06] space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-zinc-500 dark:text-slate-400">
                  Note Length
                </span>
                <span className="tabular-nums font-semibold text-zinc-900 dark:text-white">
                  {settings.stimulusDurationSec.toFixed(2)}s
                </span>
              </div>
              <div className="flex gap-1.5">
                {NOTE_LENGTH_PRESETS.map((sec) => {
                  const active = Math.abs(settings.stimulusDurationSec - sec) < 0.04;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => onUpdateSettings({ stimulusDurationSec: sec })}
                      className={`flex-1 py-1 text-xs tabular-nums rounded-full transition-colors cursor-pointer ${
                        active
                          ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                          : 'bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-600 dark:text-slate-300 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.09]'
                      }`}
                    >
                      {sec}s
                    </button>
                  );
                })}
              </div>
              <input
                type="range"
                min={0.3}
                max={3.5}
                step={0.1}
                value={settings.stimulusDurationSec}
                onChange={(e) =>
                  onUpdateSettings({ stimulusDurationSec: Number(e.target.value) })
                }
                aria-label="Note Length in seconds"
                className="lab-slider w-full"
              />
            </div>

            {/* 4. Response Time Limit + Pace (Blocks 2 & 4) */}
            {mode !== 'block1_calibration' && (
              <>
                <div className="pt-4 border-t border-zinc-900/[0.06] dark:border-white/[0.06] space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-zinc-500 dark:text-slate-400">
                      Time Limit
                    </span>
                    <span className="tabular-nums font-semibold text-zinc-900 dark:text-white">
                      {settings.cutoffEnabled
                        ? `${(settings.cutoffMs / 1000).toFixed(1)}s`
                        : 'No limit'}
                    </span>
                  </div>
                  <div className="flex gap-1">
                    {RT_CUTOFF_PRESETS.map((preset) => {
                      const isActive = preset.cutoffEnabled
                        ? settings.cutoffEnabled && settings.cutoffMs === preset.cutoffMs
                        : !settings.cutoffEnabled;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            onUpdateSettings(
                              preset.cutoffEnabled
                                ? { cutoffEnabled: true, cutoffMs: preset.cutoffMs }
                                : { cutoffEnabled: false }
                            )
                          }
                          className={`flex-1 py-1 text-xs tabular-nums rounded-full transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                              : 'bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-600 dark:text-slate-300 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.09]'
                          }`}
                        >
                          {preset.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                  {settings.cutoffEnabled && (
                    <input
                      type="range"
                      min={500}
                      max={5000}
                      step={100}
                      value={settings.cutoffMs}
                      onChange={(e) =>
                        onUpdateSettings({ cutoffMs: Number(e.target.value) })
                      }
                      aria-label="Time Limit in milliseconds"
                      className="lab-slider w-full"
                    />
                  )}
                </div>

                {/* 5. Pace & Toggles */}
                <div className="pt-4 border-t border-zinc-900/[0.06] dark:border-white/[0.06] space-y-2.5">
                  <div className="text-xs font-semibold text-zinc-500 dark:text-slate-400">
                    Pace
                  </div>
                  <div className="flex gap-1.5">
                    {PACING_PRESETS.map((preset) => {
                      const isActive = activePacingPreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onUpdateSettings(preset.patch)}
                          className={`flex-1 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                              : 'bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-600 dark:text-slate-300 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.09]'
                          }`}
                        >
                          {preset.shortLabel}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({ earWipeEnabled: !settings.earWipeEnabled })
                      }
                      className={`px-3 py-1 text-xs rounded-full transition-colors cursor-pointer ${
                        settings.earWipeEnabled
                          ? 'bg-zinc-900/[0.09] dark:bg-white/[0.12] text-zinc-900 dark:text-white font-medium'
                          : 'bg-zinc-900/[0.04] dark:bg-white/[0.04] text-zinc-400 dark:text-zinc-500'
                      }`}
                    >
                      Ear Wipe {settings.earWipeEnabled ? 'On' : 'Off'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          stillPondPacerEnabled: !settings.stillPondPacerEnabled,
                        })
                      }
                      className={`px-3 py-1 text-xs rounded-full transition-colors cursor-pointer ${
                        settings.stillPondPacerEnabled
                          ? 'bg-zinc-900/[0.09] dark:bg-white/[0.12] text-zinc-900 dark:text-white font-medium'
                          : 'bg-zinc-900/[0.04] dark:bg-white/[0.04] text-zinc-400 dark:text-zinc-500'
                      }`}
                    >
                      Still Pond {settings.stillPondPacerEnabled ? 'On' : 'Off'}
                    </button>
                    {mode !== 'block4_verification' && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            formantBadgesEnabled: !settings.formantBadgesEnabled,
                          })
                        }
                        className={`px-3 py-1 text-xs rounded-full transition-colors cursor-pointer ${
                          settings.formantBadgesEnabled
                            ? 'bg-zinc-900/[0.09] dark:bg-white/[0.12] text-zinc-900 dark:text-white font-medium'
                            : 'bg-zinc-900/[0.04] dark:bg-white/[0.04] text-zinc-400 dark:text-zinc-500'
                        }`}
                      >
                        Hints {settings.formantBadgesEnabled ? 'On' : 'Off'}
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}

            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="w-full pt-3 border-t border-zinc-900/[0.06] dark:border-white/[0.06] inline-flex items-center justify-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-slate-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              More Settings
            </button>
          </aside>
        )}
      </div>
    </div>
  );
};
