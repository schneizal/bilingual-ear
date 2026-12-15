import React from 'react';
import { ArrowRight, Pause, Play, RotateCcw, Volume2, VolumeX, Waves } from 'lucide-react';
import { dspEngine } from '../audio/dspEngine';
import { AppRoute, LabSettings } from '../types/psychophysics';

interface ResetBreakViewProps {
  settings: LabSettings;
  onNavigate: (route: AppRoute) => void;
}

export const ResetBreakView: React.FC<ResetBreakViewProps> = ({
  settings,
  onNavigate,
}) => {
  const totalSeconds = settings.resetBreakMinutes * 60;
  const [secondsLeft, setSecondsLeft] = React.useState<number>(totalSeconds);
  const [running, setRunning] = React.useState<boolean>(false);
  const [washoutActive, setWashoutActive] = React.useState<boolean>(false);

  React.useEffect(() => {
    setSecondsLeft(totalSeconds);
    setRunning(false);
  }, [totalSeconds]);

  React.useEffect(() => {
    return () => {
      dspEngine.stopAmbientWashout(0.15);
    };
  }, []);

  React.useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          dspEngine.stopAmbientWashout(0.3);
          setWashoutActive(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  const toggleWashout = () => {
    dspEngine.unlock();
    if (washoutActive) {
      dspEngine.stopAmbientWashout(0.25);
      setWashoutActive(false);
    } else {
      dspEngine.startAmbientWashout();
      setWashoutActive(true);
    }
  };

  const handleTriggerSingleWipe = () => {
    dspEngine.unlock();
    if (washoutActive) {
      dspEngine.stopAmbientWashout(0.1);
      setWashoutActive(false);
    }
    dspEngine.playWorkingMemoryEraser(1500);
  };

  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const progress = totalSeconds > 0 ? secondsLeft / totalSeconds : 0;
  const radius = 104;
  const circ = 2 * Math.PI * radius;

  return (
    <div className="mx-auto max-w-4xl px-5 sm:px-8 py-8 sm:py-12">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-10 items-center">
        {/* Clean Countdown Ring */}
        <div className="relative mx-auto w-56 h-56 flex items-center justify-center">
          <svg viewBox="0 0 240 240" className="w-full h-full -rotate-90" aria-hidden="true">
            <circle
              cx="120"
              cy="120"
              r={radius}
              fill="none"
              className="stroke-slate-200 dark:stroke-[#1E293B]"
              strokeWidth="8"
            />
            <circle
              cx="120"
              cy="120"
              r={radius}
              fill="none"
              stroke={secondsLeft === 0 ? '#3D9970' : 'currentColor'}
              className="text-zinc-900 dark:text-[#EDEDEA]"
              strokeWidth="8"
              strokeDasharray={circ}
              strokeDashoffset={circ * (1 - progress)}
              strokeLinecap="round"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="tabular-nums text-4xl font-bold text-slate-900 dark:text-slate-100">
              {mins}:{secs}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {secondsLeft === 0
                ? 'Done'
                : washoutActive
                  ? 'Pink Noise On'
                  : running
                    ? 'Resting'
                    : 'Ready'}
            </span>
          </div>
        </div>

        {/* Controls */}
        <div className="space-y-4">
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Ear Reset
          </h1>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                dspEngine.unlock();
                if (secondsLeft === 0) setSecondsLeft(totalSeconds);
                setRunning((r) => !r);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 transition-opacity cursor-pointer"
            >
              {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {running ? 'Pause' : 'Start'}
            </button>

            <button
              type="button"
              onClick={() => {
                setRunning(false);
                setSecondsLeft(totalSeconds);
                dspEngine.stopAmbientWashout(0.2);
                setWashoutActive(false);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-medium bg-zinc-900/[0.05] dark:bg-white/[0.06] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.1] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-zinc-900/[0.07] dark:border-white/[0.07]">
            <button
              type="button"
              onClick={toggleWashout}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                washoutActive
                  ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                  : 'bg-zinc-900/[0.045] dark:bg-white/[0.06] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.1]'
              }`}
            >
              {washoutActive ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
              {washoutActive ? 'Stop Pink Noise' : 'Pink Noise'}
            </button>

            <button
              type="button"
              onClick={handleTriggerSingleWipe}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium bg-zinc-900/[0.045] dark:bg-white/[0.06] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.1] transition-colors cursor-pointer"
            >
              <Waves className="w-3.5 h-3.5" />
              Ear Wipe
            </button>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={() => {
                dspEngine.stopAmbientWashout(0.15);
                onNavigate('block4_verification');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Go to Blind Test
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
