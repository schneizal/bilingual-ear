import React from 'react';
import {
  ALL_PITCH_CLASSES,
  EnharmonicConvention,
  PITCH_FORMANT_CUES,
  PitchClass,
  QualiaPalette,
  TrialPhase,
} from '../types/psychophysics';
import { getPitchHotkeyMap, getPitchName } from '../utils/psychophysics';

export interface WheelFeedbackState {
  outcome: 'hit' | 'miss' | 'timeout' | null;
  targetPitchClass: PitchClass | null;
  guessedPitchClass: PitchClass | null;
  reactionTimeMs: number | null;
  noteLabel?: string;
  timbreLabel?: string;
}

interface ChromaWheelProps {
  activePitchClasses: readonly PitchClass[];
  enharmonicConvention?: EnharmonicConvention;
  rotationDeg: number;
  phase: TrialPhase;
  /** 1.0 = full window remaining, 0.0 = cutoff reached */
  countdownProgress: number;
  remainingMs: number;
  elapsedMs?: number;
  cutoffEnabled?: boolean;
  cutoffMs: number;
  trialNumber?: number;
  totalTrials?: number;
  qualiaEnabled: boolean;
  qualiaPalette: QualiaPalette;
  stillPondEnabled?: boolean;
  showFormantBadges?: boolean;
  cooldownRemainingMs?: number | null;
  interactive: boolean;
  calibrationMode?: boolean;
  lastCalibrationPitch?: PitchClass | null;
  feedback?: WheelFeedbackState;
  centerLabel?: string;
  centerSublabel?: string;
  isDarkTheme?: boolean;
  onSelectPitch: (pc: PitchClass, eventTimeStamp: number) => void;
}

const WHEEL_SIZE = 440;
const CENTER = WHEEL_SIZE / 2;
const NODE_ORBIT_RADIUS = 166;
const RING_RADIUS = 88;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export const ChromaWheel: React.FC<ChromaWheelProps> = ({
  activePitchClasses,
  enharmonicConvention = 'mixed',
  rotationDeg,
  phase,
  countdownProgress,
  remainingMs,
  elapsedMs = 0,
  cutoffEnabled = true,
  cutoffMs,
  trialNumber,
  totalTrials,
  qualiaEnabled,
  qualiaPalette,
  stillPondEnabled = false,
  showFormantBadges = false,
  cooldownRemainingMs = null,
  interactive,
  calibrationMode = false,
  lastCalibrationPitch = null,
  feedback,
  centerLabel,
  centerSublabel,
  isDarkTheme = true,
  onSelectPitch,
}) => {
  const activeSet = React.useMemo(
    () => new Set<PitchClass>(activePitchClasses),
    [activePitchClasses]
  );
  const hotkeyMap = React.useMemo(
    () => getPitchHotkeyMap(activePitchClasses),
    [activePitchClasses]
  );

  const clampedProgress = Math.max(0, Math.min(1, countdownProgress));
  const strokeDashoffset = cutoffEnabled
    ? RING_CIRCUMFERENCE * (1 - clampedProgress)
    : 0;
  const isStillPondBeat1 =
    stillPondEnabled && phase === 'stimulus_active' && elapsedMs < 480;
  const isUrgent = cutoffEnabled && phase === 'stimulus_active' && remainingMs <= 320;
  const isEarWipe = phase === 'ear_wipe';

  let ringStroke = isDarkTheme ? '#EDEDEA' : '#18181B';
  if (phase === 'stimulus_active') {
    ringStroke = isUrgent
      ? '#C68B3C'
      : isStillPondBeat1
        ? isDarkTheme
          ? '#8A8A8E'
          : '#71717A'
        : isDarkTheme
          ? '#EDEDEA'
          : '#18181B';
  } else if (phase === 'feedback') {
    if (feedback?.outcome === 'hit') ringStroke = '#3D9970';
    else if (feedback?.outcome === 'miss' || feedback?.outcome === 'timeout')
      ringStroke = '#C85A53';
  } else if (phase === 'ear_wipe') {
    ringStroke = '#71717A';
  } else if (phase === 'silent_gap' || phase === 'arming') {
    ringStroke = isDarkTheme ? '#3F3F46' : '#A1A1AA';
  } else if (calibrationMode) {
    ringStroke = isDarkTheme ? '#EDEDEA' : '#18181B';
  }

  const outerRingStroke = isDarkTheme ? 'rgba(255,255,255,0.08)' : 'rgba(24,24,27,0.09)';
  const activeSpokeStroke = isDarkTheme ? 'rgba(255,255,255,0.13)' : 'rgba(24,24,27,0.14)';
  const inactiveSpokeStroke = isDarkTheme ? 'rgba(255,255,255,0.04)' : 'rgba(24,24,27,0.05)';
  const wellFill = isDarkTheme ? '#111214' : '#F8F7F4';
  const trackBgStroke = isDarkTheme ? 'rgba(255,255,255,0.07)' : 'rgba(24,24,27,0.08)';

  return (
    <div
      className="relative mx-auto w-full max-w-[380px] aspect-square select-none"
      style={{ touchAction: 'manipulation' }}
      aria-label="Pitch Wheel"
    >
      <svg
        viewBox={`0 0 ${WHEEL_SIZE} ${WHEEL_SIZE}`}
        className="w-full h-full overflow-visible pointer-events-none"
        aria-hidden="true"
      >
        <circle
          cx={CENTER}
          cy={CENTER}
          r={NODE_ORBIT_RADIUS + 34}
          fill="none"
          stroke={outerRingStroke}
          strokeWidth="1"
          strokeDasharray="2 6"
        />

        <circle
          cx={CENTER}
          cy={CENTER}
          r={NODE_ORBIT_RADIUS}
          fill="none"
          stroke={outerRingStroke}
          strokeWidth="1.25"
        />

        {ALL_PITCH_CLASSES.map((pc) => {
          const angleDeg = pc * 30 + rotationDeg - 90;
          const rad = (angleDeg * Math.PI) / 180;
          const isActive = activeSet.has(pc);
          const x1 = CENTER + Math.cos(rad) * (RING_RADIUS + 14);
          const y1 = CENTER + Math.sin(rad) * (RING_RADIUS + 14);
          const x2 = CENTER + Math.cos(rad) * (NODE_ORBIT_RADIUS - 30);
          const y2 = CENTER + Math.sin(rad) * (NODE_ORBIT_RADIUS - 30);

          return (
            <line
              key={pc}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={isActive ? activeSpokeStroke : inactiveSpokeStroke}
              strokeWidth={isActive ? '1.25' : '1'}
            />
          );
        })}

        <circle
          cx={CENTER}
          cy={CENTER}
          r={RING_RADIUS + 10}
          fill={wellFill}
          stroke={outerRingStroke}
          strokeWidth="1"
        />

        <circle
          cx={CENTER}
          cy={CENTER}
          r={RING_RADIUS}
          fill="none"
          stroke={trackBgStroke}
          strokeWidth="6"
        />

        <circle
          cx={CENTER}
          cy={CENTER}
          r={RING_RADIUS}
          fill="none"
          stroke={ringStroke}
          strokeWidth="6"
          strokeLinecap="butt"
          strokeDasharray={RING_CIRCUMFERENCE}
          strokeDashoffset={
            phase === 'stimulus_active'
              ? strokeDashoffset
              : phase === 'idle' || phase === 'paused' || phase === 'complete'
                ? RING_CIRCUMFERENCE * 0.001
                : 0
          }
          transform={`rotate(-90 ${CENTER} ${CENTER})`}
          opacity={
            phase === 'idle' || phase === 'paused'
              ? 0.25
              : phase === 'silent_gap' || phase === 'arming'
                ? 0.35
                : 1
          }
        />

        {isEarWipe && (
          <circle
            cx={CENTER}
            cy={CENTER}
            r={RING_RADIUS - 11}
            fill="none"
            stroke="#94A3B8"
            strokeWidth="1.5"
            strokeDasharray="4 4"
            opacity="0.7"
          />
        )}
      </svg>

      {/* Center Readout Overlay */}
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-12 text-center">
        {phase === 'stimulus_active' ? (
          <>
            <span
              className={`text-xs font-semibold tracking-wide ${
                isStillPondBeat1
                  ? 'text-zinc-500 dark:text-zinc-400'
                  : isUrgent
                    ? 'text-amber-600 dark:text-amber-400'
                    : stillPondEnabled
                      ? 'text-zinc-900 dark:text-[#EDEDEA]'
                      : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              {stillPondEnabled
                ? isStillPondBeat1
                  ? 'Listen · Silent'
                  : 'Tap Now'
                : 'Tap Note'}
            </span>
            <span
              className={`tabular-nums text-3xl sm:text-4xl mt-0.5 font-semibold tracking-tight ${
                isUrgent
                  ? 'text-amber-600 dark:text-amber-400'
                  : isStillPondBeat1
                    ? 'text-zinc-600 dark:text-zinc-300'
                    : 'text-zinc-900 dark:text-white'
              }`}
            >
              {cutoffEnabled
                ? `${(Math.max(0, remainingMs) / 1000).toFixed(1)}s`
                : `${(Math.max(0, elapsedMs) / 1000).toFixed(1)}s`}
            </span>
            {trialNumber !== undefined && totalTrials !== undefined && (
              <span className="tabular-nums text-xs text-slate-500 mt-1">
                {trialNumber} / {totalTrials}
              </span>
            )}
          </>
        ) : phase === 'feedback' && feedback ? (
          <>
            <span
              className={`text-xs font-semibold ${
                feedback.outcome === 'hit'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {feedback.outcome === 'hit'
                ? 'Correct'
                : feedback.outcome === 'timeout'
                  ? 'Too Slow'
                  : 'Wrong'}
            </span>
            <span className="tabular-nums text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 mt-0.5">
              {feedback.noteLabel ??
                (feedback.targetPitchClass !== null
                  ? getPitchName(feedback.targetPitchClass, enharmonicConvention)
                  : '—')}
            </span>
            <span className="tabular-nums text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {feedback.outcome === 'timeout'
                ? `>${(cutoffMs / 1000).toFixed(1)}s`
                : feedback.reactionTimeMs !== null
                  ? `${feedback.reactionTimeMs} ms`
                  : ''}
              {feedback.timbreLabel ? ` · ${feedback.timbreLabel}` : ''}
            </span>
            {feedback.outcome !== 'hit' &&
              cooldownRemainingMs !== null &&
              cooldownRemainingMs > 0 && (
                <span className="tabular-nums text-[11px] font-medium text-rose-500 dark:text-rose-300 mt-1">
                  Wait {(cooldownRemainingMs / 1000).toFixed(1)}s
                </span>
              )}
          </>
        ) : phase === 'ear_wipe' ? (
          <>
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Ear Wipe
            </span>
          </>
        ) : phase === 'silent_gap' || phase === 'arming' ? (
          <>
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Get Ready
            </span>
            {trialNumber !== undefined && totalTrials !== undefined && (
              <span className="tabular-nums text-xs text-slate-500 mt-1">
                {trialNumber} / {totalTrials}
              </span>
            )}
          </>
        ) : phase === 'paused' ? (
          <>
            <span className="text-sm font-semibold text-amber-500 dark:text-amber-400">
              Paused
            </span>
          </>
        ) : (
          <>
            <span className="text-base font-bold text-slate-800 dark:text-slate-100">
              {centerLabel ?? 'Ready'}
            </span>
            {centerSublabel && (
              <span className="tabular-nums text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {centerSublabel}
              </span>
            )}
          </>
        )}
      </div>

      {/* 12 Circular Chroma Nodes at 30-degree intervals */}
      {ALL_PITCH_CLASSES.map((pc) => {
        const angleDeg = pc * 30 + rotationDeg - 90;
        const rad = (angleDeg * Math.PI) / 180;
        const leftPct = ((CENTER + Math.cos(rad) * NODE_ORBIT_RADIUS) / WHEEL_SIZE) * 100;
        const topPct = ((CENTER + Math.sin(rad) * NODE_ORBIT_RADIUS) / WHEEL_SIZE) * 100;

        const isActive = activeSet.has(pc);
        const canTap = isActive && interactive && !isStillPondBeat1;
        const qualiaColor = qualiaPalette[pc];
        const pitchLabel = getPitchName(pc, enharmonicConvention);

        const isFeedbackPhase = phase === 'feedback' && feedback;
        const isCorrectReveal = isFeedbackPhase && feedback.targetPitchClass === pc;
        const isWrongGuess =
          isFeedbackPhase &&
          feedback.outcome === 'miss' &&
          feedback.guessedPitchClass === pc;
        const isCalibrationHighlight = calibrationMode && lastCalibrationPitch === pc;

        let borderColor = isActive
          ? isDarkTheme
            ? 'rgba(255,255,255,0.16)'
            : 'rgba(24,24,27,0.18)'
          : isDarkTheme
            ? 'rgba(255,255,255,0.06)'
            : 'rgba(24,24,27,0.07)';
        let bgColor = isActive
          ? isDarkTheme
            ? '#1A1C20'
            : '#FFFFFF'
          : isDarkTheme
            ? '#141518'
            : '#F1EFEA';
        let textColor = isActive
          ? isDarkTheme
            ? '#EDEDEA'
            : '#18181B'
          : isDarkTheme
            ? '#52525B'
            : '#A1A1AA';
        let boxShadow = isActive && !isDarkTheme ? '0 1px 4px rgba(24,24,27,0.06)' : 'none';

        if (isActive && qualiaEnabled && !isFeedbackPhase) {
          borderColor = `${qualiaColor}B3`;
          boxShadow = `0 0 12px -4px ${qualiaColor}44`;
        }

        if (isCalibrationHighlight) {
          borderColor = qualiaEnabled ? qualiaColor : isDarkTheme ? '#EDEDEA' : '#18181B';
          bgColor = isDarkTheme ? '#24272D' : '#18181B';
          textColor = '#FFFFFF';
          boxShadow = qualiaEnabled ? `0 0 16px -2px ${qualiaColor}66` : 'none';
        }

        if (isCorrectReveal) {
          const isHit = feedback?.outcome === 'hit';
          borderColor = isHit ? '#3D9970' : isDarkTheme ? '#EDEDEA' : '#18181B';
          bgColor = isHit
            ? isDarkTheme
              ? '#183227'
              : '#EBF7F1'
            : isDarkTheme
              ? '#24272D'
              : '#EAE8E3';
          textColor = isDarkTheme ? '#FFFFFF' : '#18181B';
          boxShadow = 'none';
        } else if (isWrongGuess) {
          borderColor = '#C85A53';
          bgColor = isDarkTheme ? '#331D1C' : '#FBECEB';
          textColor = isDarkTheme ? '#F5C4C0' : '#8F2E28';
          boxShadow = 'none';
        }

        return (
          <button
            key={pc}
            type="button"
            disabled={!canTap}
            aria-label={`Pitch class ${pitchLabel}${isActive ? '' : ' (inactive)'}`}
            onPointerDown={(e) => {
              if (!canTap) return;
              e.preventDefault();
              onSelectPitch(pc, performance.now());
            }}
            onKeyDown={(e) => {
              if (!canTap) return;
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectPitch(pc, performance.now());
              }
            }}
            style={{
              left: `${leftPct}%`,
              top: `${topPct}%`,
              borderColor,
              backgroundColor: bgColor,
              color: textColor,
              boxShadow,
              touchAction: 'manipulation',
            }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full flex flex-col items-center justify-center font-mono font-semibold border-2 transition-transform duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[#F8F7F4] dark:focus-visible:ring-offset-[#111214] ${
              isActive
                ? activePitchClasses.length > 6
                  ? showFormantBadges
                    ? 'w-[48px] h-[48px] sm:w-[68px] sm:h-[68px] text-xs sm:text-base z-10 leading-none'
                    : 'w-[48px] h-[48px] sm:w-[60px] sm:h-[60px] text-sm sm:text-lg z-10'
                  : showFormantBadges
                    ? 'w-[60px] h-[60px] sm:w-[68px] sm:h-[68px] text-sm sm:text-base z-10 leading-none'
                    : 'w-[52px] h-[52px] sm:w-[60px] sm:h-[60px] text-base sm:text-lg z-10'
                : 'w-[34px] h-[34px] sm:w-[38px] sm:h-[38px] text-xs opacity-55 pointer-events-none z-0'
            } ${
              isActive && isStillPondBeat1
                ? 'opacity-50 pointer-events-none'
                : canTap
                  ? 'cursor-pointer hover:scale-105 active:scale-95'
                  : isActive
                    ? 'cursor-default'
                    : ''
            }`}
          >
            <span>{pitchLabel}</span>
            {isActive && showFormantBadges && (
              <span className="text-[8px] sm:text-[9px] font-sans font-medium opacity-75 mt-0.5 tracking-tight whitespace-nowrap">
                {PITCH_FORMANT_CUES[pc].shortBadge}
              </span>
            )}
            {isActive && hotkeyMap[pc] && (
              <span
                aria-hidden="true"
                className="hidden sm:inline-flex items-center justify-center absolute -top-1 -right-1 w-4 h-4 rounded-full text-[9px] font-mono font-semibold bg-zinc-900 text-white dark:bg-[#EDEDEA] dark:text-[#111214] ring-2 ring-[#F8F7F4] dark:ring-[#111214]"
              >
                {hotkeyMap[pc]}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
