import React from 'react';
import { Play, Sunrise, Waves } from 'lucide-react';
import { dspEngine } from '../audio/dspEngine';
import {
  LabSettings,
  NON_PIANO_TIMBRES,
  PitchClass,
  SessionRecord,
  TimbreId,
  TrialPhase,
  TrialResult,
  TrialSpec,
} from '../types/psychophysics';
import {
  aggregateTrialMetrics,
  getActivePitchClasses,
  getCircularSemitoneError,
  getLocalDateString,
  getPitchHotkeyMap,
  getPitchName,
  getTimbreShortLabel,
  isNonPianoTimbre,
  isTypingInFormField,
  keyEventToPitchClass,
  midiToNoteLabel,
  pickRandomMidiForPitchClass,
} from '../utils/psychophysics';
import { generateSessionId } from '../storage/labStore';
import { ChromaWheel, WheelFeedbackState } from './ChromaWheel';

interface ColdBootViewProps {
  settings: LabSettings;
  sessions: SessionRecord[];
  onRecordColdBoot: (session: SessionRecord) => void;
}

export const ColdBootView: React.FC<ColdBootViewProps> = ({
  settings,
  sessions,
  onRecordColdBoot,
}) => {
  const [phase, setPhase] = React.useState<TrialPhase>('idle');
  const [countdownProgress, setCountdownProgress] = React.useState<number>(1);
  const [remainingMs, setRemainingMs] = React.useState<number>(settings.cutoffMs);
  const [elapsedMs, setElapsedMs] = React.useState<number>(0);
  const [rotationDeg, setRotationDeg] = React.useState<number>(0);
  const [feedback, setFeedback] = React.useState<WheelFeedbackState>({
    outcome: null,
    targetPitchClass: null,
    guessedPitchClass: null,
    reactionTimeMs: null,
  });

  const activeSpecRef = React.useRef<TrialSpec | null>(null);
  const onsetPerfMsRef = React.useRef<number>(0);
  const lockedRef = React.useRef<boolean>(false);
  const runIdRef = React.useRef<number>(0);
  const rafRef = React.useRef<number | null>(null);
  const timeoutRef = React.useRef<number | null>(null);
  const settleTimerRef = React.useRef<number | null>(null);
  const wipeTimerRef = React.useRef<number | null>(null);
  const hasPlayedInVisitRef = React.useRef<boolean>(false);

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
  const conv = settings.enharmonicConvention;
  const isDark = settings.theme === 'dark';

  const coldBootSessions = React.useMemo(
    () =>
      sessions
        .filter((s) => s.mode === 'cold_boot')
        .sort((a, b) => b.startedAtIso.localeCompare(a.startedAtIso)),
    [sessions]
  );

  const coldMetrics = React.useMemo(
    () => aggregateTrialMetrics(coldBootSessions.flatMap((s) => s.trials), conv),
    [coldBootSessions, conv]
  );

  const todayDate = getLocalDateString();
  const todayAudits = React.useMemo(
    () => coldBootSessions.filter((s) => s.localDate === todayDate),
    [coldBootSessions, todayDate]
  );

  const clearTimers = React.useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
    if (wipeTimerRef.current !== null) {
      window.clearTimeout(wipeTimerRef.current);
      wipeTimerRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    return () => {
      runIdRef.current += 1;
      clearTimers();
      dspEngine.stopAll(0.015);
    };
  }, [clearTimers]);

  const commitColdBootResult = React.useCallback(
    (result: TrialResult, rotDeg: number) => {
      const session: SessionRecord = {
        id: generateSessionId('cold'),
        mode: 'cold_boot',
        tier: settings.activeTier,
        localDate: getLocalDateString(),
        startedAtIso: result.timestampIso,
        completedAtIso: new Date().toISOString(),
        cutoffMs: settings.cutoffMs,
        cutoffEnabled: settings.cutoffEnabled,
        wheelRotationDeg: rotDeg,
        qualiaColorsEnabled: false,
        earWipeEnabled: settings.earWipeEnabled,
        minMidi: settings.minMidi,
        maxMidi: settings.maxMidi,
        isCustomPool: settings.useCustomPitchPool,
        trials: [result],
      };
      onRecordColdBoot(session);
    },
    [
      onRecordColdBoot,
      settings.activeTier,
      settings.cutoffEnabled,
      settings.cutoffMs,
      settings.earWipeEnabled,
      settings.maxMidi,
      settings.minMidi,
      settings.useCustomPitchPool,
    ]
  );

  const handleColdTimeout = React.useCallback(
    (spec: TrialSpec, rotDeg: number) => {
      if (lockedRef.current) return;
      lockedRef.current = true;
      clearTimers();

      setPhase('feedback');
      setCountdownProgress(0);
      setRemainingMs(0);
      setFeedback({
        outcome: 'timeout',
        targetPitchClass: spec.targetPitchClass,
        guessedPitchClass: null,
        reactionTimeMs: null,
        noteLabel: midiToNoteLabel(spec.targetMidi, conv),
        timbreLabel: getTimbreShortLabel(spec.timbre),
      });

      dspEngine.stopAll(0.015);
      dspEngine.playNote(spec.targetMidi, spec.timbre, {
        durationSec: Math.min(0.85, settings.stimulusDurationSec),
        lookaheadSec: 0.02,
      });

      commitColdBootResult(
        {
          ...spec,
          guessedPitchClass: null,
          reactionTimeMs: null,
          cutoffMs: settings.cutoffMs,
          outcome: 'timeout',
          semitoneError: null,
          isPlusMinusOneDrift: false,
          earWipeMs: 0,
          silentGapMs: 0,
          timestampIso: new Date().toISOString(),
        },
        rotDeg
      );
    },
    [
      clearTimers,
      commitColdBootResult,
      conv,
      settings.cutoffMs,
      settings.stimulusDurationSec,
    ]
  );

  /**
   * v2.0 BUG FIX #4 — COLD-BOOT AUDIO WAKE-UP RACE CONDITION FIXED:
   * Sets phase to 'arming', awaits dspEngine.unlockAsync(), waits 180 ms for
   * hardware audio output to settle cleanly, and ONLY THEN schedules playNote
   * and starts the reaction-time countdown timer.
   */
  const handlePlayColdNote = async () => {
    const needsAutoWipe =
      settings.earWipeEnabled &&
      (phase === 'feedback' || hasPlayedInVisitRef.current);
    const runId = runIdRef.current + 1;
    runIdRef.current = runId;
    clearTimers();
    dspEngine.stopAll(0.015);

    const nextRot = settings.randomWheelRotation
      ? Math.floor(Math.random() * 12) * 30
      : 0;
    setRotationDeg(nextRot);

    lockedRef.current = true;
    setPhase('arming');
    setCountdownProgress(1);
    setRemainingMs(settings.cutoffMs);
    setElapsedMs(0);
    setFeedback({
      outcome: null,
      targetPitchClass: null,
      guessedPitchClass: null,
      reactionTimeMs: null,
    });

    await dspEngine.unlockAsync();
    const nonPianoCandidates =
      settings.timbreSelectionMode === 'single' &&
      isNonPianoTimbre(settings.singleTimbreId)
        ? [settings.singleTimbreId]
        : settings.enabledTimbres.filter(isNonPianoTimbre);
    await dspEngine.ensureTimbresReady(
      nonPianoCandidates.length > 0 ? nonPianoCandidates : [...NON_PIANO_TIMBRES]
    );
    if (runId !== runIdRef.current) return;

    if (needsAutoWipe) {
      const wipeMs = 650;
      const gapMs = 350;
      setPhase('ear_wipe');
      dspEngine.playWorkingMemoryEraser(wipeMs);
      await new Promise<void>((resolve) => {
        wipeTimerRef.current = window.setTimeout(resolve, wipeMs + 35);
      });
      if (runId !== runIdRef.current) return;

      setPhase('silent_gap');
      await new Promise<void>((resolve) => {
        settleTimerRef.current = window.setTimeout(resolve, gapMs);
      });
      if (runId !== runIdRef.current) return;
      setPhase('arming');
    }

    settleTimerRef.current = window.setTimeout(() => {
      if (runId !== runIdRef.current) return;

      const pc =
        activePitchClasses[Math.floor(Math.random() * activePitchClasses.length)];
      const { midi, bucket } = pickRandomMidiForPitchClass(
        pc,
        undefined,
        settings.minMidi,
        settings.maxMidi
      );

      // Strictly non-piano timbre for Morning Cold-Boot Audit
      let timbre: TimbreId;
      if (
        settings.timbreSelectionMode === 'single' &&
        isNonPianoTimbre(settings.singleTimbreId)
      ) {
        timbre = settings.singleTimbreId;
      } else {
        const enabledNonPiano = settings.enabledTimbres.filter(isNonPianoTimbre);
        const timbrePool =
          enabledNonPiano.length > 0 ? enabledNonPiano : NON_PIANO_TIMBRES;
        timbre = timbrePool[Math.floor(Math.random() * timbrePool.length)];
      }

      const spec: TrialSpec = {
        trialIndex: 0,
        targetPitchClass: pc,
        targetMidi: midi,
        octaveBucket: bucket,
        timbre,
      };

      activeSpecRef.current = spec;
      lockedRef.current = false;
      hasPlayedInVisitRef.current = true;

      const timing = dspEngine.playNote(spec.targetMidi, spec.timbre, {
        durationSec: settings.stimulusDurationSec,
      });
      onsetPerfMsRef.current = timing.onsetPerfMs;
      setPhase('stimulus_active');

      const cutoffEnabled = settings.cutoffEnabled;
      const cutoffMs = settings.cutoffMs;

      const tick = () => {
        if (runId !== runIdRef.current || lockedRef.current) return;
        const elapsed = performance.now() - onsetPerfMsRef.current;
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
              handleColdTimeout(spec, nextRot);
              return;
            }
          }
        }
        rafRef.current = window.requestAnimationFrame(tick);
      };
      rafRef.current = window.requestAnimationFrame(tick);

      if (cutoffEnabled) {
        const waitMs = Math.max(
          60,
          Math.ceil(timing.onsetPerfMs - performance.now() + cutoffMs + 12)
        );
        timeoutRef.current = window.setTimeout(() => {
          if (runId === runIdRef.current && !lockedRef.current) {
            handleColdTimeout(spec, nextRot);
          }
        }, waitMs);
      }
    }, 180);
  };

  const handleSelectPitch = (pc: PitchClass, tapPerfMs: number) => {
    if (phase !== 'stimulus_active' || lockedRef.current) return;
    const spec = activeSpecRef.current;
    if (!spec) return;

    const rawRtMs = tapPerfMs - onsetPerfMsRef.current;
    if (rawRtMs < 0) return;

    const rtMs = Math.round(rawRtMs);
    if (settings.cutoffEnabled && rtMs > settings.cutoffMs) {
      handleColdTimeout(spec, rotationDeg);
      return;
    }

    lockedRef.current = true;
    clearTimers();

    const isHit = pc === spec.targetPitchClass;
    const semitoneErr = getCircularSemitoneError(spec.targetPitchClass, pc);

    setPhase('feedback');
    setFeedback({
      outcome: isHit ? 'hit' : 'miss',
      targetPitchClass: spec.targetPitchClass,
      guessedPitchClass: pc,
      reactionTimeMs: rtMs,
      noteLabel: midiToNoteLabel(spec.targetMidi, conv),
      timbreLabel: getTimbreShortLabel(spec.timbre),
    });

    if (!isHit) {
      dspEngine.stopAll(0.015);
      dspEngine.playNote(spec.targetMidi, spec.timbre, {
        durationSec: Math.min(0.85, settings.stimulusDurationSec),
        lookaheadSec: 0.02,
      });
    }

    commitColdBootResult(
      {
        ...spec,
        guessedPitchClass: pc,
        reactionTimeMs: rtMs,
        cutoffMs: settings.cutoffMs,
        outcome: isHit ? 'hit' : 'miss',
        semitoneError: semitoneErr,
        isPlusMinusOneDrift: !isHit && Math.abs(semitoneErr) === 1,
        earWipeMs: 0,
        silentGapMs: 0,
        timestampIso: new Date().toISOString(),
      },
      rotationDeg
    );
  };

  const handleManualEarWipe = () => {
    dspEngine.unlock();
    dspEngine.stopAll(0.015);
    const wipeMs = Math.round(680 + Math.random() * 160);
    setPhase('ear_wipe');
    dspEngine.playWorkingMemoryEraser(wipeMs);
    wipeTimerRef.current = window.setTimeout(() => {
      setPhase('idle');
    }, wipeMs + 40);
  };

  const keyHandlerRef = React.useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandlerRef.current = (e: KeyboardEvent) => {
    if (isTypingInFormField(e.target)) return;

    if (e.code === 'Space' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (phase === 'idle' || phase === 'feedback') {
        e.preventDefault();
        void handlePlayColdNote();
      }
      return;
    }

    const pc = keyEventToPitchClass(e, conv, activePitchClasses);
    if (pc !== null) {
      const pressPerfMs = performance.now();
      e.preventDefault();
      handleSelectPitch(pc, pressPerfMs);
    }
  };

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => keyHandlerRef.current(e);
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8 py-5 sm:py-6 space-y-6">
      {/* Open Inline Header Row */}
      <div className="pb-4 border-b border-zinc-900/[0.06] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-base font-bold text-zinc-900 dark:text-white">
            <Sunrise className="w-4 h-4 text-amber-500" />
            <span>First Note Test</span>
          </div>
          <span className="text-xs text-zinc-500 dark:text-slate-400 tabular-nums">
            {activePitchClasses.map((pc) => getPitchName(pc, conv)).join(' · ')} ·{' '}
            {midiToNoteLabel(settings.minMidi, conv)}–{midiToNoteLabel(settings.maxMidi, conv)}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={
              phase === 'arming' ||
              phase === 'stimulus_active' ||
              phase === 'ear_wipe' ||
              phase === 'silent_gap'
            }
            onClick={() => void handlePlayColdNote()}
            className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold rounded-full bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 disabled:opacity-40 transition-opacity whitespace-nowrap cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            Play Note
          </button>
          {phase === 'feedback' && (
            <button
              type="button"
              onClick={handleManualEarWipe}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-full bg-zinc-900/[0.06] dark:bg-white/[0.07] text-zinc-700 dark:text-slate-200 whitespace-nowrap cursor-pointer"
            >
              <Waves className="w-3.5 h-3.5" />
              Ear Wipe
            </button>
          )}
        </div>
      </div>

      {/* Seamless Landscape Split: Open Wheel + Quiet History Column */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-8 lg:gap-10 items-start">
        <div className="py-2">
          <ChromaWheel
            activePitchClasses={activePitchClasses}
            enharmonicConvention={conv}
            rotationDeg={rotationDeg}
            phase={phase}
            countdownProgress={countdownProgress}
            remainingMs={remainingMs}
            elapsedMs={elapsedMs}
            cutoffEnabled={settings.cutoffEnabled}
            cutoffMs={settings.cutoffMs}
            qualiaEnabled={false}
            qualiaPalette={settings.qualiaPalette}
            interactive={phase === 'stimulus_active'}
            feedback={feedback}
            isDarkTheme={isDark}
            centerLabel="Ready"
            centerSublabel={
              settings.cutoffEnabled
                ? `${(settings.cutoffMs / 1000).toFixed(1)}s limit`
                : 'No limit'
            }
            onSelectPitch={handleSelectPitch}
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
              <span>Play</span>
            </span>
          </div>
        </div>

        <div className="lg:border-l lg:border-zinc-900/[0.07] dark:lg:border-white/[0.07] lg:pl-8 overflow-hidden">
          <div className="pb-3 border-b border-zinc-900/[0.06] dark:border-white/[0.06]">
            <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
              History
            </h2>
            <p className="text-xs text-zinc-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {todayAudits.length} today
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 py-3.5 border-b border-zinc-900/[0.06] dark:border-white/[0.06]">
            <div>
              <div className="text-[11px] text-zinc-500 dark:text-slate-400">Correct</div>
              <div className="tabular-nums text-base font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
                {coldMetrics.totalTrials > 0
                  ? `${coldMetrics.overallAccuracyPct.toFixed(0)}%`
                  : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-zinc-500 dark:text-slate-400">Avg Time</div>
              <div className="tabular-nums text-base font-semibold text-zinc-900 dark:text-white mt-0.5">
                {coldMetrics.meanRtMs !== null ? `${coldMetrics.meanRtMs}ms` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-zinc-500 dark:text-slate-400">Total</div>
              <div className="tabular-nums text-base font-semibold text-zinc-900 dark:text-white mt-0.5">
                {coldMetrics.totalTrials}
              </div>
            </div>
          </div>

          <div className="max-h-[360px] overflow-y-auto divide-y divide-zinc-900/[0.05] dark:divide-white/[0.05]">
            {coldBootSessions.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No Cold-Boot notes logged yet. Press &ldquo;Play 1 Cold Note&rdquo; first thing
                each morning before touching any instrument.
              </div>
            ) : (
              coldBootSessions.slice(0, 30).map((s) => {
                const t = s.trials[0];
                if (!t) return null;
                return (
                  <div
                    key={s.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-mono text-slate-900 dark:text-slate-200 font-medium">
                        {midiToNoteLabel(t.targetMidi, conv)}{' '}
                        <span className="text-slate-400">·</span>{' '}
                        <span className="text-slate-500 dark:text-slate-400">
                          {getTimbreShortLabel(t.timbre)}
                        </span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                        {s.localDate} · Tier {s.tier}
                        {t.outcome === 'miss' && t.guessedPitchClass !== null
                          ? ` · Guessed ${getPitchName(t.guessedPitchClass, conv)}${t.isPlusMinusOneDrift ? ' (±1)' : ''}`
                          : ''}
                      </div>
                    </div>

                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div
                        className={
                          t.outcome === 'hit'
                            ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                            : t.outcome === 'timeout'
                              ? 'text-rose-600 dark:text-rose-400 font-semibold'
                              : 'text-amber-600 dark:text-amber-400 font-semibold'
                        }
                      >
                        {t.outcome === 'hit'
                          ? 'HIT'
                          : t.outcome === 'timeout'
                            ? 'RP BLOCKED'
                            : 'MISS'}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {t.reactionTimeMs !== null
                          ? `${t.reactionTimeMs} ms`
                          : `>${t.cutoffMs} ms`}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
