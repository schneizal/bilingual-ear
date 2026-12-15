import React from 'react';
import { CheckCircle2, Moon, Play, RotateCcw, ShieldAlert, Sun } from 'lucide-react';
import {
  ALL_INTERVAL_SEMITONES,
  ALL_PITCH_CLASSES,
  ArpDirection,
  CHORD_QUALITY_LABELS,
  COMPOUND_INTERVAL_SEMITONES,
  ChordQuality,
  ChordVoicing,
  CustomSoundPackRecord,
  DEFAULT_QUALIA_PALETTE,
  EarWipeStyle,
  INTERVAL_DEFINITIONS,
  IntervalDirection,
  LabSettings,
  LabStoreData,
  MAJOR_MINOR_SIMPLE_SEMITONES,
  PitchClass,
  SIMPLE_INTERVAL_SEMITONES,
  SoundPackMeta,
  TIERS,
  TierId,
  TimbreId,
  TriadInversion,
} from '../types/psychophysics';
import {
  DEFAULT_SETTINGS,
  isLabCertifiedConfig,
} from '../storage/labStore';
import {
  getActivePacingPresetId,
  getPitchName,
  midiToNoteLabel,
  PACING_PRESETS,
  RT_CUTOFF_PRESETS,
} from '../utils/psychophysics';
import { MergeSummary, ParsedDataMerge } from '../utils/dataBridge';
import { dspEngine, SampleLoadStatus } from '../audio/dspEngine';
import { DataBridgePanel } from './DataBridgePanel';
import { SoundPackManager } from './SoundPackManager';

interface SettingsViewProps {
  store: LabStoreData;
  settings: LabSettings;
  soundPacks: SoundPackMeta[];
  loadStatus: SampleLoadStatus;
  onUpdateSettings: (patch: Partial<LabSettings>) => void;
  onMergeData: (parsed: ParsedDataMerge, applySettings: boolean) => MergeSummary;
  onAddCustomPack: (pack: CustomSoundPackRecord) => Promise<void>;
  onToggleCustomPackClass: (packId: string, isPianoLike: boolean) => Promise<void>;
  onDeleteCustomPack: (packId: string) => Promise<void>;
}

type SettingsTab = 'general' | 'sounds' | 'timing' | 'singing_rp' | 'backup';

const SwitchRow: React.FC<{
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}> = ({ label, checked, onChange }) => (
  <div className="flex items-center justify-between gap-4 py-1.5">
    <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
      {label}
    </span>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative w-11 h-6 rounded-full transition-colors shrink-0 cursor-pointer ${
        checked ? 'bg-zinc-900 dark:bg-[#EDEDEA]' : 'bg-zinc-300 dark:bg-zinc-700'
      }`}
    >
      <span
        className={`block w-4 h-4 rounded-full transition-transform duration-150 ${
          checked
            ? 'translate-x-6 bg-white dark:bg-[#111214]'
            : 'translate-x-1 bg-white dark:bg-zinc-200'
        }`}
      />
    </button>
  </div>
);

const SliderRow: React.FC<{
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}> = ({ label, valueLabel, min, max, step, value, disabled, onChange }) => (
  <div className={disabled ? 'opacity-40 pointer-events-none' : ''}>
    <div className="flex justify-between text-xs">
      <span className="text-zinc-500 dark:text-zinc-400">{label}</span>
      <span className="tabular-nums font-semibold text-zinc-900 dark:text-white">
        {valueLabel}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="lab-slider w-full mt-2"
    />
  </div>
);

export const SettingsView: React.FC<SettingsViewProps> = ({
  store,
  settings,
  soundPacks,
  loadStatus,
  onUpdateSettings,
  onMergeData,
  onAddCustomPack,
  onToggleCustomPackClass,
  onDeleteCustomPack,
}) => {
  const [activeTab, setActiveTab] = React.useState<SettingsTab>('general');
  const labCertified = isLabCertifiedConfig(settings);
  const conv = settings.enharmonicConvention;

  const toggleCustomPitch = (pc: PitchClass) => {
    const exists = settings.customPitchClasses.includes(pc);
    if (exists) {
      if (settings.customPitchClasses.length <= 2) return;
      onUpdateSettings({
        customPitchClasses: settings.customPitchClasses.filter((p) => p !== pc),
      });
    } else {
      onUpdateSettings({
        customPitchClasses: [...settings.customPitchClasses, pc].sort((a, b) => a - b),
      });
    }
  };

  const toggleInterval = (semitones: number) => {
    const exists = settings.rpIntervals.includes(semitones);
    if (exists) {
      if (settings.rpIntervals.length <= 1) return;
      onUpdateSettings({
        rpIntervals: settings.rpIntervals.filter((s) => s !== semitones),
      });
    } else {
      onUpdateSettings({
        rpIntervals: [...settings.rpIntervals, semitones].sort((a, b) => a - b),
      });
    }
  };

  const toggleChordQuality = (q: ChordQuality) => {
    const exists = settings.rpChordQualities.includes(q);
    if (exists) {
      if (settings.rpChordQualities.length <= 1) return;
      onUpdateSettings({
        rpChordQualities: settings.rpChordQualities.filter((c) => c !== q),
      });
    } else {
      onUpdateSettings({
        rpChordQualities: [...settings.rpChordQualities, q],
      });
    }
  };

  const toggleChordInversion = (inv: TriadInversion) => {
    const exists = settings.rpChordInversions.includes(inv);
    if (exists) {
      if (settings.rpChordInversions.length <= 1) return;
      onUpdateSettings({
        rpChordInversions: settings.rpChordInversions.filter((v) => v !== inv),
      });
    } else {
      onUpdateSettings({
        rpChordInversions: [...settings.rpChordInversions, inv].sort((a, b) => a - b),
      });
    }
  };

  const handleResetStrictDefaults = () => {
    onUpdateSettings({
      ...DEFAULT_SETTINGS,
      theme: settings.theme,
      customPitchClasses: [...DEFAULT_SETTINGS.customPitchClasses],
      enabledTimbres: [...DEFAULT_SETTINGS.enabledTimbres],
      qualiaPalette: { ...DEFAULT_QUALIA_PALETTE },
      rpIntervals: [...DEFAULT_SETTINGS.rpIntervals],
      rpChordQualities: [...DEFAULT_SETTINGS.rpChordQualities],
      rpChordInversions: [...DEFAULT_SETTINGS.rpChordInversions],
    });
  };

  const tabs: Array<{ id: SettingsTab; label: string }> = [
    { id: 'general', label: 'General' },
    { id: 'sounds', label: 'Sounds' },
    { id: 'timing', label: 'Timing' },
    { id: 'singing_rp', label: 'Singing & RP' },
    { id: 'backup', label: 'Backup' },
  ];

  const selectClass =
    'w-full px-3 py-2 text-xs rounded-full bg-zinc-900/[0.045] dark:bg-white/[0.06] text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-400/50';
  const optionClass = 'bg-white dark:bg-[#111214] text-zinc-900 dark:text-zinc-100';

  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8 py-5 sm:py-6 space-y-6">
      {/* Top Bar: Underlined Tabs + Mode Status & Reset */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-900/[0.07] dark:border-white/[0.07]">
        <div className="flex flex-wrap items-center gap-x-4 sm:gap-x-6 gap-y-2">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`pb-2 sm:pb-2.5 sm:-mb-[13px] text-[13px] sm:text-sm font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-zinc-900 dark:border-[#EDEDEA] text-zinc-900 dark:text-white font-semibold'
                    : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {labCertified ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <ShieldAlert className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            )}
            {labCertified ? 'Strict Mode' : 'Custom Mode'}
          </span>

          <button
            type="button"
            onClick={handleResetStrictDefaults}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        </div>
      </div>

      {/* TAB 1: GENERAL (Notes, Range, Wheel & Theme) */}
      {activeTab === 'general' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Left: Notes & Range */}
          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-3">
              <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Tier
              </div>
              <div className="grid grid-cols-5 gap-2">
                {TIERS.map((t) => {
                  const selected = !settings.useCustomPitchPool && settings.activeTier === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          activeTier: t.id as TierId,
                          useCustomPitchPool: false,
                        })
                      }
                      className={`py-2.5 px-2 rounded-xl text-center transition-colors cursor-pointer ${
                        selected
                          ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214]'
                          : 'bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-600 dark:text-zinc-400 hover:bg-zinc-900/[0.08] dark:hover:bg-white/[0.08]'
                      }`}
                    >
                      <div className="text-xs font-semibold">Tier {t.id}</div>
                      <div className="tabular-nums text-[11px] opacity-75 mt-0.5">
                        {t.pitchClasses.length} notes
                      </div>
                    </button>
                  );
                })}
              </div>

              <SwitchRow
                label="Custom Note Pool"
                checked={settings.useCustomPitchPool}
                onChange={(v) => onUpdateSettings({ useCustomPitchPool: v })}
              />

              {settings.useCustomPitchPool && (
                <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5">
                  {ALL_PITCH_CLASSES.map((pc) => {
                    const active = settings.customPitchClasses.includes(pc);
                    return (
                      <button
                        key={pc}
                        type="button"
                        onClick={() => toggleCustomPitch(pc)}
                        className={`py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214]'
                            : 'bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-500 dark:text-zinc-400 hover:bg-zinc-900/[0.08] dark:hover:bg-white/[0.08]'
                        }`}
                      >
                        {getPitchName(pc, conv)}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-5 border-t border-zinc-900/[0.07] dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                Note Names
              </span>
              <div className="inline-flex p-0.5 bg-zinc-900/[0.05] dark:bg-white/[0.05] rounded-full">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ enharmonicConvention: 'mixed' })}
                  className={`px-3 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer ${
                    settings.enharmonicConvention === 'mixed'
                      ? 'bg-white dark:bg-white/[0.14] text-zinc-900 dark:text-white shadow-xs font-semibold'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  Mixed (Eb, Ab, Bb)
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ enharmonicConvention: 'sharps' })}
                  className={`px-3 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer ${
                    settings.enharmonicConvention === 'sharps'
                      ? 'bg-white dark:bg-white/[0.14] text-zinc-900 dark:text-white shadow-xs font-semibold'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  Sharps (D#, G#, A#)
                </button>
              </div>
            </div>

            <div className="pt-5 border-t border-zinc-900/[0.07] dark:border-white/[0.07] grid grid-cols-1 sm:grid-cols-2 gap-5">
              <SliderRow
                label="Lowest Note"
                valueLabel={midiToNoteLabel(settings.minMidi, conv)}
                min={36}
                max={72}
                step={1}
                value={settings.minMidi}
                onChange={(nextMin) =>
                  onUpdateSettings({
                    minMidi: nextMin,
                    maxMidi: Math.max(settings.maxMidi, nextMin + 12),
                  })
                }
              />
              <SliderRow
                label="Highest Note"
                valueLabel={midiToNoteLabel(settings.maxMidi, conv)}
                min={60}
                max={96}
                step={1}
                value={settings.maxMidi}
                onChange={(nextMax) =>
                  onUpdateSettings({
                    maxMidi: nextMax,
                    minMidi: Math.min(settings.minMidi, nextMax - 12),
                  })
                }
              />
            </div>

            {/* Note Colors */}
            <div className="pt-5 border-t border-zinc-900/[0.07] dark:border-white/[0.07] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  Note Colors
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ qualiaPalette: { ...DEFAULT_QUALIA_PALETTE } })
                  }
                  className="text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                >
                  Reset Colors
                </button>
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                {ALL_PITCH_CLASSES.map((pc) => (
                  <label
                    key={pc}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-zinc-900/[0.04] dark:bg-white/[0.05] cursor-pointer"
                  >
                    <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      {getPitchName(pc, conv)}
                    </span>
                    <input
                      type="color"
                      value={settings.qualiaPalette[pc]}
                      onChange={(e) =>
                        onUpdateSettings({
                          qualiaPalette: {
                            ...settings.qualiaPalette,
                            [pc]: e.target.value,
                          },
                        })
                      }
                      className="w-4 h-4 bg-transparent border-0 p-0 cursor-pointer"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Appearance & Wheel */}
          <div className="lg:col-span-5 lg:border-l lg:border-zinc-900/[0.07] dark:lg:border-white/[0.07] lg:pl-8 space-y-4">
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-zinc-900/[0.07] dark:border-white/[0.07]">
              <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                Theme
              </span>
              <div className="inline-flex p-0.5 bg-zinc-900/[0.05] dark:bg-white/[0.05] rounded-full">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ theme: 'dark' })}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full cursor-pointer ${
                    settings.theme === 'dark'
                      ? 'bg-white/[0.14] text-white font-semibold'
                      : 'text-zinc-500'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" /> Dark
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ theme: 'light' })}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full cursor-pointer ${
                    settings.theme === 'light'
                      ? 'bg-white text-zinc-900 shadow-xs font-semibold'
                      : 'text-zinc-400'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" /> Light
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <SwitchRow
                label="Random Wheel Rotation"
                checked={settings.randomWheelRotation}
                onChange={(v) => onUpdateSettings({ randomWheelRotation: v })}
              />
              <SwitchRow
                label="Still Pond Pacer (Listen → Tap)"
                checked={settings.stillPondPacerEnabled}
                onChange={(v) => onUpdateSettings({ stillPondPacerEnabled: v })}
              />
              <SwitchRow
                label="Formant Hints on Wheel"
                checked={settings.formantBadgesEnabled}
                onChange={(v) => onUpdateSettings({ formantBadgesEnabled: v })}
              />
              <SwitchRow
                label="Note Colors — Calibration"
                checked={settings.qualiaColorsCalibration}
                onChange={(v) => onUpdateSettings({ qualiaColorsCalibration: v })}
              />
              <SwitchRow
                label="Note Colors — Practice Drill"
                checked={settings.qualiaColorsDrill}
                onChange={(v) => onUpdateSettings({ qualiaColorsDrill: v })}
              />
              <SwitchRow
                label="Note Colors — Blind Test"
                checked={settings.qualiaColorsVerification}
                onChange={(v) => onUpdateSettings({ qualiaColorsVerification: v })}
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SOUNDS */}
      {activeTab === 'sounds' && (
        <div className="space-y-7">
          {/* Pool Mode + Playback Sliders */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            <div className="lg:col-span-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-zinc-900 dark:text-white">
                  Instrument Pool
                </span>
                <div className="inline-flex p-0.5 bg-zinc-900/[0.05] dark:bg-white/[0.05] rounded-full shrink-0">
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ timbreSelectionMode: 'mixed' })}
                    className={`px-3 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer ${
                      settings.timbreSelectionMode === 'mixed'
                        ? 'bg-white dark:bg-white/[0.14] text-zinc-900 dark:text-white font-semibold shadow-xs'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    Mixed
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ timbreSelectionMode: 'single' })}
                    className={`px-3 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer ${
                      settings.timbreSelectionMode === 'single'
                        ? 'bg-white dark:bg-white/[0.14] text-zinc-900 dark:text-white font-semibold shadow-xs'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    Single
                  </button>
                </div>
              </div>

              {settings.timbreSelectionMode === 'single' && (
                <select
                  value={settings.singleTimbreId}
                  onChange={(e) =>
                    onUpdateSettings({ singleTimbreId: e.target.value as TimbreId })
                  }
                  className={selectClass}
                >
                  {soundPacks.map((pack) => (
                    <option key={pack.id} value={pack.id} className={optionClass}>
                      {pack.label}
                    </option>
                  ))}
                </select>
              )}

              <div className="pt-3 border-t border-zinc-900/[0.07] dark:border-white/[0.07] space-y-4">
                <SliderRow
                  label="Note Length"
                  valueLabel={`${settings.stimulusDurationSec.toFixed(2)} s`}
                  min={0.25}
                  max={3.5}
                  step={0.05}
                  value={settings.stimulusDurationSec}
                  onChange={(v) => onUpdateSettings({ stimulusDurationSec: v })}
                />
                <SliderRow
                  label="Release Tail"
                  valueLabel={`${settings.noteReleaseSec.toFixed(2)} s`}
                  min={0.05}
                  max={1.5}
                  step={0.05}
                  value={settings.noteReleaseSec}
                  onChange={(v) => onUpdateSettings({ noteReleaseSec: v })}
                />
                <SliderRow
                  label="Attack Softness"
                  valueLabel={`${settings.noteAttackMs} ms`}
                  min={0}
                  max={40}
                  step={1}
                  value={settings.noteAttackMs}
                  onChange={(v) => onUpdateSettings({ noteAttackMs: v })}
                />
                <SliderRow
                  label="Brightness"
                  valueLabel={`${settings.noteVelocity}`}
                  min={40}
                  max={127}
                  step={1}
                  value={settings.noteVelocity}
                  onChange={(v) => onUpdateSettings({ noteVelocity: v })}
                />
                <SliderRow
                  label="Room Reverb"
                  valueLabel={`${Math.round(settings.reverbMix * 100)}%`}
                  min={0}
                  max={45}
                  step={1}
                  value={Math.round(settings.reverbMix * 100)}
                  onChange={(v) => onUpdateSettings({ reverbMix: v / 100 })}
                />
                <SliderRow
                  label="Master Volume"
                  valueLabel={`${Math.round(settings.masterVolume * 100)}%`}
                  min={20}
                  max={100}
                  step={5}
                  value={Math.round(settings.masterVolume * 100)}
                  onChange={(v) => onUpdateSettings({ masterVolume: v / 100 })}
                />
              </div>
            </div>

            <div className="lg:col-span-7 lg:border-l lg:border-zinc-900/[0.07] dark:lg:border-white/[0.07] lg:pl-8">
              <SoundPackManager
                settings={settings}
                soundPacks={soundPacks}
                loadStatus={loadStatus}
                onUpdateSettings={onUpdateSettings}
                onAddCustomPack={onAddCustomPack}
                onToggleCustomPackClass={onToggleCustomPackClass}
                onDeleteCustomPack={onDeleteCustomPack}
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: TIMING & EAR WIPE */}
      {activeTab === 'timing' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Left: Response & Pacing */}
          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-3">
              <SwitchRow
                label="Response Time Limit"
                checked={settings.cutoffEnabled}
                onChange={(v) => onUpdateSettings({ cutoffEnabled: v })}
              />

              <div className="flex flex-wrap gap-1.5">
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
                      className={`px-3 py-1.5 text-xs tabular-nums rounded-full transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                          : 'bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-900/[0.08] dark:hover:bg-white/[0.09]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-zinc-900/[0.07] dark:border-white/[0.07] space-y-2.5">
              <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Pace Preset
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PACING_PRESETS.map((preset) => {
                  const isActive = getActivePacingPresetId(settings) === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onUpdateSettings(preset.patch)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                          : 'bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-900/[0.08] dark:hover:bg-white/[0.09]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-zinc-900/[0.07] dark:border-white/[0.07] grid grid-cols-1 sm:grid-cols-2 gap-5">
              <SliderRow
                label="Time Limit"
                valueLabel={`${settings.cutoffMs} ms`}
                min={500}
                max={5000}
                step={100}
                value={settings.cutoffMs}
                disabled={!settings.cutoffEnabled}
                onChange={(v) => onUpdateSettings({ cutoffMs: v })}
              />
              <SliderRow
                label="Notes per Session"
                valueLabel={`${settings.trialCount}`}
                min={10}
                max={100}
                step={2}
                value={settings.trialCount}
                onChange={(v) => onUpdateSettings({ trialCount: v })}
              />
              <SliderRow
                label="Hit Pause"
                valueLabel={`${settings.hitFeedbackHoldMs} ms`}
                min={100}
                max={2000}
                step={50}
                value={settings.hitFeedbackHoldMs}
                onChange={(v) => onUpdateSettings({ hitFeedbackHoldMs: v })}
              />
              <SliderRow
                label="Miss Pause"
                valueLabel={`${settings.missFeedbackHoldMs} ms`}
                min={200}
                max={3000}
                step={50}
                value={settings.missFeedbackHoldMs}
                onChange={(v) => onUpdateSettings({ missFeedbackHoldMs: v })}
              />
            </div>
          </div>

          {/* Right: Ear Wipe & Block Timers */}
          <div className="lg:col-span-5 lg:border-l lg:border-zinc-900/[0.07] dark:lg:border-white/[0.07] lg:pl-8 space-y-5">
            <div className="space-y-1">
              <SwitchRow
                label="Ear Wipe Between Notes"
                checked={settings.earWipeEnabled}
                onChange={(v) => onUpdateSettings({ earWipeEnabled: v })}
              />
              <SwitchRow
                label="Opening Ear Wipe"
                checked={settings.openingEarWipeBlock2}
                onChange={(v) => onUpdateSettings({ openingEarWipeBlock2: v })}
              />
            </div>

            <div className={settings.earWipeEnabled ? 'space-y-4' : 'space-y-4 opacity-40 pointer-events-none'}>
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-500 dark:text-zinc-400">Wipe Style</span>
                  <button
                    type="button"
                    onClick={() =>
                      dspEngine.playWorkingMemoryEraser(
                        Math.round((settings.earWipeMinMs + settings.earWipeMaxMs) / 2),
                        settings.earWipeStyle
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-full bg-zinc-900/[0.06] dark:bg-white/[0.08] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-900/[0.1] dark:hover:bg-white/[0.12] cursor-pointer"
                  >
                    <Play className="w-3 h-3" />
                    Test Wipe
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'piano_clutter' as EarWipeStyle, label: 'Piano Clutter' },
                      { id: 'heavy_scramble' as EarWipeStyle, label: 'Heavy Scramble' },
                      { id: 'soft_noise' as EarWipeStyle, label: 'Soft Noise' },
                    ]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateSettings({ earWipeStyle: opt.id })}
                      className={`py-1.5 px-2 text-xs rounded-full transition-colors cursor-pointer ${
                        settings.earWipeStyle === opt.id
                          ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                          : 'bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs">
                  <span className="text-zinc-500 dark:text-zinc-400">Wipe Length</span>
                  <span className="tabular-nums font-semibold text-zinc-900 dark:text-white">
                    {settings.earWipeMinMs}–{settings.earWipeMaxMs} ms
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  <input
                    type="range"
                    min={400}
                    max={3500}
                    step={50}
                    value={settings.earWipeMinMs}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      onUpdateSettings({
                        earWipeMinMs: v,
                        earWipeMaxMs: Math.max(settings.earWipeMaxMs, v),
                      });
                    }}
                    className="lab-slider w-full"
                  />
                  <input
                    type="range"
                    min={400}
                    max={3500}
                    step={50}
                    value={settings.earWipeMaxMs}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      onUpdateSettings({
                        earWipeMaxMs: v,
                        earWipeMinMs: Math.min(settings.earWipeMinMs, v),
                      });
                    }}
                    className="lab-slider w-full"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs">
                  <span className="text-zinc-500 dark:text-zinc-400">Silent Gap</span>
                  <span className="tabular-nums font-semibold text-zinc-900 dark:text-white">
                    {settings.silentGapMinMs}–{settings.silentGapMaxMs} ms
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  <input
                    type="range"
                    min={50}
                    max={1200}
                    step={50}
                    value={settings.silentGapMinMs}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      onUpdateSettings({
                        silentGapMinMs: v,
                        silentGapMaxMs: Math.max(settings.silentGapMaxMs, v),
                      });
                    }}
                    className="lab-slider w-full"
                  />
                  <input
                    type="range"
                    min={50}
                    max={1200}
                    step={50}
                    value={settings.silentGapMaxMs}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      onUpdateSettings({
                        silentGapMaxMs: v,
                        silentGapMinMs: Math.min(settings.silentGapMinMs, v),
                      });
                    }}
                    className="lab-slider w-full"
                  />
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-zinc-900/[0.07] dark:border-white/[0.07] space-y-4">
              <SliderRow
                label="Calibration Timer"
                valueLabel={`${settings.calibrationMinutes} min`}
                min={1}
                max={10}
                step={1}
                value={settings.calibrationMinutes}
                onChange={(v) => onUpdateSettings({ calibrationMinutes: v })}
              />
              <SliderRow
                label="Reset Break Timer"
                valueLabel={`${settings.resetBreakMinutes} min`}
                min={1}
                max={10}
                step={1}
                value={settings.resetBreakMinutes}
                onChange={(v) => onUpdateSettings({ resetBreakMinutes: v })}
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SINGING & RELATIVE PITCH */}
      {activeTab === 'singing_rp' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Left: Singing Lab */}
          <div className="lg:col-span-5 space-y-5">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
              Singing Lab
            </h2>

            <div className="space-y-1">
              <SwitchRow
                label="Any Octave Matches"
                checked={settings.singingIgnoreOctave}
                onChange={(v) => onUpdateSettings({ singingIgnoreOctave: v })}
              />
              <SwitchRow
                label="Show Live Pitch Meter"
                checked={settings.singingGuidedMeter}
                onChange={(v) => onUpdateSettings({ singingGuidedMeter: v })}
              />
              <SwitchRow
                label="Ear Wipe After Singing"
                checked={settings.singingEarWipe}
                onChange={(v) => onUpdateSettings({ singingEarWipe: v })}
              />
            </div>

            <div className="space-y-4 pt-3 border-t border-zinc-900/[0.07] dark:border-white/[0.07]">
              <SliderRow
                label="Pitch Tolerance"
                valueLabel={`±${settings.singingToleranceCents}¢`}
                min={15}
                max={50}
                step={5}
                value={settings.singingToleranceCents}
                onChange={(v) => onUpdateSettings({ singingToleranceCents: v })}
              />
              <SliderRow
                label="Hold Time"
                valueLabel={`${settings.singingHoldMs} ms`}
                min={150}
                max={600}
                step={25}
                value={settings.singingHoldMs}
                onChange={(v) => onUpdateSettings({ singingHoldMs: v })}
              />

              <div>
                <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Reference Voice
                </label>
                <select
                  value={settings.singingRefTimbre}
                  onChange={(e) =>
                    onUpdateSettings({ singingRefTimbre: e.target.value as TimbreId })
                  }
                  className={selectClass}
                >
                  {soundPacks.map((pack) => (
                    <option key={pack.id} value={pack.id} className={optionClass}>
                      {pack.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Right: Relative Pitch */}
          <div className="lg:col-span-7 lg:border-l lg:border-zinc-900/[0.07] dark:lg:border-white/[0.07] lg:pl-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                Relative Pitch
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      rpIntervals: [...SIMPLE_INTERVAL_SEMITONES],
                    })
                  }
                  className="px-2.5 py-1 text-xs font-medium rounded-full bg-zinc-900/[0.06] dark:bg-white/[0.08] text-zinc-800 dark:text-zinc-200 hover:bg-zinc-900/[0.1] dark:hover:bg-white/[0.12] cursor-pointer"
                >
                  Simple (13)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      rpIntervals: [...COMPOUND_INTERVAL_SEMITONES],
                    })
                  }
                  className="px-2.5 py-1 text-xs font-medium rounded-full bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-600 dark:text-zinc-400 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.09] cursor-pointer"
                >
                  Compound (12)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      rpIntervals: [...ALL_INTERVAL_SEMITONES],
                    })
                  }
                  className="px-2.5 py-1 text-xs font-medium rounded-full bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-600 dark:text-zinc-400 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.09] cursor-pointer"
                >
                  All 25
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      rpIntervals: [...MAJOR_MINOR_SIMPLE_SEMITONES],
                    })
                  }
                  className="px-2.5 py-1 text-xs font-medium rounded-full bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-600 dark:text-zinc-400 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.09] cursor-pointer"
                >
                  Major / Minor
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Simple (P1 – P8)
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {INTERVAL_DEFINITIONS.filter((i) => i.group === 'simple').map((intv) => {
                    const active = settings.rpIntervals.includes(intv.semitones);
                    return (
                      <button
                        key={intv.semitones}
                        type="button"
                        onClick={() => toggleInterval(intv.semitones)}
                        title={intv.name}
                        className={`py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214]'
                            : 'bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {intv.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Compound (m9 – P15)
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  {INTERVAL_DEFINITIONS.filter((i) => i.group === 'compound').map((intv) => {
                    const active = settings.rpIntervals.includes(intv.semitones);
                    return (
                      <button
                        key={intv.semitones}
                        type="button"
                        onClick={() => toggleInterval(intv.semitones)}
                        title={intv.name}
                        className={`py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214]'
                            : 'bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {intv.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">
                  Direction
                </label>
                <select
                  value={settings.rpDirection}
                  onChange={(e) =>
                    onUpdateSettings({ rpDirection: e.target.value as IntervalDirection })
                  }
                  className={selectClass}
                >
                  <option value="ascending" className={optionClass}>Ascending</option>
                  <option value="descending" className={optionClass}>Descending</option>
                  <option value="harmonic" className={optionClass}>Harmonic</option>
                  <option value="mixed" className={optionClass}>Mixed</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">
                  Chord Voicing
                </label>
                <select
                  value={settings.rpChordVoicing}
                  onChange={(e) =>
                    onUpdateSettings({ rpChordVoicing: e.target.value as ChordVoicing })
                  }
                  className={selectClass}
                >
                  <option value="arpeggiated" className={optionClass}>Arpeggiated</option>
                  <option value="blocked" className={optionClass}>Blocked</option>
                  <option value="mixed" className={optionClass}>Mixed</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">
                  Instrument
                </label>
                <select
                  value={settings.rpTimbre}
                  onChange={(e) =>
                    onUpdateSettings({ rpTimbre: e.target.value as TimbreId })
                  }
                  className={selectClass}
                >
                  {soundPacks.map((pack) => (
                    <option key={pack.id} value={pack.id} className={optionClass}>
                      {pack.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="pt-4 border-t border-zinc-900/[0.07] dark:border-white/[0.07] space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-1">
                <SwitchRow
                  label="Overlap Interval Notes"
                  checked={settings.rpIntervalOverlapSustain}
                  onChange={(v) => onUpdateSettings({ rpIntervalOverlapSustain: v })}
                />
                <SwitchRow
                  label="Sustain Arpeggio Chords"
                  checked={settings.rpChordArpSustain}
                  onChange={(v) => onUpdateSettings({ rpChordArpSustain: v })}
                />
                <SwitchRow
                  label="Auto-Advance"
                  checked={settings.rpAutoAdvance}
                  onChange={(v) => onUpdateSettings({ rpAutoAdvance: v })}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-2">
                <SliderRow
                  label="Note 1"
                  valueLabel={`${settings.rpNote1DurationSec.toFixed(2)}s`}
                  min={0.25}
                  max={2.5}
                  step={0.05}
                  value={settings.rpNote1DurationSec}
                  onChange={(v) => onUpdateSettings({ rpNote1DurationSec: v })}
                />
                <SliderRow
                  label="Note 2"
                  valueLabel={`${settings.rpNote2DurationSec.toFixed(2)}s`}
                  min={0.25}
                  max={2.5}
                  step={0.05}
                  value={settings.rpNote2DurationSec}
                  onChange={(v) => onUpdateSettings({ rpNote2DurationSec: v })}
                />
                <SliderRow
                  label="Note Gap"
                  valueLabel={`${settings.rpIntervalDelaySec.toFixed(2)}s`}
                  min={0.15}
                  max={1.5}
                  step={0.05}
                  value={settings.rpIntervalDelaySec}
                  onChange={(v) => onUpdateSettings({ rpIntervalDelaySec: v })}
                />
                <SliderRow
                  label="Harmonic"
                  valueLabel={`${settings.rpHarmonicDurationSec.toFixed(2)}s`}
                  min={0.5}
                  max={3.0}
                  step={0.05}
                  value={settings.rpHarmonicDurationSec}
                  onChange={(v) => onUpdateSettings({ rpHarmonicDurationSec: v })}
                />
                <SliderRow
                  label="Chord Length"
                  valueLabel={`${settings.rpChordDurationSec.toFixed(2)}s`}
                  min={0.5}
                  max={3.5}
                  step={0.05}
                  value={settings.rpChordDurationSec}
                  onChange={(v) => onUpdateSettings({ rpChordDurationSec: v })}
                />
                <SliderRow
                  label="Arp Speed"
                  valueLabel={`${settings.rpChordArpDelayMs}ms`}
                  min={40}
                  max={500}
                  step={10}
                  value={settings.rpChordArpDelayMs}
                  onChange={(v) => onUpdateSettings({ rpChordArpDelayMs: v })}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <SliderRow
                  label="Auto-Advance Delay"
                  valueLabel={`${settings.rpAutoAdvanceDelayMs} ms`}
                  min={600}
                  max={2500}
                  step={50}
                  value={settings.rpAutoAdvanceDelayMs}
                  disabled={!settings.rpAutoAdvance}
                  onChange={(v) => onUpdateSettings({ rpAutoAdvanceDelayMs: v })}
                />
                <div>
                  <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">
                    Arpeggio Direction
                  </label>
                  <select
                    value={settings.rpChordArpDirection}
                    onChange={(e) =>
                      onUpdateSettings({
                        rpChordArpDirection: e.target.value as ArpDirection,
                      })
                    }
                    className={selectClass}
                  >
                    <option value="up" className={optionClass}>Up</option>
                    <option value="down" className={optionClass}>Down</option>
                    <option value="random" className={optionClass}>Random</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-zinc-900/[0.07] dark:border-white/[0.07] grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-xs text-zinc-500 dark:text-zinc-400">Triads</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['major', 'minor', 'diminished', 'augmented'] as ChordQuality[]).map((q) => {
                    const active = settings.rpChordQualities.includes(q);
                    return (
                      <button
                        key={q}
                        type="button"
                        onClick={() => toggleChordQuality(q)}
                        className={`py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214]'
                            : 'bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {CHORD_QUALITY_LABELS[q]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs text-zinc-500 dark:text-zinc-400">Inversions</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { inv: 0 as TriadInversion, label: 'Root' },
                      { inv: 1 as TriadInversion, label: '1st' },
                      { inv: 2 as TriadInversion, label: '2nd' },
                    ]
                  ).map(({ inv, label }) => {
                    const active = settings.rpChordInversions.includes(inv);
                    return (
                      <button
                        key={inv}
                        type="button"
                        onClick={() => toggleChordInversion(inv)}
                        className={`py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214]'
                            : 'bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: BACKUP & IMPORT */}
      {activeTab === 'backup' && (
        <div className="max-w-3xl">
          <DataBridgePanel
            store={store}
            onMergeData={onMergeData}
            onApplyPrescription={onUpdateSettings}
          />
        </div>
      )}
    </div>
  );
};
