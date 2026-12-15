import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  HardDrive,
  Loader2,
  Mic,
  Music,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { dspEngine, SampleLoadStatus } from '../audio/dspEngine';
import {
  ABS_MAX_MIDI,
  ABS_MIN_MIDI,
  CustomSoundPackRecord,
  CustomSoundPackSample,
  LabSettings,
  SoundPackMeta,
  TimbreId,
} from '../types/psychophysics';
import {
  detectMidiFromFilename,
  generateCustomPackId,
} from '../storage/soundPackDb';
import { midiToNoteLabel } from '../utils/psychophysics';

interface SoundPackManagerProps {
  settings: LabSettings;
  soundPacks: SoundPackMeta[];
  loadStatus: SampleLoadStatus;
  onUpdateSettings: (patch: Partial<LabSettings>) => void;
  onAddCustomPack: (pack: CustomSoundPackRecord) => Promise<void>;
  onToggleCustomPackClass: (packId: string, isPianoLike: boolean) => Promise<void>;
  onDeleteCustomPack: (packId: string) => Promise<void>;
}

interface StagedAudioFile {
  id: string;
  file: File;
  midi: number;
  autoDetected: boolean;
}

const MIDI_OPTIONS: number[] = Array.from(
  { length: ABS_MAX_MIDI - ABS_MIN_MIDI + 1 },
  (_, i) => ABS_MIN_MIDI + i
);

export const SoundPackManager: React.FC<SoundPackManagerProps> = ({
  settings,
  soundPacks,
  loadStatus,
  onUpdateSettings,
  onAddCustomPack,
  onToggleCustomPackClass,
  onDeleteCustomPack,
}) => {
  const [packName, setPackName] = React.useState('');
  const [isPianoLike, setIsPianoLike] = React.useState(false);
  const [stagedFiles, setStagedFiles] = React.useState<StagedAudioFile[]>([]);
  const [saving, setSaving] = React.useState(false);
  const [auditioningId, setAuditioningId] = React.useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = React.useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const conv = settings.enharmonicConvention;

  const toggleApTimbre = (id: TimbreId) => {
    const exists = settings.enabledTimbres.includes(id);
    if (exists) {
      if (settings.enabledTimbres.length <= 1) return; // Require at least 1 active timbre
      onUpdateSettings({
        enabledTimbres: settings.enabledTimbres.filter((t) => t !== id),
      });
    } else {
      onUpdateSettings({
        enabledTimbres: [...settings.enabledTimbres, id],
      });
    }
  };

  const handleAudition = async (packId: TimbreId) => {
    setAuditioningId(packId);
    try {
      await dspEngine.auditionPackArpeggio(packId);
    } finally {
      window.setTimeout(() => {
        setAuditioningId((cur) => (cur === packId ? null : cur));
      }, 950);
    }
  };

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    setFeedbackMsg(null);
    const nextStaged: StagedAudioFile[] = files.map((file, idx) => {
      const detected = detectMidiFromFilename(file.name);
      return {
        id: `${Date.now()}_${idx}_${file.name}`,
        file,
        midi: detected ?? 60, // Default C4 if single unnamed sample
        autoDetected: detected !== null,
      };
    });

    setStagedFiles((prev) => [...prev, ...nextStaged]);
    if (!packName.trim() && files.length > 0) {
      const firstBase = files[0].name
        .replace(/\.[^/.]+$/, '')
        .replace(/[_-]?([A-Ga-g][#bBsS]?-?\d|\d{2,3})$/, '')
        .replace(/[_-]+/g, ' ')
        .trim();
      setPackName(firstBase ? firstBase.slice(0, 32) : 'Custom Instrument');
    }
  };

  const handleSaveCustomPack = async () => {
    const trimmedName = packName.trim();
    if (!trimmedName) {
      setFeedbackMsg({ type: 'error', text: 'Enter a Pack Name before saving.' });
      return;
    }
    if (stagedFiles.length === 0) {
      setFeedbackMsg({
        type: 'error',
        text: 'Upload at least 1 audio file (.mp3, .wav, .ogg, .flac, or .m4a).',
      });
      return;
    }

    setSaving(true);
    setFeedbackMsg(null);

    try {
      const samples: CustomSoundPackSample[] = [];
      for (const item of stagedFiles) {
        const data = await item.file.arrayBuffer();
        samples.push({
          midi: item.midi,
          filename: item.file.name,
          mimeType: item.file.type || 'audio/mpeg',
          data,
        });
      }

      const record: CustomSoundPackRecord = {
        id: generateCustomPackId(trimmedName),
        name: trimmedName,
        isPianoLike,
        createdAtIso: new Date().toISOString(),
        samples,
      };

      await onAddCustomPack(record);
      // Automatically add newly uploaded pack to active AP randomization pool
      if (!settings.enabledTimbres.includes(record.id)) {
        onUpdateSettings({
          enabledTimbres: [...settings.enabledTimbres, record.id],
        });
      }

      setPackName('');
      setStagedFiles([]);
      setIsPianoLike(false);
      setFeedbackMsg({
        type: 'success',
        text: `Saved "${record.name}" (${samples.length} sample${samples.length === 1 ? '' : 's'}) permanently to device IndexedDB.`,
      });
    } catch (err) {
      setFeedbackMsg({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Could not save custom sound pack. Check audio file format and storage quota.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-5">
      {/* Section Header + Audio Engine Mode Switch */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-[#1E293B]">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Instruments
          </h2>
          {settings.audioEngineMode === 'sampled' && loadStatus.isLoading && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs bg-zinc-900/[0.06] dark:bg-white/[0.08] text-zinc-600 dark:text-zinc-300">
              <Loader2 className="w-3 h-3 animate-spin" />
              Loading…
            </span>
          )}
        </div>

        <div className="inline-flex p-0.5 bg-zinc-900/[0.05] dark:bg-white/[0.05] rounded-full shrink-0 self-start">
          <button
            type="button"
            onClick={() => onUpdateSettings({ audioEngineMode: 'sampled' })}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer ${
              settings.audioEngineMode === 'sampled'
                ? 'bg-white dark:bg-white/[0.14] text-zinc-900 dark:text-white shadow-xs font-semibold'
                : 'text-zinc-500 dark:text-slate-400'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Real Samples
          </button>
          <button
            type="button"
            onClick={() => onUpdateSettings({ audioEngineMode: 'synth' })}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer ${
              settings.audioEngineMode === 'synth'
                ? 'bg-white dark:bg-white/[0.14] text-zinc-900 dark:text-white shadow-xs font-semibold'
                : 'text-zinc-500 dark:text-slate-400'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            Synth
          </button>
        </div>
      </div>

      {/* Clean Open Hairline Instrument List (Zero Boxes) */}
      <div className="divide-y divide-zinc-900/[0.06] dark:divide-white/[0.06]">
          {soundPacks.map((pack) => {
            const checked = settings.enabledTimbres.includes(pack.id);
            const isRp = settings.rpTimbre === pack.id;
            const isSing = settings.singingRefTimbre === pack.id;
            const isSampleReady =
              pack.source === 'builtin'
                ? settings.audioEngineMode === 'sampled' &&
                  loadStatus.readyIds.includes(pack.id)
                : loadStatus.readyIds.includes(pack.id);
            const isPackLoading = loadStatus.loadingIds.includes(pack.id);

            return (
              <div
                key={pack.id}
                className="py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleApTimbre(pack.id)}
                    aria-label={`Include ${pack.label}`}
                    className="w-4 h-4 accent-zinc-900 dark:accent-zinc-200 cursor-pointer shrink-0"
                  />
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
                      {pack.label}
                    </span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-900/[0.05] dark:bg-white/[0.06] text-zinc-600 dark:text-zinc-300">
                      {pack.source === 'builtin'
                        ? settings.audioEngineMode === 'sampled'
                          ? isPackLoading
                            ? 'Loading…'
                            : isSampleReady
                              ? 'Studio'
                              : 'Synth'
                          : 'Synth'
                        : pack.source === 'bundled'
                          ? 'Studio'
                          : 'Custom'}
                    </span>

                    {pack.source === 'custom' ? (
                      <button
                        type="button"
                        onClick={() =>
                          void onToggleCustomPackClass(pack.id, !pack.isPianoLike)
                        }
                        className="text-[11px] px-2 py-0.5 rounded-full cursor-pointer transition-colors bg-zinc-900/[0.05] dark:bg-white/[0.06] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.1]"
                      >
                        {pack.isPianoLike ? 'Piano' : 'Non-piano'}
                      </button>
                    ) : (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-900/[0.04] dark:bg-white/[0.05] text-zinc-500 dark:text-zinc-400">
                        {pack.isPianoLike ? 'Piano' : 'Non-piano'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Soft Borderless Action Pills */}
                <div className="flex flex-wrap items-center gap-1.5 shrink-0 pl-7 lg:pl-0">
                  <button
                    type="button"
                    onClick={() => void handleAudition(pack.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full bg-zinc-900/[0.05] dark:bg-white/[0.06] text-zinc-800 dark:text-zinc-200 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.1] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Play
                      className={`w-3 h-3 ${
                        auditioningId === pack.id
                          ? 'text-emerald-600 dark:text-emerald-400 fill-emerald-600 dark:fill-emerald-400'
                          : 'text-zinc-600 dark:text-zinc-300'
                      }`}
                    />
                    Preview
                  </button>

                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ rpTimbre: pack.id })}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                      isRp
                        ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                        : 'bg-zinc-900/[0.05] dark:bg-white/[0.06] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.1]'
                    }`}
                  >
                    <Music className="w-3 h-3" />
                    {isRp ? 'RP' : 'Set RP'}
                  </button>

                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ singingRefTimbre: pack.id })}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                      isSing
                        ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                        : 'bg-zinc-900/[0.05] dark:bg-white/[0.06] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.1]'
                    }`}
                  >
                    <Mic className="w-3 h-3" />
                    {isSing ? 'Sing' : 'Set Sing'}
                  </button>

                  {pack.source === 'custom' && (
                    <button
                      type="button"
                      onClick={() => void onDeleteCustomPack(pack.id)}
                      aria-label={`Delete ${pack.label}`}
                      className="p-1.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
      </div>

      {/* Custom Sound Pack Uploader */}
      <div className="pt-4 border-t border-zinc-900/[0.07] dark:border-white/[0.07] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
                Custom Sound Pack
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Upload `.mp3`, `.wav`, or `.ogg` samples (saved locally).
              </p>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".mp3,.wav,.ogg,.flac,.m4a,audio/*"
            onChange={handleFilesSelected}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            Choose Files
          </button>
        </div>

        {feedbackMsg && (
          <div
            className={`flex items-start gap-2 p-3 rounded-xl border text-xs ${
              feedbackMsg.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/35 text-rose-700 dark:text-rose-300'
            }`}
          >
            {feedbackMsg.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{feedbackMsg.text}</span>
          </div>
        )}

        {stagedFiles.length > 0 && (
          <div className="bg-zinc-900/[0.03] dark:bg-white/[0.035] rounded-xl p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                  Pack Name
                </label>
                <input
                  type="text"
                  value={packName}
                  onChange={(e) => setPackName(e.target.value)}
                  placeholder="e.g. Yamaha Grand, Solo Cello"
                  className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#111214] border border-zinc-900/10 dark:border-white/10 text-zinc-900 dark:text-zinc-100"
                />
              </div>

              <div>
                <div className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                  Type
                </div>
                <div className="inline-flex p-0.5 bg-zinc-900/[0.05] dark:bg-white/[0.06] rounded-full w-full">
                  <button
                    type="button"
                    onClick={() => setIsPianoLike(true)}
                    className={`flex-1 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer ${
                      isPianoLike
                        ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    Piano
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPianoLike(false)}
                    className={`flex-1 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer ${
                      !isPianoLike
                        ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] font-semibold'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    Non-piano
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
              <div className="flex items-center justify-between text-[11px] text-zinc-500 px-1">
                <span>
                  Samples ({stagedFiles.length})
                </span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 text-zinc-700 dark:text-zinc-300 hover:underline cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Add More
                </button>
              </div>

              {stagedFiles.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-white dark:bg-[#111214] text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-zinc-800 dark:text-zinc-200 truncate">
                      {item.file.name}
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      {(item.file.size / 1024).toFixed(1)} KB ·{' '}
                      {item.autoDetected ? 'Auto-detected' : 'Default C4'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={item.midi}
                      onChange={(e) => {
                        const nextMidi = Number(e.target.value);
                        setStagedFiles((prev) =>
                          prev.map((f) =>
                            f.id === item.id ? { ...f, midi: nextMidi } : f
                          )
                        );
                      }}
                      className="px-2 py-1 text-xs font-mono rounded-lg bg-zinc-900/[0.045] dark:bg-white/[0.06] text-zinc-900 dark:text-zinc-100"
                    >
                      {MIDI_OPTIONS.map((m) => (
                        <option key={m} value={m} className="bg-white dark:bg-[#111214]">
                          {midiToNoteLabel(m, conv)} (MIDI {m})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        setStagedFiles((prev) => prev.filter((f) => f.id !== item.id))
                      }
                      aria-label={`Remove ${item.file.name}`}
                      className="p-1 text-zinc-400 hover:text-rose-500 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setStagedFiles([]);
                  setPackName('');
                }}
                className="px-3.5 py-2 text-xs font-medium rounded-full bg-zinc-900/[0.05] dark:bg-white/[0.06] text-zinc-700 dark:text-zinc-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveCustomPack()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {saving ? 'Saving…' : 'Save Pack'}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
