import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Mic,
  MicOff,
  Play,
  SkipForward,
  Square,
  Volume2,
} from 'lucide-react';
import { dspEngine } from '../audio/dspEngine';
import {
  getChromaCentsError,
  PitchDetectionFrame,
  VocalPitchDetector,
} from '../audio/pitchDetector';
import {
  LabSettings,
  PitchClass,
  SingingSessionRecord,
  SingingTrialResult,
} from '../types/psychophysics';
import {
  getActivePitchClasses,
  getLocalDateString,
  getPitchName,
  getTimbreShortLabel,
  midiToNoteLabel,
} from '../utils/psychophysics';
import { generateSessionId } from '../storage/labStore';

interface SingingLabViewProps {
  mode: 'ap_singing' | 'singing_calibration';
  settings: LabSettings;
  onUpdateSettings: (patch: Partial<LabSettings>) => void;
  onSaveSingingSession: (session: SingingSessionRecord) => void;
}

const SINGING_SESSION_LENGTH = 12;

export const SingingLabView: React.FC<SingingLabViewProps> = ({
  mode,
  settings,
  onUpdateSettings,
  onSaveSingingSession,
}) => {
  const [micActive, setMicActive] = React.useState(false);
  const [micError, setMicError] = React.useState<string | null>(null);
  const [frame, setFrame] = React.useState<PitchDetectionFrame | null>(null);

  // AP Singing drill state
  const [drillState, setDrillState] = React.useState<
    'idle' | 'listening' | 'feedback' | 'ear_wipe' | 'complete'
  >('idle');
  const [targetQueue, setTargetQueue] = React.useState<PitchClass[]>([]);
  const [currentIdx, setCurrentIdx] = React.useState(0);
  const [holdProgress, setHoldProgress] = React.useState(0);
  const [trials, setTrials] = React.useState<SingingTrialResult[]>([]);
  const [lastResult, setLastResult] = React.useState<SingingTrialResult | null>(null);
  const [calOctave, setCalOctave] = React.useState<number>(4);

  const detectorRef = React.useRef<VocalPitchDetector | null>(null);
  const rafRef = React.useRef<number | null>(null);
  const holdStartMsRef = React.useRef<number | null>(null);
  const promptStartMsRef = React.useRef<number>(0);
  const centsAccumulatorRef = React.useRef<number[]>([]);
  const sessionStartIsoRef = React.useRef<string>('');
  const timersRef = React.useRef<number[]>([]);
  const drillStateRef = React.useRef(drillState);
  const currentIdxRef = React.useRef(currentIdx);
  const targetQueueRef = React.useRef(targetQueue);
  const trialsRef = React.useRef(trials);
  const settingsRef = React.useRef(settings);

  drillStateRef.current = drillState;
  currentIdxRef.current = currentIdx;
  targetQueueRef.current = targetQueue;
  trialsRef.current = trials;
  settingsRef.current = settings;

  const activePcs = React.useMemo(() => getActivePitchClasses(settings), [settings]);
  const conv = settings.enharmonicConvention;

  const clearTimers = React.useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const stopMic = React.useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (detectorRef.current) {
      detectorRef.current.stop();
      detectorRef.current = null;
    }
    setMicActive(false);
    setFrame(null);
    holdStartMsRef.current = null;
    setHoldProgress(0);
  }, []);

  React.useEffect(() => {
    return () => {
      clearTimers();
      stopMic();
      dspEngine.stopAll(0.015);
    };
  }, [clearTimers, stopMic]);

  const finishSingingSession = React.useCallback(
    (finalTrials: SingingTrialResult[]) => {
      const cur = settingsRef.current;
      const record: SingingSessionRecord = {
        id: generateSessionId('sing'),
        tier: cur.activeTier,
        localDate: getLocalDateString(),
        startedAtIso: sessionStartIsoRef.current || new Date().toISOString(),
        completedAtIso: new Date().toISOString(),
        ignoreOctave: cur.singingIgnoreOctave,
        toleranceCents: cur.singingToleranceCents,
        holdMs: cur.singingHoldMs,
        guidedMeter: cur.singingGuidedMeter,
        trials: finalTrials,
      };
      onSaveSingingSession(record);
      setDrillState('complete');
    },
    [onSaveSingingSession]
  );

  const advanceAfterFeedback = React.useCallback(
    (result: SingingTrialResult) => {
      const cur = settingsRef.current;
      const updated = [...trialsRef.current, result];
      trialsRef.current = updated;
      setTrials(updated);
      setLastResult(result);
      setDrillState('feedback');
      holdStartMsRef.current = null;
      setHoldProgress(0);

      // Corrective audio feedback using configured Singing Reference Voice
      const refOctave = cur.singingIgnoreOctave ? (result.detectedOctave ?? 4) : 4;
      const clampedOct = Math.max(3, Math.min(5, refOctave));
      const refMidi = (clampedOct + 1) * 12 + result.targetPitchClass;
      void dspEngine.unlockAsync();
      dspEngine.stopAll(0.015);
      dspEngine.playNote(refMidi, cur.singingRefTimbre, {
        durationSec: cur.stimulusDurationSec,
      });

      const isLast = currentIdxRef.current >= targetQueueRef.current.length - 1;
      const t1 = window.setTimeout(() => {
        if (isLast) {
          finishSingingSession(updated);
          return;
        }
        const latest = settingsRef.current;
        if (latest.singingEarWipe && latest.earWipeEnabled) {
          setDrillState('ear_wipe');
          const wipeMs = 700;
          dspEngine.playWorkingMemoryEraser(wipeMs);
          const t2 = window.setTimeout(() => {
            const nextIdx = currentIdxRef.current + 1;
            setCurrentIdx(nextIdx);
            promptStartMsRef.current = performance.now();
            centsAccumulatorRef.current = [];
            setDrillState('listening');
          }, wipeMs + 320);
          timersRef.current.push(t2);
        } else {
          const nextIdx = currentIdxRef.current + 1;
          setCurrentIdx(nextIdx);
          promptStartMsRef.current = performance.now();
          centsAccumulatorRef.current = [];
          setDrillState('listening');
        }
      }, 1100);
      timersRef.current.push(t1);
    },
    [finishSingingSession]
  );

  const startDetectionLoop = React.useCallback(() => {
    const loop = () => {
      const det = detectorRef.current;
      if (!det || !det.isRunning()) return;
      const f = det.detect();
      setFrame(f);

      if (mode === 'ap_singing' && drillStateRef.current === 'listening') {
        const cur = settingsRef.current;
        const targetPc = targetQueueRef.current[currentIdxRef.current];
        if (
          targetPc !== undefined &&
          f.midiFloat !== null &&
          f.pitchClass !== null &&
          f.clarity >= 0.8
        ) {
          const targetMidiOct4 = 60 + targetPc;
          const centsDiff = cur.singingIgnoreOctave
            ? getChromaCentsError(targetPc, f.midiFloat)
            : Math.round((f.midiFloat - targetMidiOct4) * 100);

          if (Math.abs(centsDiff) <= cur.singingToleranceCents) {
            const now = performance.now();
            if (holdStartMsRef.current === null) {
              holdStartMsRef.current = now;
              centsAccumulatorRef.current = [centsDiff];
            } else {
              centsAccumulatorRef.current.push(centsDiff);
            }
            const heldMs = now - holdStartMsRef.current;
            const prog = Math.min(1, heldMs / cur.singingHoldMs);
            setHoldProgress(prog);

            if (heldMs >= cur.singingHoldMs) {
              const avgCents = Math.round(
                centsAccumulatorRef.current.reduce((a, b) => a + b, 0) /
                  centsAccumulatorRef.current.length
              );
              const timeToLockMs = Math.max(
                0,
                Math.round(now - promptStartMsRef.current)
              );
              advanceAfterFeedback({
                trialIndex: currentIdxRef.current,
                targetPitchClass: targetPc,
                detectedPitchClass: f.pitchClass,
                detectedOctave: f.octave,
                centsError: avgCents,
                timeToLockMs,
                outcome: 'hit',
                timestampIso: new Date().toISOString(),
              });
            }
          } else {
            holdStartMsRef.current = null;
            centsAccumulatorRef.current = [];
            setHoldProgress(0);
          }
        } else {
          holdStartMsRef.current = null;
          centsAccumulatorRef.current = [];
          setHoldProgress(0);
        }
      }

      rafRef.current = window.requestAnimationFrame(loop);
    };
    rafRef.current = window.requestAnimationFrame(loop);
  }, [advanceAfterFeedback, mode]);

  const startMic = async (): Promise<boolean> => {
    setMicError(null);
    try {
      const det = new VocalPitchDetector();
      await det.start();
      detectorRef.current = det;
      setMicActive(true);
      startDetectionLoop();
      return true;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Microphone access denied. Please allow microphone permission in your browser settings.';
      setMicError(msg);
      return false;
    }
  };

  const handleStartSingingDrill = async () => {
    dspEngine.unlock();
    clearTimers();
    const ok = micActive ? true : await startMic();
    if (!ok) return;

    // Build balanced shuffled 12-trial singing queue from active pitch classes
    const queue: PitchClass[] = [];
    if (activePcs.length > 0) {
      for (let i = 0; i < SINGING_SESSION_LENGTH; i++) {
        queue.push(activePcs[i % activePcs.length]);
      }
      for (let i = queue.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [queue[i], queue[j]] = [queue[j], queue[i]];
      }
      if (activePcs.length > 1) {
        for (let i = 3; i < queue.length; i++) {
          if (
            queue[i] === queue[i - 1] &&
            queue[i] === queue[i - 2] &&
            queue[i] === queue[i - 3]
          ) {
            const swapIdx = queue.findIndex((p, idx) => idx !== i && p !== queue[i]);
            if (swapIdx !== -1) {
              [queue[i], queue[swapIdx]] = [queue[swapIdx], queue[i]];
            }
          }
        }
      }
    }

    targetQueueRef.current = queue;
    setTargetQueue(queue);
    trialsRef.current = [];
    setTrials([]);
    setCurrentIdx(0);
    setLastResult(null);
    sessionStartIsoRef.current = new Date().toISOString();
    holdStartMsRef.current = null;
    setHoldProgress(0);

    if (settingsRef.current.singingEarWipe && settingsRef.current.earWipeEnabled) {
      setDrillState('ear_wipe');
      const wipeMs = 650;
      dspEngine.playWorkingMemoryEraser(wipeMs);
      const t0 = window.setTimeout(() => {
        promptStartMsRef.current = performance.now();
        setDrillState('listening');
      }, wipeMs + 320);
      timersRef.current.push(t0);
    } else {
      promptStartMsRef.current = performance.now();
      setDrillState('listening');
    }
  };

  const handleSkipPrompt = () => {
    if (drillState !== 'listening') return;
    const targetPc = targetQueueRef.current[currentIdxRef.current];
    if (targetPc === undefined) return;
    advanceAfterFeedback({
      trialIndex: currentIdxRef.current,
      targetPitchClass: targetPc,
      detectedPitchClass: frame?.pitchClass ?? null,
      detectedOctave: frame?.octave ?? null,
      centsError: null,
      timeToLockMs: null,
      outcome: 'skipped',
      timestampIso: new Date().toISOString(),
    });
  };

  const handleStopDrill = () => {
    clearTimers();
    dspEngine.stopAll(0.015);
    if (trialsRef.current.length > 0 && drillState !== 'complete') {
      finishSingingSession(trialsRef.current);
    } else {
      setDrillState('idle');
    }
  };

  const targetPc = targetQueue[currentIdx];
  const centsBarPct =
    frame?.centsError !== null && frame?.centsError !== undefined
      ? Math.max(0, Math.min(100, 50 + (frame.centsError / 50) * 50))
      : 50;
  const signalLevelPct = frame ? Math.min(100, Math.round(frame.rms * 420)) : 0;

  // =========================================================================
  // SINGING CALIBRATION VIEW (PITCH METER + REFERENCE AUDITION)
  // =========================================================================
  if (mode === 'singing_calibration') {
    return (
      <div className="mx-auto max-w-5xl px-5 sm:px-8 py-6">
        <div className="space-y-6">
          <div className="pb-4 border-b border-zinc-900/[0.06] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-4">
            <h1 className="text-lg font-bold text-zinc-900 dark:text-white">
              Mic Tuner
            </h1>
            <button
              type="button"
              onClick={() => (micActive ? stopMic() : void startMic())}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90 shrink-0 ${
                micActive
                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                  : 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214]'
              }`}
            >
              {micActive ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              {micActive ? 'Stop Mic' : 'Start Mic'}
            </button>
          </div>

          {micError && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{micError}</span>
            </div>
          )}

          {/* Open Live Chromatic Tuner Meter */}
          <div className="py-6 text-center space-y-4">
            <div className="tabular-nums text-5xl font-bold text-zinc-900 dark:text-white">
              {frame?.pitchClass !== null && frame?.pitchClass !== undefined
                ? `${getPitchName(frame.pitchClass, conv)}${frame.octave}`
                : '—'}
            </div>
            <div className="tabular-nums text-xs text-zinc-500 dark:text-slate-400">
              {frame?.frequencyHz
                ? `${frame.frequencyHz.toFixed(1)} Hz · ${frame.centsError !== null && frame.centsError >= 0 ? '+' : ''}${frame.centsError ?? 0}¢`
                : micActive
                  ? 'Sing a note…'
                  : 'Press Start Mic'}
            </div>

            {/* ±50 Cents Deviation Scale */}
            <div className="max-w-md mx-auto pt-2">
              <div className="relative h-2.5 bg-zinc-900/[0.07] dark:bg-white/[0.07] rounded-full overflow-hidden">
                <div
                  className="absolute top-0 bottom-0 bg-emerald-500/25"
                  style={{
                    left: `${50 - settings.singingToleranceCents}%`,
                    width: `${settings.singingToleranceCents * 2}%`,
                  }}
                />
                <div className="absolute top-0 bottom-0 left-1/2 w-0.5 bg-zinc-400 dark:bg-slate-500 -translate-x-1/2" />
                {frame?.centsError !== null && frame?.centsError !== undefined && (
                  <div
                    className={`absolute top-0 bottom-0 w-2.5 rounded-full -translate-x-1/2 transition-all duration-75 ${
                      Math.abs(frame.centsError) <= settings.singingToleranceCents
                        ? 'bg-emerald-500'
                        : 'bg-amber-500'
                    }`}
                    style={{ left: `${centsBarPct}%` }}
                  />
                )}
              </div>
              <div className="flex justify-between text-[11px] text-zinc-400 dark:text-slate-500 mt-1.5 tabular-nums">
                <span>Flat</span>
                <span>±{settings.singingToleranceCents}¢</span>
                <span>Sharp</span>
              </div>
            </div>
          </div>

          {/* Reference Pitch Audition Pad */}
          <div className="space-y-3 pt-5 border-t border-zinc-900/[0.06] dark:border-white/[0.06]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-500 dark:text-slate-400">
                Reference ({getTimbreShortLabel(settings.singingRefTimbre)})
              </span>
              <div className="inline-flex p-0.5 bg-zinc-900/[0.05] dark:bg-white/[0.05] rounded-full">
                {[3, 4, 5].map((oct) => (
                  <button
                    key={oct}
                    type="button"
                    onClick={() => setCalOctave(oct)}
                    className={`px-3 py-1 text-xs rounded-full cursor-pointer ${
                      calOctave === oct
                        ? 'bg-white dark:bg-white/[0.14] text-zinc-900 dark:text-white font-semibold'
                        : 'text-zinc-500 dark:text-slate-400'
                    }`}
                  >
                    Oct {oct}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {activePcs.map((pc) => {
                const midi = (calOctave + 1) * 12 + pc;
                return (
                  <button
                    key={pc}
                    type="button"
                    onClick={() => {
                      dspEngine.unlock();
                      dspEngine.stopAll(0.015);
                      dspEngine.playNote(midi, settings.singingRefTimbre, {
                        durationSec: Math.max(0.9, settings.stimulusDurationSec),
                      });
                    }}
                    className="py-3 rounded-2xl bg-zinc-900/[0.04] dark:bg-white/[0.045] hover:bg-zinc-900/[0.08] dark:hover:bg-white/[0.09] text-sm font-semibold text-zinc-900 dark:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-emerald-500" />
                    {midiToNoteLabel(midi, conv)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // ABSOLUTE PITCH SINGING VIEW (BLIND MIC CHROMA VERIFICATION)
  // =========================================================================
  const hitsCount = trials.filter((t) => t.outcome === 'hit').length;
  const hitAcc = trials.length > 0 ? Math.round((hitsCount / trials.length) * 100) : 0;

  return (
    <div className="mx-auto max-w-4xl px-5 sm:px-8 py-6 space-y-6">
      {/* Open Header Controls */}
      <div className="pb-4 border-b border-zinc-900/[0.06] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-base font-bold text-zinc-900 dark:text-white">
            Sing Note
          </h1>
          <span className="text-xs text-zinc-500 dark:text-slate-400 tabular-nums">
            {settings.singingIgnoreOctave ? 'Any Octave' : 'Octave 4'} · ±
            {settings.singingToleranceCents}¢
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              onUpdateSettings({ singingGuidedMeter: !settings.singingGuidedMeter })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-full bg-zinc-900/[0.05] dark:bg-white/[0.06] text-zinc-700 dark:text-slate-200 cursor-pointer"
          >
            {settings.singingGuidedMeter ? (
              <>
                <Eye className="w-3.5 h-3.5 text-emerald-500" /> Meter On
              </>
            ) : (
              <>
                <EyeOff className="w-3.5 h-3.5 text-amber-500" /> Meter Off
              </>
            )}
          </button>

          {drillState === 'idle' || drillState === 'complete' ? (
            <button
              type="button"
              onClick={() => void handleStartSingingDrill()}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold rounded-full bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {drillState === 'complete' ? 'Again' : 'Start'}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStopDrill}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-full bg-rose-500/12 text-rose-600 dark:text-rose-300 cursor-pointer"
            >
              <Square className="w-3 h-3" /> Stop
            </button>
          )}
        </div>
      </div>

      {micError && (
        <div className="flex items-start gap-2.5 p-4 rounded-2xl bg-rose-500/10 text-xs text-rose-600 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{micError}</span>
        </div>
      )}

      {/* Open Main Singing Stage */}
      <div className="py-6 sm:py-8 text-center space-y-5">
        {drillState === 'idle' ? (
          <div className="py-6 space-y-3">
            <div className="w-14 h-14 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-500 flex items-center justify-center mx-auto">
              <Mic className="w-6 h-6" />
            </div>
            <div className="text-base font-bold text-slate-900 dark:text-slate-100">
              {activePcs.map((pc) => getPitchName(pc, conv)).join(' · ')}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Press Start and sing each note into your mic.
            </p>
          </div>
        ) : drillState === 'complete' ? (
          <div className="py-6 space-y-2.5">
            <CheckCircle2 className="w-11 h-11 text-emerald-500 mx-auto" />
            <div className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Done
            </div>
            <div className="tabular-nums text-sm text-slate-600 dark:text-slate-300">
              {hitsCount}/{trials.length} ({hitAcc}%)
            </div>
          </div>
        ) : (
          <>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
              {currentIdx + 1} / {targetQueue.length} ·{' '}
              {drillState === 'ear_wipe'
                ? 'Ear Wipe'
                : drillState === 'feedback'
                  ? lastResult?.outcome === 'hit'
                    ? `Correct (${lastResult.centsError !== null && lastResult.centsError >= 0 ? '+' : ''}${lastResult.centsError ?? 0}¢)`
                    : 'Listen'
                  : 'Sing Now'}
            </div>

            {/* Target Prompt + Hold Progress Ring */}
            <div className="relative mx-auto w-52 h-52 flex items-center justify-center">
              <svg viewBox="0 0 200 200" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle
                  cx="100"
                  cy="100"
                  r="86"
                  fill="none"
                  className="stroke-slate-200 dark:stroke-[#1E293B]"
                  strokeWidth="8"
                />
                <circle
                  cx="100"
                  cy="100"
                  r="86"
                  fill="none"
                  stroke={
                    drillState === 'feedback'
                      ? lastResult?.outcome === 'hit'
                        ? '#10B981'
                        : '#F59E0B'
                      : '#10B981'
                  }
                  strokeWidth="8"
                  strokeDasharray={2 * Math.PI * 86}
                  strokeDashoffset={
                    2 *
                    Math.PI *
                    86 *
                    (1 - (drillState === 'feedback' ? 1 : holdProgress))
                  }
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xs text-slate-500 dark:text-slate-400">Sing</span>
                <span className="font-mono text-5xl font-bold text-slate-900 dark:text-slate-100 mt-1">
                  {targetPc !== undefined
                    ? settings.singingIgnoreOctave
                      ? getPitchName(targetPc, conv)
                      : `${getPitchName(targetPc, conv)}4`
                    : '—'}
                </span>
              </div>
            </div>

            {/* Live Meter (Guided vs Blind) */}
            <div className="max-w-md mx-auto space-y-2.5">
              {settings.singingGuidedMeter ? (
                <>
                  <div className="font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                    Detected:{' '}
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {frame?.pitchClass !== null && frame?.pitchClass !== undefined
                        ? `${getPitchName(frame.pitchClass, conv)}${frame.octave} (${frame.centsError !== null && frame.centsError >= 0 ? '+' : ''}${frame.centsError ?? 0}¢)`
                        : 'Listening…'}
                    </span>
                  </div>
                  <div className="relative h-2.5 bg-slate-200 dark:bg-[#162032] rounded-full overflow-hidden">
                    <div className="absolute top-0 bottom-0 left-1/2 w-0.5 bg-slate-400 -translate-x-1/2" />
                    {frame?.centsError !== null && frame?.centsError !== undefined && (
                      <div
                        className="absolute top-0 bottom-0 w-2.5 rounded-full bg-emerald-500 -translate-x-1/2 transition-all duration-75"
                        style={{ left: `${centsBarPct}%` }}
                      />
                    )}
                  </div>
                </>
              ) : (
                <div className="space-y-1.5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Blind Mode Active — Input Level
                  </div>
                  <div className="h-2 bg-slate-200 dark:bg-[#162032] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-75"
                      style={{ width: `${signalLevelPct}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {drillState === 'listening' && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleSkipPrompt}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-full bg-zinc-900/[0.05] dark:bg-white/[0.06] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.1] transition-colors cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  Skip &amp; Hear Reference
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
