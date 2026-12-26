import React from 'react';
import {
  Activity,
  AudioLines,
  BarChart3,
  EyeOff,
  Gauge,
  Hourglass,
  Layers,
  Mic,
  Music2,
  Palette,
  Radio,
  SlidersHorizontal,
  Sparkles,
  Sunrise,
  Timer,
  Zap,
} from 'lucide-react';
import {
  AppRoute,
  LabSettings,
  RelativePitchSessionRecord,
  RhythmSessionRecord,
  SessionRecord,
  SingingSessionRecord,
} from '../types/psychophysics';
import {
  evaluateTierMastery,
  getActivePitchClasses,
  getLocalDateString,
  getPitchName,
} from '../utils/psychophysics';

interface HubHomeProps {
  settings: LabSettings;
  sessions: SessionRecord[];
  singingSessions: SingingSessionRecord[];
  rpSessions: RelativePitchSessionRecord[];
  rhythmSessions: RhythmSessionRecord[];
  showOverviewButton?: boolean;
  onNavigate: (route: AppRoute) => void;
}

interface HubActionProps {
  label: string;
  icon: React.ReactNode;
  accent?: 'cyan' | 'emerald' | 'indigo' | 'amber';
  onClick: () => void;
}

const HubAction: React.FC<HubActionProps> = ({
  label,
  icon,
  onClick,
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex flex-col items-center text-center py-3 px-2 focus-visible:outline-none cursor-pointer"
    >
      <div className="w-[72px] h-[72px] sm:w-[78px] sm:h-[78px] rounded-full flex items-center justify-center transition-all duration-200 ease-out bg-zinc-900/[0.045] dark:bg-white/[0.06] text-zinc-800 dark:text-[#EDEDEA] group-hover:-translate-y-0.5 group-hover:scale-105 group-hover:bg-zinc-900 group-hover:text-white dark:group-hover:bg-[#EDEDEA] dark:group-hover:text-[#111214] group-active:scale-95 group-focus-visible:ring-2 group-focus-visible:ring-zinc-400">
        {icon}
      </div>
      <span className="mt-3 text-sm font-medium text-zinc-700 dark:text-zinc-300 group-hover:text-zinc-950 dark:group-hover:text-white transition-colors">
        {label}
      </span>
    </button>
  );
};

export const HubHome: React.FC<HubHomeProps> = ({
  settings,
  sessions,
  singingSessions,
  rpSessions,
  rhythmSessions,
  showOverviewButton = false,
  onNavigate,
}) => {
  const today = getLocalDateString();
  const activePcs = getActivePitchClasses(settings);
  const mastery = React.useMemo(
    () => evaluateTierMastery(sessions, settings.activeTier),
    [sessions, settings.activeTier]
  );

  const todayCount = React.useMemo(
    () =>
      sessions
        .filter((s) => s.localDate === today)
        .reduce((acc, s) => acc + s.trials.length, 0) +
      singingSessions
        .filter((s) => s.localDate === today)
        .reduce((acc, s) => acc + s.trials.length, 0) +
      rpSessions
        .filter((s) => s.localDate === today)
        .reduce((acc, s) => acc + s.total, 0) +
      rhythmSessions
        .filter((s) => s.localDate === today)
        .reduce((acc, s) => acc + s.totalExpected, 0),
    [sessions, singingSessions, rpSessions, rhythmSessions, today]
  );

  const ringR = 17;
  const ringCirc = 2 * Math.PI * ringR;
  const ringProg = Math.min(1, mastery.currentConsecutiveDays / 3);

  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8 py-6 sm:py-8">
      {/* Open Inline Status Strip (No Box) */}
      <div className="pb-6 border-b border-zinc-900/[0.06] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="relative w-10 h-10 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 42 42" className="w-10 h-10 -rotate-90" aria-hidden="true">
              <circle
                cx="21"
                cy="21"
                r={ringR}
                fill="none"
                className="stroke-zinc-900/10 dark:stroke-white/10"
                strokeWidth="3.5"
              />
              <circle
                cx="21"
                cy="21"
                r={ringR}
                fill="none"
                stroke={mastery.unlockedByMastery ? '#3D9970' : 'currentColor'}
                className="text-zinc-900 dark:text-[#EDEDEA]"
                strokeWidth="3.5"
                strokeDasharray={ringCirc}
                strokeDashoffset={ringCirc * (1 - ringProg)}
                strokeLinecap="round"
              />
            </svg>
            <span className="absolute tabular-nums text-[10px] font-semibold text-zinc-700 dark:text-slate-200">
              {mastery.currentConsecutiveDays}/3
            </span>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5">
            <span className="text-lg font-bold text-zinc-900 dark:text-white tracking-tight">
              {activePcs
                .map((pc) => getPitchName(pc, settings.enharmonicConvention))
                .join(' · ')}
            </span>
            <span className="text-xs text-zinc-500 dark:text-slate-400 tabular-nums">
              {todayCount} today ·{' '}
              {settings.cutoffEnabled
                ? `${(settings.cutoffMs / 1000).toFixed(1)}s limit`
                : 'No limit'}{' '}
              · {settings.stimulusDurationSec.toFixed(1)}s note
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {showOverviewButton && (
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-full text-zinc-600 dark:text-slate-300 hover:bg-zinc-900/[0.05] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              Overview
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('ai_coach')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-full text-zinc-700 dark:text-slate-200 bg-zinc-900/[0.05] dark:bg-white/[0.06] hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.11] transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            AI Coach
          </button>
          <button
            type="button"
            onClick={() => onNavigate('protocol')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-full text-zinc-600 dark:text-slate-300 hover:bg-zinc-900/[0.05] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <Music2 className="w-3.5 h-3.5" />
            Sound Test
          </button>
          <button
            type="button"
            onClick={() => onNavigate('telemetry')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 transition-opacity cursor-pointer"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Stats
          </button>
        </div>
      </div>

      {/* Seamless Landscape Canvas: Absolute Pitch (Left) | Singing & Relative Pitch (Right) */}
      <div className="pt-8 sm:pt-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-0 items-start">
        {/* Left Zone: Absolute Pitch */}
        <section className="lg:col-span-7 lg:pr-12 space-y-6">
          <h1 className="text-xl font-bold text-zinc-900 dark:text-white tracking-tight">
            Absolute Pitch
          </h1>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-6">
            <HubAction
              label="Practice Drill"
              icon={<Zap className="w-7 h-7" />}
              accent="cyan"
              onClick={() => onNavigate('block2_drill')}
            />
            <HubAction
              label="Calibration"
              icon={<Palette className="w-7 h-7" />}
              accent="cyan"
              onClick={() => onNavigate('block1_calibration')}
            />
            <HubAction
              label="Blind Test"
              icon={<EyeOff className="w-7 h-7" />}
              accent="emerald"
              onClick={() => onNavigate('block4_verification')}
            />
            <HubAction
              label="First Note"
              icon={<Sunrise className="w-7 h-7" />}
              accent="amber"
              onClick={() => onNavigate('cold_boot')}
            />
            <HubAction
              label="Ear Reset"
              icon={<Hourglass className="w-7 h-7" />}
              accent="cyan"
              onClick={() => onNavigate('block3_reset')}
            />
          </div>

          <div className="pt-6 border-t border-zinc-900/[0.06] dark:border-white/[0.06] space-y-5">
            <h2 className="text-lg font-bold text-zinc-900 dark:text-white tracking-tight">
              Rhythm
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-4">
              <HubAction
                label="Tap Rhythm"
                icon={<Timer className="w-7 h-7" />}
                onClick={() => onNavigate('rhythm_tap')}
              />
              <HubAction
                label="Echo Rhythm"
                icon={<Radio className="w-7 h-7" />}
                onClick={() => onNavigate('rhythm_echo')}
              />
              <HubAction
                label="Pulse & Gap"
                icon={<Gauge className="w-7 h-7" />}
                onClick={() => onNavigate('rhythm_pulse')}
              />
              <HubAction
                label="Polyrhythm"
                icon={<SlidersHorizontal className="w-7 h-7" />}
                onClick={() => onNavigate('rhythm_poly')}
              />
            </div>
          </div>
        </section>

        {/* Right Zone: Singing + Relative Pitch separated by whisper hairlines */}
        <div className="lg:col-span-5 lg:border-l lg:border-zinc-900/[0.07] dark:lg:border-white/[0.07] lg:pl-12 space-y-8">
          <section className="space-y-4">
            <h2 className="text-lg font-bold text-zinc-900 dark:text-white tracking-tight">
              Singing
            </h2>
            <div className="grid grid-cols-2 gap-4">
              <HubAction
                label="Sing Note"
                icon={<Mic className="w-7 h-7" />}
                accent="emerald"
                onClick={() => onNavigate('ap_singing')}
              />
              <HubAction
                label="Mic Tuner"
                icon={<Activity className="w-7 h-7" />}
                accent="emerald"
                onClick={() => onNavigate('singing_calibration')}
              />
            </div>
          </section>

          <div className="border-t border-zinc-900/[0.06] dark:border-white/[0.06]" />

          <section className="space-y-4">
            <h2 className="text-lg font-bold text-zinc-900 dark:text-white tracking-tight">
              Relative Pitch
            </h2>
            <div className="grid grid-cols-2 gap-4">
              <HubAction
                label="Intervals"
                icon={<AudioLines className="w-7 h-7" />}
                accent="indigo"
                onClick={() => onNavigate('rp_intervals')}
              />
              <HubAction
                label="Chords"
                icon={<Layers className="w-7 h-7" />}
                accent="indigo"
                onClick={() => onNavigate('rp_chords')}
              />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
