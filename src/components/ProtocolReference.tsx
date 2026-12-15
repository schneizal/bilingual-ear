import React from 'react';
import { Volume2, Waves } from 'lucide-react';
import { dspEngine, midiToFrequency, SampleLoadStatus } from '../audio/dspEngine';
import {
  CustomSoundPackRecord,
  LabSettings,
  SoundPackMeta,
  TIERS,
  TimbreId,
} from '../types/psychophysics';
import { getPitchName, midiToNoteLabel } from '../utils/psychophysics';
import { SoundPackManager } from './SoundPackManager';

interface ProtocolReferenceProps {
  settings: LabSettings;
  soundPacks: SoundPackMeta[];
  loadStatus: SampleLoadStatus;
  onUpdateSettings: (patch: Partial<LabSettings>) => void;
  onAddCustomPack: (pack: CustomSoundPackRecord) => Promise<void>;
  onToggleCustomPackClass: (packId: string, isPianoLike: boolean) => Promise<void>;
  onDeleteCustomPack: (packId: string) => Promise<void>;
}

const AUDITION_MIDIS = [
  { midi: 48, label: 'C3 (Lower Bound)' },
  { midi: 60, label: 'C4 (Middle C)' },
  { midi: 69, label: 'A4 (440.0 Hz)' },
  { midi: 77, label: 'F5' },
  { midi: 84, label: 'C6 (Upper Bound)' },
] as const;

export const ProtocolReference: React.FC<ProtocolReferenceProps> = ({
  settings,
  soundPacks,
  loadStatus,
  onUpdateSettings,
  onAddCustomPack,
  onToggleCustomPackClass,
  onDeleteCustomPack,
}) => {
  const [selectedMidi, setSelectedMidi] = React.useState<number>(69);
  const [lastPlayed, setLastPlayed] = React.useState<string>(
    'Ready to audition studio audio engine'
  );
  const conv = settings.enharmonicConvention;

  const handleAuditionTimbre = async (timbre: TimbreId, label: string) => {
    await dspEngine.unlockAsync();
    await dspEngine.ensureTimbresReady([timbre]);
    dspEngine.stopAll(0.015);
    const timing = dspEngine.playNote(selectedMidi, timbre, {
      durationSec: settings.stimulusDurationSec,
    });
    const sourceTag =
      settings.audioEngineMode === 'sampled' && dspEngine.isSmplrReady(timbre)
        ? 'Studio Sampled'
        : 'Web Audio Synth';
    setLastPlayed(
      `${label} (${sourceTag}) · ${midiToNoteLabel(selectedMidi, conv)} (${timing.frequencyHz.toFixed(2)} Hz) · Audio latency ~${dspEngine.getEstimatedLatencyMs()} ms`
    );
  };

  const handleAuditionEarWipe = () => {
    dspEngine.unlock();
    dspEngine.stopAll(0.015);
    const handle = dspEngine.playWorkingMemoryEraser();
    setLastPlayed(
      `Working-Memory Eraser · Paul Kellet Pink Noise + Microtonal Glides (${handle.durationMs} ms) · Reverb Ducked`
    );
  };

  return (
    <div className="mx-auto max-w-5xl px-5 sm:px-8 py-6 divide-y divide-zinc-900/[0.07] dark:divide-white/[0.07] [&>div]:py-6 [&>section]:py-6">
      <div className="pt-0">
        <h1 className="text-xl font-bold text-zinc-900 dark:text-white">
          Sound Test
        </h1>
      </div>

      {/* Sound Bench */}
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-zinc-900 dark:text-white">
              Try Sounds
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
              {lastPlayed}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {AUDITION_MIDIS.map((m) => (
              <button
                key={m.midi}
                type="button"
                onClick={() => setSelectedMidi(m.midi)}
                className={`px-3 py-1.5 text-xs rounded-full transition-colors whitespace-nowrap cursor-pointer ${
                  selectedMidi === m.midi
                    ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                    : 'bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-600 dark:text-slate-300 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.09]'
                }`}
              >
                {m.label.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {soundPacks.map((pack) => (
            <button
              key={pack.id}
              type="button"
              onClick={() => void handleAuditionTimbre(pack.id, pack.label)}
              className="group text-left p-4 rounded-2xl bg-zinc-900/[0.035] dark:bg-white/[0.035] hover:bg-zinc-900/[0.07] dark:hover:bg-white/[0.07] transition-colors flex flex-col justify-between gap-3 cursor-pointer"
            >
              <div>
                <div className="text-sm font-semibold text-zinc-900 dark:text-white">
                  {pack.label}
                </div>
                <div className="text-xs text-zinc-500 dark:text-slate-400 mt-0.5">
                  {pack.isPianoLike ? 'Piano' : 'Non-piano'}
                </div>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                <Volume2 className="w-3.5 h-3.5" />
                Play {midiToNoteLabel(selectedMidi, conv)}
              </div>
            </button>
          ))}
        </div>

        <div className="pt-4 border-t border-zinc-900/[0.06] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-4">
          <span className="text-sm font-semibold text-zinc-900 dark:text-white">
            Ear Wipe
          </span>
          <button
            type="button"
            onClick={handleAuditionEarWipe}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full bg-zinc-900/[0.06] dark:bg-white/[0.07] text-zinc-900 dark:text-zinc-100 hover:bg-zinc-900/[0.1] dark:hover:bg-white/[0.12] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Waves className="w-3.5 h-3.5" />
            Test Ear Wipe
          </button>
        </div>
      </div>

      {/* Sound Packs Manager & Custom Uploader */}
      <SoundPackManager
        settings={settings}
        soundPacks={soundPacks}
        loadStatus={loadStatus}
        onUpdateSettings={onUpdateSettings}
        onAddCustomPack={onAddCustomPack}
        onToggleCustomPackClass={onToggleCustomPackClass}
        onDeleteCustomPack={onDeleteCustomPack}
      />

      {/* 5-Tier Roadmap (Open List) */}
      <div className="space-y-4">
        <h2 className="text-base font-bold text-zinc-900 dark:text-white">
          5-Tier Roadmap
        </h2>
        <div className="divide-y divide-zinc-900/[0.06] dark:divide-white/[0.06]">
          {TIERS.map((tier) => (
            <div
              key={tier.id}
              className={`py-3.5 px-3 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                tier.id === settings.activeTier
                  ? 'bg-zinc-900/[0.045] dark:bg-white/[0.06]'
                  : ''
              }`}
            >
              <div className="text-sm font-semibold text-zinc-900 dark:text-white">
                {tier.name}{' '}
                <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400">
                  · {tier.pitchClasses.length} notes
                </span>
              </div>
              <div className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                {tier.pitchClasses.map((pc) => getPitchName(pc, conv)).join(' · ')}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
