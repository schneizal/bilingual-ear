import { CacheStorage, SplendidGrandPiano, type Smplr } from 'smplr';
import {
  ABS_MAX_MIDI,
  ABS_MIN_MIDI,
  ArpDirection,
  AudioEngineMode,
  BuiltinTimbreId,
  BundledSoundPackManifestEntry,
  ChordVoicing,
  CustomSoundPackRecord,
  EarWipeStyle,
  IntervalDirection,
  LabSettings,
  TimbreId,
} from '../types/psychophysics';
import { parseNoteOrMidiKey } from '../storage/soundPackDb';

export interface ScheduledStimulusTiming {
  onsetPerfMs: number;
  scheduledAudioTime: number;
  durationSec: number;
  frequencyHz: number;
}

export interface EarWipeHandle {
  durationMs: number;
  endAudioTime: number;
}

export interface PlayNoteOptions {
  durationSec?: number;
  releaseSec?: number;
  attackMs?: number;
  velocity?: number;
  gainScale?: number;
  lookaheadSec?: number;
  startAudioTime?: number;
}

export interface PlayIntervalOptions {
  overlapSustain?: boolean;
  note1DurationSec?: number;
  note2DurationSec?: number;
  delaySec?: number;
  harmonicDurationSec?: number;
}

export interface PlayChordOptions {
  arpSustain?: boolean;
  arpDelayMs?: number;
  arpDirection?: ArpDirection;
  chordDurationSec?: number;
}

export interface SampleLoadStatus {
  isLoading: boolean;
  loadingIds: string[];
  readyIds: string[];
  failedIds: string[];
}

const SCHEDULE_LOOKAHEAD_DESKTOP_SEC = 0.035;
const SCHEDULE_LOOKAHEAD_MOBILE_SEC = 0.05;

function detectMobileOrTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(
    navigator.userAgent || ''
  );
  return coarsePointer || mobileUa;
}

function yieldTick(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export function midiToFrequency(midi: number): number {
  const clamped = Math.max(ABS_MIN_MIDI, Math.min(ABS_MAX_MIDI, midi));
  return 440 * Math.pow(2, (clamped - 69) / 12);
}

/**
 * Subtle perceptual loudness normalization across C2-C7 (anchored to C3-C6)
 * following ISO-226 / Fletcher-Munson equal-loudness contours.
 */
function getOctaveGainCompensation(midi: number): number {
  const norm = Math.max(0, Math.min(1, (midi - 48) / (84 - 48)));
  return 1.28 - norm * 0.46;
}

/**
 * Generates a frequency explicitly shifted away from 12-TET A440 equal temperament
 * by ±25 to ±48 cents so no tonal pitch-class anchor survives in auditory working memory.
 */
function generateNonTonalMicrotonalFreq(minHz = 185, maxHz = 1140): number {
  const logMin = Math.log2(minHz);
  const logMax = Math.log2(maxHz);
  const rawHz = Math.pow(2, logMin + Math.random() * (logMax - logMin));
  const exactMidi = 69 + 12 * Math.log2(rawHz / 440);
  const nearestMidi = Math.round(exactMidi);
  const sign = Math.random() < 0.5 ? -1 : 1;
  const detuneSemitones = sign * (0.25 + Math.random() * 0.23);
  return 440 * Math.pow(2, (nearestMidi + detuneSemitones - 69) / 12);
}

/**
 * Ensures an arbitrary target frequency is at least ±25–48 cents off the 12-TET grid.
 */
function snapOffGridMicrotonal(hz: number): number {
  const exactMidi = 69 + 12 * Math.log2(hz / 440);
  const nearestMidi = Math.round(exactMidi);
  const diff = exactMidi - nearestMidi;
  if (Math.abs(diff) >= 0.25) return hz;
  const sign = diff >= 0 ? 1 : -1;
  const detune = sign * (0.25 + Math.random() * 0.23);
  return 440 * Math.pow(2, (nearestMidi + detune - 69) / 12);
}

interface ActiveVoice {
  stop: (fadeSec?: number) => void;
}

interface DecodedSampleEntry {
  midi: number;
  buffer: AudioBuffer;
}

const BUILTIN_IDS: readonly BuiltinTimbreId[] = [
  'grand_piano',
  'bowed_string',
  'woodwind_clarinet',
  'plucked_harp',
];

/**
 * Local studio multi-sample packs backing each built-in voice.
 * `grand_piano` prefers `SplendidGrandPiano` (Steinway) with instant offline
 * fallback to `salamander_grand`; non-piano built-ins route directly to their
 * local studio-mastered multi-sample packs first.
 */
const BUILTIN_LOCAL_PACK_MAP: Record<BuiltinTimbreId, string> = {
  grand_piano: 'salamander_grand',
  bowed_string: 'studio_violin',
  woodwind_clarinet: 'studio_clarinet',
  plucked_harp: 'studio_harp',
};

function isBuiltinTimbre(id: TimbreId): id is BuiltinTimbreId {
  return (BUILTIN_IDS as readonly string[]).includes(id);
}

/**
 * ChromaLab AP Studio Hybrid DSP Engine v4.0
 *
 * - Flagship Steinway Concert Grand (`SplendidGrandPiano` via `smplr`, cached with
 *   guarded `CacheStorage`) with instant offline fallback to bundled `salamander_grand`.
 * - Studio-mastered local multi-samples (`public/soundpacks/`) for Concert Violin,
 *   Studio Clarinet, Concert Harp, Solo Cello, Concert Flute, Classical Guitar, and
 *   Salamander Grand — loudness-matched (-16 LUFS) and onset-trimmed (<15 ms).
 * - Concert-hall mastering bus (sub-rumble HPF, +1.5 dB 220 Hz body warmth, gentle air
 *   presence shelf, and 1.5 s stereo hall convolver) on instrument notes ONLY.
 * - Working-Memory Eraser bypasses mastering/reverb 100% dry and ducks reverb instantly.
 * - Millisecond-accurate `AudioContext <-> performance.now()` onset synchronization.
 */
class ChromaDspEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noteBusGain: GainNode | null = null;
  private smplrBusGain: GainNode | null = null;
  private bassCompFilter: BiquadFilterNode | null = null;
  private masteringHighPass: BiquadFilterNode | null = null;
  private masteringWarmShelf: BiquadFilterNode | null = null;
  private masteringPresencePeak: BiquadFilterNode | null = null;
  private masteringAirShelf: BiquadFilterNode | null = null;
  private reverbSendGain: GainNode | null = null;
  private reverbConvolver: ConvolverNode | null = null;
  private reverbImpulseBuffer: AudioBuffer | null = null;
  private reverbWetGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  private pinkNoiseBuffer: AudioBuffer | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private pianoWave: PeriodicWave | null = null;
  private clarinetWave: PeriodicWave | null = null;
  private harpWave: PeriodicWave | null = null;

  private activeVoices: Set<ActiveVoice> = new Set();
  private washoutVoice: ActiveVoice | null = null;
  private unlocked = false;
  private isMobile = detectMobileOrTouchDevice();
  private visibilityListenerAttached = false;
  private packDecodeChain: Promise<void> = Promise.resolve();

  // Global studio audio & articulation parameters
  private engineMode: AudioEngineMode = 'sampled';
  private volume = 0.85;
  private noteReleaseSec = 0.35;
  private noteAttackMs = 4;
  private noteVelocity = 100;
  private reverbMix = 0.16;
  private reverbDucked = false;
  private earWipeStyle: EarWipeStyle = 'piano_clutter';

  // `smplr` cached Steinway Concert Grand (`grand_piano`)
  private smplrStorage: ReturnType<typeof CacheStorage> | null = null;
  private smplrInstruments = new Map<BuiltinTimbreId, Smplr>();
  private smplrStatus = new Map<
    BuiltinTimbreId,
    'idle' | 'loading' | 'ready' | 'error'
  >();
  private pendingPreloadIds = new Set<TimbreId>();

  // Bundled & Custom IndexedDB multi-sample packs
  private customPackRaw = new Map<string, CustomSoundPackRecord>();
  private bundledPackRaw = new Map<string, BundledSoundPackManifestEntry>();
  private decodedPacks = new Map<string, DecodedSampleEntry[]>();
  private packDecodingPromises = new Map<string, Promise<void>>();
  private packLoadingIds = new Set<string>();
  private packFailedIds = new Set<string>();

  private loadListeners = new Set<(status: SampleLoadStatus) => void>();

  // =========================================================================
  // AUDIO GRAPH INITIALIZATION & HARDWARE UNLOCK
  // =========================================================================

  public getAudioContext(): AudioContext {
    return this.ensureContext();
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      this.isMobile = detectMobileOrTouchDevice();
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      // Mobile & Bluetooth audio stacks need 'balanced' buffer sizing to avoid 128-frame underrun choppiness.
      // Timing accuracy stays millisecond-exact via getOutputTimestamp() / latency compensation.
      this.ctx = new AudioCtx({
        latencyHint: this.isMobile ? 'balanced' : 'interactive',
      });

      if (!this.visibilityListenerAttached && typeof document !== 'undefined') {
        this.visibilityListenerAttached = true;
        document.addEventListener('visibilitychange', () => {
          if (
            document.visibilityState === 'visible' &&
            this.ctx &&
            (this.ctx.state === 'suspended' ||
              (this.ctx.state as string) === 'interrupted')
          ) {
            void this.ctx.resume().catch(() => {});
          }
        });
      }

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-12, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(14, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.004, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.14, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);

      this.noteBusGain = this.ctx.createGain();
      this.noteBusGain.gain.setValueAtTime(1.0, this.ctx.currentTime);

      // Dedicated trim/compensation bus for SplendidGrandPiano (-16 LUFS & Octave 3 match)
      this.smplrBusGain = this.ctx.createGain();
      this.smplrBusGain.gain.setValueAtTime(0.74, this.ctx.currentTime);

      // Dynamic Octave-3 bass low-shelf compensation (< 190 Hz for MIDI < 60)
      this.bassCompFilter = this.ctx.createBiquadFilter();
      this.bassCompFilter.type = 'lowshelf';
      this.bassCompFilter.frequency.setValueAtTime(185, this.ctx.currentTime);
      this.bassCompFilter.gain.setValueAtTime(0, this.ctx.currentTime);

      // Concert-hall studio mastering EQ on instrument notes ONLY (Ear-Wipe bypasses this!)
      this.masteringHighPass = this.ctx.createBiquadFilter();
      this.masteringHighPass.type = 'highpass';
      this.masteringHighPass.frequency.setValueAtTime(36, this.ctx.currentTime);
      this.masteringHighPass.Q.setValueAtTime(0.7, this.ctx.currentTime);

      // Subtle +1.0 dB peaking warmth around 360 Hz (F chest pillow, avoiding 220 Hz mud)
      this.masteringWarmShelf = this.ctx.createBiquadFilter();
      this.masteringWarmShelf.type = 'peaking';
      this.masteringWarmShelf.frequency.setValueAtTime(360, this.ctx.currentTime);
      this.masteringWarmShelf.Q.setValueAtTime(0.9, this.ctx.currentTime);
      this.masteringWarmShelf.gain.setValueAtTime(1.0, this.ctx.currentTime);

      // Subtle +1.0 dB peaking presence around 2,640 Hz (A ear-canal resonance zone)
      this.masteringPresencePeak = this.ctx.createBiquadFilter();
      this.masteringPresencePeak.type = 'peaking';
      this.masteringPresencePeak.frequency.setValueAtTime(2640, this.ctx.currentTime);
      this.masteringPresencePeak.Q.setValueAtTime(1.1, this.ctx.currentTime);
      this.masteringPresencePeak.gain.setValueAtTime(1.0, this.ctx.currentTime);

      this.masteringAirShelf = this.ctx.createBiquadFilter();
      this.masteringAirShelf.type = 'highshelf';
      this.masteringAirShelf.frequency.setValueAtTime(4800, this.ctx.currentTime);
      this.masteringAirShelf.gain.setValueAtTime(0.8, this.ctx.currentTime);

      // Parallel algorithmic stereo concert-hall reverb on noteBusGain only (Ear-Wipe bypasses this!)
      this.reverbSendGain = this.ctx.createGain();
      this.reverbSendGain.gain.setValueAtTime(this.reverbMix, this.ctx.currentTime);

      this.reverbImpulseBuffer = this.buildStereoRoomImpulse(this.ctx);
      this.reverbConvolver = this.ctx.createConvolver();
      this.reverbConvolver.buffer = this.reverbImpulseBuffer;

      this.reverbWetGain = this.ctx.createGain();
      this.reverbWetGain.gain.setValueAtTime(
        this.reverbMix > 0.001 ? 1.0 : 0.0001,
        this.ctx.currentTime
      );

      // Instrument mastering bus -> dry + concert-hall wet split -> masterGain
      this.smplrBusGain.connect(this.noteBusGain);
      this.noteBusGain.connect(this.bassCompFilter);
      this.bassCompFilter.connect(this.masteringHighPass);
      this.masteringHighPass.connect(this.masteringWarmShelf);
      this.masteringWarmShelf.connect(this.masteringPresencePeak);
      this.masteringPresencePeak.connect(this.masteringAirShelf);

      // Dry path
      this.masteringAirShelf.connect(this.masterGain);
      // Wet concert-hall reverb path
      this.masteringAirShelf.connect(this.reverbSendGain);
      this.reverbSendGain.connect(this.reverbConvolver);
      this.reverbConvolver.connect(this.reverbWetGain);
      this.reverbWetGain.connect(this.masterGain);

      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      this.buildHarmonicTables(this.ctx);
      this.buildNoiseBuffers(this.ctx);

      // Kick off any queued sample preloads now that ctx exists
      if (this.engineMode === 'sampled' && this.pendingPreloadIds.size > 0) {
        const queued = Array.from(this.pendingPreloadIds);
        this.pendingPreloadIds.clear();
        this.preloadTimbres(queued);
      }
      // Decode any registered custom packs into RAM
      for (const packId of this.customPackRaw.keys()) {
        void this.ensurePackDecoded(packId);
      }
    }

    return this.ctx;
  }

  private playSilentUnlockBuffer(ctx: AudioContext): void {
    if (this.unlocked) return;
    try {
      const silentBuf = ctx.createBuffer(1, 1, ctx.sampleRate);
      const src = ctx.createBufferSource();
      src.buffer = silentBuf;
      src.connect(ctx.destination);
      src.start(0);
      this.unlocked = true;
    } catch {
      // Retry on next user gesture if audio hardware rejected playback
    }
  }

  public unlock(): AudioContext {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted') {
      void ctx.resume();
    }
    this.playSilentUnlockBuffer(ctx);
    return ctx;
  }

  public async unlockAsync(): Promise<AudioContext> {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted') {
      try {
        await ctx.resume();
      } catch {
        // Proceed gracefully if browser rejects resume outside gesture
      }
    }
    this.playSilentUnlockBuffer(ctx);
    return ctx;
  }

  // =========================================================================
  // GLOBAL STUDIO AUDIO SETTINGS & SAMPLE PRELOADING
  // =========================================================================

  public applySettings(settings: LabSettings): void {
    this.engineMode = settings.audioEngineMode;
    this.noteReleaseSec = settings.noteReleaseSec;
    this.noteAttackMs = settings.noteAttackMs;
    this.noteVelocity = settings.noteVelocity;
    this.earWipeStyle = settings.earWipeStyle ?? 'piano_clutter';
    this.setVolume(settings.masterVolume);
    this.setReverbMix(settings.reverbMix);

    if (this.engineMode === 'sampled') {
      const needed = new Set<TimbreId>([
        ...settings.enabledTimbres,
        settings.singleTimbreId,
        settings.rpTimbre,
        settings.singingRefTimbre,
      ]);
      this.preloadTimbres(Array.from(needed));
    }
  }

  public setVolume(value: number): void {
    this.volume = Math.max(0.15, Math.min(1.0, value));
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(this.volume, now + 0.02);
    }
  }

  public setReverbMix(mix: number): void {
    this.reverbMix = Math.max(0, Math.min(0.45, mix));
    if (this.ctx && this.reverbSendGain && this.reverbWetGain && !this.reverbDucked) {
      const now = this.ctx.currentTime;
      const wet = this.reverbMix > 0.001 ? 1.0 : 0.0001;
      this.reverbSendGain.gain.cancelScheduledValues(now);
      this.reverbSendGain.gain.setValueAtTime(this.reverbSendGain.gain.value, now);
      this.reverbSendGain.gain.linearRampToValueAtTime(
        Math.max(0.0001, this.reverbMix),
        now + 0.02
      );
      this.reverbWetGain.gain.cancelScheduledValues(now);
      this.reverbWetGain.gain.setValueAtTime(this.reverbWetGain.gain.value, now);
      this.reverbWetGain.gain.linearRampToValueAtTime(wet, now + 0.02);
    }
  }

  private duckReverbImmediately(fadeSec = 0.012): void {
    if (!this.ctx || !this.reverbSendGain || !this.reverbWetGain) return;
    this.reverbDucked = true;
    const now = this.ctx.currentTime;
    try {
      this.reverbSendGain.gain.cancelScheduledValues(now);
      this.reverbSendGain.gain.setValueAtTime(
        Math.max(0.0001, this.reverbSendGain.gain.value),
        now
      );
      this.reverbSendGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);

      this.reverbWetGain.gain.cancelScheduledValues(now);
      this.reverbWetGain.gain.setValueAtTime(
        Math.max(0.0001, this.reverbWetGain.gain.value),
        now
      );
      this.reverbWetGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
    } catch {
      // ignore
    }
  }

  private flushReverbConvolver(): void {
    if (
      !this.ctx ||
      !this.reverbSendGain ||
      !this.reverbWetGain ||
      !this.reverbImpulseBuffer
    ) {
      return;
    }
    try {
      if (this.reverbConvolver) {
        this.reverbSendGain.disconnect(this.reverbConvolver);
        this.reverbConvolver.disconnect();
      }
      const fresh = this.ctx.createConvolver();
      fresh.buffer = this.reverbImpulseBuffer;
      this.reverbSendGain.connect(fresh);
      fresh.connect(this.reverbWetGain);
      this.reverbConvolver = fresh;
    } catch {
      // ignore
    }
  }

  private restoreReverbForNote(startTime: number): void {
    if (!this.ctx || !this.reverbSendGain || !this.reverbWetGain) return;
    if (!this.reverbDucked) return;
    this.reverbDucked = false;

    // On mobile, skip destroying/recreating ConvolverNode mid-session (causes FFT setup chop/underrun);
    // the shorter mobile hall tail (0.78 s) already decayed to silence during the Ear-Wipe + Silent Gap.
    if (!this.isMobile) {
      this.flushReverbConvolver();
    }

    const rampSec = 0.012;
    const rampStart = Math.max(this.ctx.currentTime, startTime - rampSec);
    const rampEnd = rampStart + rampSec;
    const sendVal = Math.max(0.0001, this.reverbMix);
    const wetVal = this.reverbMix > 0.001 ? 1.0 : 0.0001;
    try {
      this.reverbSendGain.gain.cancelScheduledValues(rampStart);
      this.reverbSendGain.gain.setValueAtTime(
        Math.max(0.0001, this.reverbSendGain.gain.value),
        rampStart
      );
      this.reverbSendGain.gain.linearRampToValueAtTime(sendVal, rampEnd);

      this.reverbWetGain.gain.cancelScheduledValues(rampStart);
      this.reverbWetGain.gain.setValueAtTime(
        Math.max(0.0001, this.reverbWetGain.gain.value),
        rampStart
      );
      this.reverbWetGain.gain.linearRampToValueAtTime(wetVal, rampEnd);
    } catch {
      // ignore
    }
  }

  public subscribeLoadStatus(listener: (status: SampleLoadStatus) => void): () => void {
    this.loadListeners.add(listener);
    listener(this.getLoadStatus());
    return () => {
      this.loadListeners.delete(listener);
    };
  }

  public getLoadStatus(): SampleLoadStatus {
    const loadingIds: string[] = [];
    const readyIds: string[] = [];
    const failedIds: string[] = [];

    for (const id of BUILTIN_IDS) {
      const localPackId = BUILTIN_LOCAL_PACK_MAP[id];
      const localReady = (this.decodedPacks.get(localPackId)?.length ?? 0) > 0;
      const localLoading = this.packLoadingIds.has(localPackId);
      const localFailed = this.packFailedIds.has(localPackId);

      if (id === 'grand_piano') {
        const st = this.smplrStatus.get(id);
        if (st === 'ready' || localReady) {
          readyIds.push(id);
        } else if (st === 'loading' || localLoading) {
          loadingIds.push(id);
        } else if (st === 'error' && localFailed) {
          failedIds.push(id);
        }
      } else {
        if (localReady) {
          readyIds.push(id);
        } else if (localLoading) {
          loadingIds.push(id);
        } else if (localFailed) {
          failedIds.push(id);
        }
      }
    }
    for (const id of this.packLoadingIds) {
      if (!loadingIds.includes(id)) loadingIds.push(id);
    }
    for (const id of this.decodedPacks.keys()) {
      if (!readyIds.includes(id)) readyIds.push(id);
    }
    for (const id of this.packFailedIds) {
      if (!failedIds.includes(id)) failedIds.push(id);
    }

    return {
      isLoading: loadingIds.length > 0,
      loadingIds,
      readyIds,
      failedIds,
    };
  }

  private emitLoadStatus(): void {
    const snap = this.getLoadStatus();
    for (const cb of this.loadListeners) {
      cb(snap);
    }
  }

  public async ensureTimbresReady(timbres: TimbreId[]): Promise<void> {
    if (this.engineMode !== 'sampled') {
      const customTasks = timbres
        .filter((t) => this.customPackRaw.has(t))
        .map((t) => this.ensurePackDecoded(t));
      if (customTasks.length > 0) await Promise.all(customTasks);
      return;
    }

    const tasks: Promise<void>[] = [];
    for (const t of new Set(timbres)) {
      if (t === 'grand_piano') {
        this.initSmplrPiano();
        if (this.bundledPackRaw.has('salamander_grand')) {
          tasks.push(this.ensurePackDecoded('salamander_grand'));
        }
      } else if (isBuiltinTimbre(t)) {
        const mapped = BUILTIN_LOCAL_PACK_MAP[t];
        if (this.bundledPackRaw.has(mapped)) {
          tasks.push(this.ensurePackDecoded(mapped));
        }
      } else if (this.customPackRaw.has(t) || this.bundledPackRaw.has(t)) {
        tasks.push(this.ensurePackDecoded(t));
      }
    }
    if (tasks.length > 0) {
      await Promise.all(tasks);
    }
  }

  public preloadTimbres(timbres: TimbreId[]): void {
    if (this.engineMode !== 'sampled') return;

    // Safely ensure AudioContext exists so smplr / Web Audio can decode cached samples in background
    if (!this.ctx && typeof window !== 'undefined') {
      try {
        this.ensureContext();
      } catch {
        for (const t of timbres) {
          this.pendingPreloadIds.add(t);
        }
        return;
      }
    }

    for (const t of timbres) {
      if (t === 'grand_piano') {
        this.initSmplrPiano();
        if (this.bundledPackRaw.has('salamander_grand')) {
          void this.ensurePackDecoded('salamander_grand');
        }
      } else if (isBuiltinTimbre(t)) {
        const localPackId = BUILTIN_LOCAL_PACK_MAP[t];
        if (this.bundledPackRaw.has(localPackId)) {
          void this.ensurePackDecoded(localPackId);
        }
      } else if (this.customPackRaw.has(t) || this.bundledPackRaw.has(t)) {
        void this.ensurePackDecoded(t);
      }
    }
  }

  private getSmplrStorage(): ReturnType<typeof CacheStorage> | undefined {
    if (typeof window === 'undefined' || typeof window.caches === 'undefined') {
      return undefined;
    }
    if (!this.smplrStorage) {
      try {
        this.smplrStorage = CacheStorage('chromalab-smplr-v1');
      } catch {
        return undefined;
      }
    }
    return this.smplrStorage;
  }

  private initSmplrPiano(): void {
    // On mobile/touch devices, prefer the bundled offline-cached Salamander Grand pack
    // instead of downloading/decoding 30+ remote SplendidGrandPiano files simultaneously
    // (which causes severe CPU contention and choppy audio playback on phones).
    if (this.isMobile && this.bundledPackRaw.has('salamander_grand')) {
      return;
    }
    if (!this.ctx || !this.noteBusGain) {
      this.pendingPreloadIds.add('grand_piano');
      return;
    }
    const existingStatus = this.smplrStatus.get('grand_piano');
    if (existingStatus === 'loading' || existingStatus === 'ready') return;

    this.smplrStatus.set('grand_piano', 'loading');
    this.emitLoadStatus();

    try {
      const storage = this.getSmplrStorage();
      const inst = SplendidGrandPiano(this.ctx, {
        destination: this.smplrBusGain ?? this.noteBusGain,
        storage,
        decayTime: this.noteReleaseSec,
      });

      this.smplrInstruments.set('grand_piano', inst);
      inst.ready
        .then(() => {
          this.smplrStatus.set('grand_piano', 'ready');
          this.emitLoadStatus();
        })
        .catch(() => {
          this.smplrStatus.set('grand_piano', 'error');
          this.smplrInstruments.delete('grand_piano');
          this.emitLoadStatus();
        });
    } catch {
      this.smplrStatus.set('grand_piano', 'error');
      this.emitLoadStatus();
    }
  }

  public isSmplrReady(id: TimbreId): boolean {
    if (this.engineMode !== 'sampled') {
      return this.customPackRaw.has(id) && (this.decodedPacks.get(id)?.length ?? 0) > 0;
    }
    if (id === 'grand_piano') {
      return (
        (this.smplrStatus.get('grand_piano') === 'ready' &&
          this.smplrInstruments.has('grand_piano')) ||
        (this.decodedPacks.get('salamander_grand')?.length ?? 0) > 0
      );
    }
    if (isBuiltinTimbre(id)) {
      const localPackId = BUILTIN_LOCAL_PACK_MAP[id];
      return (this.decodedPacks.get(localPackId)?.length ?? 0) > 0;
    }
    return (this.decodedPacks.get(id)?.length ?? 0) > 0;
  }

  // =========================================================================
  // BUNDLED & CUSTOM INDEXEDDB MULTI-SAMPLE PACK REGISTRATION & DECODING
  // =========================================================================

  public registerCustomPack(pack: CustomSoundPackRecord): void {
    this.customPackRaw.set(pack.id, pack);
    this.packFailedIds.delete(pack.id);
    if (this.ctx) {
      void this.ensurePackDecoded(pack.id);
    }
  }

  public unregisterCustomPack(packId: string): void {
    this.customPackRaw.delete(packId);
    this.decodedPacks.delete(packId);
    this.packDecodingPromises.delete(packId);
    this.packLoadingIds.delete(packId);
    this.packFailedIds.delete(packId);
    this.emitLoadStatus();
  }

  public registerBundledPack(entry: BundledSoundPackManifestEntry): void {
    this.bundledPackRaw.set(entry.id, entry);
    this.packFailedIds.delete(entry.id);
    // Eagerly decode core built-in local packs when audio context already exists
    const isCoreLocalPack = (Object.values(BUILTIN_LOCAL_PACK_MAP) as string[]).includes(
      entry.id
    );
    if (this.ctx && this.engineMode === 'sampled' && isCoreLocalPack) {
      void this.ensurePackDecoded(entry.id);
    }
  }

  public async ensurePackDecoded(packId: string): Promise<void> {
    if (this.decodedPacks.has(packId)) return;
    const inflight = this.packDecodingPromises.get(packId);
    if (inflight) return inflight;

    const ctx = this.ensureContext();
    const custom = this.customPackRaw.get(packId);
    const bundled = this.bundledPackRaw.get(packId);
    if (!custom && !bundled) return;

    this.packLoadingIds.add(packId);
    this.emitLoadStatus();

    const task = (async () => {
      // Serialize heavy multi-pack decoding so multiple packs never saturate mobile CPUs at once
      const prevChain = this.packDecodeChain;
      let releaseChain!: () => void;
      this.packDecodeChain = new Promise<void>((resolve) => {
        releaseChain = resolve;
      });
      await prevChain;

      try {
        const entries: DecodedSampleEntry[] = [];
        const concurrency = this.isMobile ? 2 : 4;

        if (custom) {
          for (let i = 0; i < custom.samples.length; i += concurrency) {
            const chunk = custom.samples.slice(i, i + concurrency);
            const decodedChunk = await Promise.all(
              chunk.map(async (sample) => {
                try {
                  // Clone ArrayBuffer because decodeAudioData detaches its input buffer
                  const copy = sample.data.slice(0);
                  const decoded = await ctx.decodeAudioData(copy);
                  return { midi: sample.midi, buffer: decoded } as DecodedSampleEntry;
                } catch {
                  return null;
                }
              })
            );
            for (const item of decodedChunk) {
              if (item) entries.push(item);
            }
            if (this.isMobile && i + concurrency < custom.samples.length) {
              await yieldTick(12);
            }
          }
        } else if (bundled) {
          const pairs = Object.entries(bundled.samples)
            .map(([key, filename]) => ({ midi: parseNoteOrMidiKey(key), filename }))
            .filter((p): p is { midi: number; filename: string } => p.midi !== null);

          for (let i = 0; i < pairs.length; i += concurrency) {
            const chunk = pairs.slice(i, i + concurrency);
            const decodedChunk = await Promise.all(
              chunk.map(async ({ midi, filename }) => {
                try {
                  const url = `/soundpacks/${encodeURIComponent(bundled.id)}/${encodeURIComponent(filename)}`;
                  const res = await fetch(url);
                  if (!res.ok) return null;
                  const arrBuf = await res.arrayBuffer();
                  const decoded = await ctx.decodeAudioData(arrBuf);
                  return { midi, buffer: decoded } as DecodedSampleEntry;
                } catch {
                  return null;
                }
              })
            );
            for (const item of decodedChunk) {
              if (item) entries.push(item);
            }
            if (this.isMobile && i + concurrency < pairs.length) {
              await yieldTick(12);
            }
          }
        }

        if (entries.length > 0) {
          entries.sort((a, b) => a.midi - b.midi);
          this.decodedPacks.set(packId, entries);
          this.packFailedIds.delete(packId);
        } else {
          this.packFailedIds.add(packId);
        }
      } catch {
        this.packFailedIds.add(packId);
      } finally {
        releaseChain();
        this.packLoadingIds.delete(packId);
        this.packDecodingPromises.delete(packId);
        this.emitLoadStatus();
      }
    })();

    this.packDecodingPromises.set(packId, task);
    return task;
  }

  // =========================================================================
  // LATENCY & ONSET SYNCHRONIZATION
  // =========================================================================

  public getAudioState(): string {
    return this.ctx ? this.ctx.state : 'uninitialized';
  }

  public getEstimatedLatencyMs(): number {
    if (!this.ctx) return 0;
    const base = this.ctx.baseLatency ?? 0;
    const output =
      (this.ctx as AudioContext & { outputLatency?: number }).outputLatency ?? 0;
    return Math.round((base + output) * 1000);
  }

  public audioTimeToPerfMs(scheduledAudioTime: number): number {
    const ctx = this.unlock();
    const nowPerf = performance.now();

    if (typeof ctx.getOutputTimestamp === 'function') {
      try {
        const ts = ctx.getOutputTimestamp();
        if (
          ts &&
          typeof ts.contextTime === 'number' &&
          typeof ts.performanceTime === 'number' &&
          ts.contextTime > 0 &&
          ts.performanceTime > 0 &&
          Math.abs(nowPerf - ts.performanceTime) < 2000
        ) {
          return ts.performanceTime + (scheduledAudioTime - ts.contextTime) * 1000;
        }
      } catch {
        // Fallback below
      }
    }

    const baseLatency = ctx.baseLatency ?? 0;
    const outputLatency =
      (ctx as AudioContext & { outputLatency?: number }).outputLatency ?? 0;
    const deltaSec = scheduledAudioTime - ctx.currentTime + baseLatency + outputLatency;
    return nowPerf + deltaSec * 1000;
  }

  public stopAll(fadeSec = 0.018): void {
    this.stopAmbientWashout(fadeSec);
    for (const voice of Array.from(this.activeVoices)) {
      voice.stop(fadeSec);
    }
    this.activeVoices.clear();

    // Stop any ringing smplr voices cleanly
    for (const inst of this.smplrInstruments.values()) {
      try {
        inst.stop();
      } catch {
        // ignore
      }
    }
  }

  // =========================================================================
  // PRIMARY NOTE PLAYBACK (SMPLR -> MULTI-SAMPLE PACK -> PURE WEB AUDIO FALLBACK)
  // =========================================================================

  public playNote(
    midi: number,
    timbre: TimbreId,
    options?: PlayNoteOptions
  ): ScheduledStimulusTiming {
    const ctx = this.unlock();
    const clampedMidi = Math.max(ABS_MIN_MIDI, Math.min(ABS_MAX_MIDI, Math.round(midi)));
    const freq = midiToFrequency(clampedMidi);
    const defaultLookahead = this.isMobile
      ? SCHEDULE_LOOKAHEAD_MOBILE_SEC
      : SCHEDULE_LOOKAHEAD_DESKTOP_SEC;
    const lookahead = options?.lookaheadSec ?? defaultLookahead;
    const minSafeStart = ctx.currentTime + (this.isMobile ? 0.024 : 0.014);
    const startTime = Math.max(
      minSafeStart,
      options?.startAudioTime ?? ctx.currentTime + lookahead
    );
    const durationSec = Math.max(0.12, options?.durationSec ?? 0.92);
    const releaseSec = Math.max(0.03, options?.releaseSec ?? this.noteReleaseSec);
    const attackMsVal = options?.attackMs ?? this.noteAttackMs;
    const attackSec = Math.max(0.002, attackMsVal / 1000);
    const attackOnsetOffsetSec = attackMsVal > 4 ? attackSec * 0.5 : 0;
    const velocity = Math.max(
      40,
      Math.min(127, Math.round(options?.velocity ?? this.noteVelocity))
    );
    const velScale = 0.42 + ((velocity - 40) / 87) * 0.68;
    const gainScale =
      (options?.gainScale ?? 1.0) * velScale * getOctaveGainCompensation(clampedMidi);

    // Gentle Octave-3 bass low-shelf compensation (< 190 Hz for MIDI < 60)
    if (this.bassCompFilter) {
      const bassBoostDb =
        clampedMidi < 60 ? ((60 - clampedMidi) / 12) * 3.5 : 0;
      try {
        this.bassCompFilter.gain.setTargetAtTime(bassBoostDb, startTime, 0.005);
      } catch {
        // ignore
      }
    }

    this.restoreReverbForNote(startTime);

    // 1. Flagship Steinway Concert Grand (`grand_piano`) -> SplendidGrandPiano -> offline Salamander Grand
    if (this.engineMode === 'sampled' && timbre === 'grand_piano') {
      const status = this.smplrStatus.get('grand_piano');
      const inst = this.smplrInstruments.get('grand_piano');

      if (status === 'ready' && inst) {
        try {
          if (this.smplrBusGain) {
            const smplrTrimmedGain = 0.74 * gainScale;
            this.smplrBusGain.gain.setTargetAtTime(
              smplrTrimmedGain,
              startTime,
              0.003
            );
          }
          const stopFn = inst.start({
            note: clampedMidi,
            time: startTime,
            duration: durationSec,
            velocity,
            ampRelease: releaseSec,
          });

          let smplrCleanupTimer: number | null = null;
          const smplrVoice: ActiveVoice = {
            stop: () => {
              if (smplrCleanupTimer !== null) {
                window.clearTimeout(smplrCleanupTimer);
                smplrCleanupTimer = null;
              }
              try {
                stopFn(ctx.currentTime);
              } catch {
                // ignore
              }
              this.activeVoices.delete(smplrVoice);
            },
          };
          this.activeVoices.add(smplrVoice);
          const cleanupMs = Math.max(
            120,
            Math.ceil((startTime + durationSec + releaseSec - ctx.currentTime + 0.1) * 1000)
          );
          smplrCleanupTimer = window.setTimeout(() => {
            smplrCleanupTimer = null;
            this.activeVoices.delete(smplrVoice);
          }, cleanupMs);

          return {
            onsetPerfMs: this.audioTimeToPerfMs(startTime + attackOnsetOffsetSec),
            scheduledAudioTime: startTime,
            durationSec,
            frequencyHz: freq,
          };
        } catch {
          // Fall through seamlessly to local Salamander Grand or pure synth
        }
      } else if (!status || status === 'idle') {
        this.initSmplrPiano();
      }

      // Instant offline / loading fallback to bundled local `salamander_grand`
      const salamanderSamples = this.decodedPacks.get('salamander_grand');
      if (salamanderSamples && salamanderSamples.length > 0) {
        this.playDecodedPackSample(
          ctx,
          salamanderSamples,
          clampedMidi,
          startTime,
          durationSec,
          attackSec,
          releaseSec,
          gainScale,
          velocity
        );
        return {
          onsetPerfMs: this.audioTimeToPerfMs(startTime + attackOnsetOffsetSec),
          scheduledAudioTime: startTime,
          durationSec,
          frequencyHz: freq,
        };
      } else if (this.bundledPackRaw.has('salamander_grand')) {
        void this.ensurePackDecoded('salamander_grand');
      }
    }

    // 2. Built-in Non-Piano Studio Multi-Samples (`bowed_string` -> `studio_violin`, etc.)
    if (this.engineMode === 'sampled' && isBuiltinTimbre(timbre) && timbre !== 'grand_piano') {
      const localPackId = BUILTIN_LOCAL_PACK_MAP[timbre];
      const localSamples = this.decodedPacks.get(localPackId);
      if (localSamples && localSamples.length > 0) {
        this.playDecodedPackSample(
          ctx,
          localSamples,
          clampedMidi,
          startTime,
          durationSec,
          attackSec,
          releaseSec,
          gainScale,
          velocity
        );
        return {
          onsetPerfMs: this.audioTimeToPerfMs(startTime + attackOnsetOffsetSec),
          scheduledAudioTime: startTime,
          durationSec,
          frequencyHz: freq,
        };
      }
      if (this.bundledPackRaw.has(localPackId)) {
        void this.ensurePackDecoded(localPackId);
      }
    }

    // 3. Direct Bundled Studio Packs (`salamander_grand`, `studio_cello`, `studio_flute`, `classical_guitar`) & Custom IndexedDB Packs
    const isCustom = this.customPackRaw.has(timbre);
    const allowPackPlayback =
      isCustom || (this.engineMode === 'sampled' && !isBuiltinTimbre(timbre));
    if (allowPackPlayback) {
      const packSamples = this.decodedPacks.get(timbre);
      if (packSamples && packSamples.length > 0) {
        this.playDecodedPackSample(
          ctx,
          packSamples,
          clampedMidi,
          startTime,
          durationSec,
          attackSec,
          releaseSec,
          gainScale,
          velocity
        );
        return {
          onsetPerfMs: this.audioTimeToPerfMs(startTime + attackOnsetOffsetSec),
          scheduledAudioTime: startTime,
          durationSec,
          frequencyHz: freq,
        };
      }
      if (this.customPackRaw.has(timbre) || this.bundledPackRaw.has(timbre)) {
        void this.ensurePackDecoded(timbre);
      }
    }

    // 4. Pure Web Audio Multi-Harmonic Synth (Synth mode or instant fallback while decoding)
    const fallbackTimbre: BuiltinTimbreId = isBuiltinTimbre(timbre)
      ? timbre
      : 'grand_piano';

    switch (fallbackTimbre) {
      case 'grand_piano':
        this.synthGrandPiano(
          ctx,
          freq,
          startTime,
          durationSec,
          attackSec,
          releaseSec,
          gainScale,
          velocity
        );
        break;
      case 'bowed_string':
        this.synthBowedString(
          ctx,
          freq,
          startTime,
          durationSec,
          attackSec,
          releaseSec,
          gainScale,
          velocity
        );
        break;
      case 'woodwind_clarinet':
        this.synthWoodwindClarinet(
          ctx,
          freq,
          startTime,
          durationSec,
          attackSec,
          releaseSec,
          gainScale,
          velocity
        );
        break;
      case 'plucked_harp':
        this.synthPluckedHarpBell(
          ctx,
          freq,
          startTime,
          durationSec,
          attackSec,
          releaseSec,
          gainScale,
          velocity
        );
        break;
    }

    const onsetPerfMs = this.audioTimeToPerfMs(startTime + attackOnsetOffsetSec);
    return {
      onsetPerfMs,
      scheduledAudioTime: startTime,
      durationSec,
      frequencyHz: freq,
    };
  }

  /**
   * Auditions any sound pack with a crisp C4-E4-G4-C5 arpeggio.
   */
  public async auditionPackArpeggio(packId: TimbreId): Promise<void> {
    const ctx = await this.unlockAsync();
    if (this.engineMode === 'sampled') {
      if (isBuiltinTimbre(packId)) {
        const mapped = BUILTIN_LOCAL_PACK_MAP[packId];
        if (this.bundledPackRaw.has(mapped)) {
          await this.ensurePackDecoded(mapped);
        }
        if (packId === 'grand_piano') {
          this.initSmplrPiano();
        }
      } else if (this.customPackRaw.has(packId) || this.bundledPackRaw.has(packId)) {
        await this.ensurePackDecoded(packId);
      }
    } else if (this.customPackRaw.has(packId)) {
      await this.ensurePackDecoded(packId);
    }
    this.stopAll(0.015);
    const baseStart = ctx.currentTime + 0.04;
    const notes = [60, 64, 67, 72];
    notes.forEach((m, idx) => {
      const isLast = idx === notes.length - 1;
      this.playNote(m, packId, {
        startAudioTime: baseStart + idx * 0.22,
        durationSec: isLast ? 0.9 : 0.45,
        gainScale: 0.85,
      });
    });
  }

  /**
   * Relative Pitch Gym helper: plays an interval with full overlap/duration/delay articulation.
   */
  public playInterval(
    lowMidi: number,
    highMidi: number,
    timbre: TimbreId,
    direction: Exclude<IntervalDirection, 'mixed'>,
    options?: PlayIntervalOptions
  ): void {
    const ctx = this.unlock();
    this.stopAll(0.015);
    const baseStart = ctx.currentTime + 0.04;

    const harmonicDur = options?.harmonicDurationSec ?? 1.35;
    if (direction === 'harmonic') {
      if (lowMidi === highMidi) {
        // Unison harmonic: single matched-loudness voice avoids +6 dB phase stacking cue
        this.playNote(lowMidi, timbre, {
          startAudioTime: baseStart,
          durationSec: harmonicDur,
          gainScale: 0.92,
        });
        return;
      }
      this.playNote(lowMidi, timbre, {
        startAudioTime: baseStart,
        durationSec: harmonicDur,
        gainScale: 0.74,
      });
      this.playNote(highMidi, timbre, {
        startAudioTime: baseStart,
        durationSec: harmonicDur,
        gainScale: 0.74,
      });
      return;
    }

    const overlap = options?.overlapSustain ?? true;
    const note1Dur = options?.note1DurationSec ?? 0.7;
    const note2Dur = options?.note2DurationSec ?? 1.0;
    const delaySec = options?.delaySec ?? 0.55;

    const first = direction === 'ascending' ? lowMidi : highMidi;
    const second = direction === 'ascending' ? highMidi : lowMidi;

    if (overlap) {
      // Sustain Note 1 smoothly through Note 2's full duration
      const extendedNote1Dur = Math.max(note1Dur, delaySec + note2Dur);
      this.playNote(first, timbre, {
        startAudioTime: baseStart,
        durationSec: extendedNote1Dur,
        gainScale: 0.82,
      });
      this.playNote(second, timbre, {
        startAudioTime: baseStart + delaySec,
        durationSec: note2Dur,
        gainScale: 0.86,
      });
    } else {
      // Cleanly cut off Note 1 with a short release before Note 2 enters
      const shortRel = Math.min(this.noteReleaseSec, 0.075);
      const boundedDur1 = Math.min(note1Dur, Math.max(0.14, delaySec - shortRel));
      this.playNote(first, timbre, {
        startAudioTime: baseStart,
        durationSec: boundedDur1,
        releaseSec: shortRel,
        gainScale: 0.9,
      });
      this.playNote(second, timbre, {
        startAudioTime: baseStart + delaySec,
        durationSec: note2Dur,
        gainScale: 0.9,
      });
    }
  }

  /**
   * Relative Pitch Gym helper: plays a triad (blocked or arpeggiated) with full roll/sustain controls.
   */
  public playChord(
    midis: number[],
    timbre: TimbreId,
    voicing: Exclude<ChordVoicing, 'mixed'>,
    options?: PlayChordOptions
  ): void {
    const ctx = this.unlock();
    this.stopAll(0.015);
    const baseStart = ctx.currentTime + 0.04;
    const chordDur = options?.chordDurationSec ?? 1.45;
    const gainScale = Math.min(0.68, 1.38 / Math.max(1, midis.length));

    if (voicing === 'blocked') {
      midis.forEach((m) => {
        this.playNote(m, timbre, {
          startAudioTime: baseStart,
          durationSec: chordDur,
          gainScale,
        });
      });
      return;
    }

    const arpDir = options?.arpDirection ?? 'up';
    const resolvedDir =
      arpDir === 'random' ? (Math.random() < 0.5 ? 'up' : 'down') : arpDir;
    const ordered = resolvedDir === 'down' ? [...midis].reverse() : [...midis];
    const stepSec = Math.max(0.04, (options?.arpDelayMs ?? 180) / 1000);
    const arpSustain = options?.arpSustain ?? true;

    ordered.forEach((m, idx) => {
      const startAt = baseStart + idx * stepSec;
      const isLast = idx === ordered.length - 1;
      if (arpSustain) {
        // Bloom together like a held sustain pedal until the final note finishes
        const holdDur = (ordered.length - 1 - idx) * stepSec + chordDur;
        this.playNote(m, timbre, {
          startAudioTime: startAt,
          durationSec: holdDur,
          gainScale,
        });
      } else {
        const shortRel = Math.min(this.noteReleaseSec, 0.055);
        this.playNote(m, timbre, {
          startAudioTime: startAt,
          durationSec: isLast ? chordDur : Math.max(0.04, stepSec - shortRel * 0.6),
          releaseSec: isLast ? this.noteReleaseSec : shortRel,
          gainScale: isLast ? 0.85 : 0.82,
        });
      }
    });
  }

  // =========================================================================
  // MULTI-SAMPLE WEB AUDIO SAMPLER (CUSTOM & BUNDLED PACKS)
  // =========================================================================

  private playDecodedPackSample(
    ctx: AudioContext,
    samples: DecodedSampleEntry[],
    targetMidi: number,
    startTime: number,
    durationSec: number,
    attackSec: number,
    releaseSec: number,
    gainScale: number,
    velocity = 100
  ): void {
    // Pick nearest root sample MIDI
    let nearest = samples[0];
    let minDiff = Math.abs(samples[0].midi - targetMidi);
    for (let i = 1; i < samples.length; i++) {
      const diff = Math.abs(samples[i].midi - targetMidi);
      if (diff < minDiff) {
        minDiff = diff;
        nearest = samples[i];
      }
    }

    const src = ctx.createBufferSource();
    src.buffer = nearest.buffer;
    const playbackRate = Math.pow(2, (targetMidi - nearest.midi) / 12);
    src.playbackRate.setValueAtTime(playbackRate, startTime);

    // Expressive velocity-sensitive studio brightness filter (Steinway-style dynamics)
    const velNorm = Math.max(0, Math.min(1, (velocity - 40) / 87));
    const noteFreq = midiToFrequency(targetMidi);
    const minCutoff = Math.max(3600, noteFreq * 4.5);
    const cutoffHz = Math.min(
      18500,
      minCutoff + Math.pow(velNorm, 1.35) * (18500 - minCutoff)
    );
    const toneFilter = ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    toneFilter.frequency.setValueAtTime(cutoffHz, startTime);
    toneFilter.Q.setValueAtTime(0.55, startTime);

    // Anti-click attack (>= 3 ms) & smooth exponential release matched to -16 LUFS samples
    const ampEnv = ctx.createGain();
    const peak = 0.78 * gainScale;
    const effectiveAttack = Math.max(0.003, Math.min(attackSec, durationSec * 0.35));
    const releaseStart = Math.max(startTime + effectiveAttack, startTime + durationSec);
    const endTime = releaseStart + Math.max(0.03, releaseSec);

    ampEnv.gain.setValueAtTime(0.0001, startTime);
    ampEnv.gain.linearRampToValueAtTime(peak, startTime + effectiveAttack);
    ampEnv.gain.setValueAtTime(peak, releaseStart);
    ampEnv.gain.exponentialRampToValueAtTime(0.0001, endTime);

    src.connect(toneFilter);
    toneFilter.connect(ampEnv);
    ampEnv.connect(this.noteBusGain!);

    const bufferEnd = startTime + nearest.buffer.duration / playbackRate + 0.02;
    const stopAt = Math.min(endTime + 0.03, Math.max(startTime + 0.12, bufferEnd));
    src.start(startTime);
    src.stop(stopAt);

    this.registerVoice(ctx, ampEnv, [src], [src, toneFilter, ampEnv], stopAt + 0.04);
  }

  // =========================================================================
  // AMBIENT WASHOUT & WORKING-MEMORY ERASER (100% DRY — DUCKS REVERB)
  // =========================================================================

  public startAmbientWashout(): void {
    const ctx = this.unlock();
    this.stopAmbientWashout(0.05);
    if (!this.pinkNoiseBuffer) return;

    const now = ctx.currentTime + 0.02;
    const src = ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;
    src.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1250, now);
    lp.Q.setValueAtTime(0.6, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.45);

    src.connect(lp);
    lp.connect(gain);
    gain.connect(this.masterGain!);
    src.start(now, Math.random() * 1.5);

    const nodes: AudioNode[] = [src, lp, gain];
    let stopped = false;

    this.washoutVoice = {
      stop: (fadeSec = 0.25) => {
        if (stopped) return;
        stopped = true;
        const t = ctx.currentTime;
        try {
          gain.gain.cancelScheduledValues(t);
          gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), t);
          gain.gain.linearRampToValueAtTime(0.0001, t + fadeSec);
          src.stop(t + fadeSec + 0.02);
        } catch {
          // ignore
        }
        window.setTimeout(() => {
          nodes.forEach((n) => {
            try {
              n.disconnect();
            } catch {
              // ignore
            }
          });
        }, Math.ceil((fadeSec + 0.06) * 1000));
      },
    };
  }

  public stopAmbientWashout(fadeSec = 0.25): void {
    if (this.washoutVoice) {
      this.washoutVoice.stop(fadeSec);
      this.washoutVoice = null;
    }
  }

  /**
   * Automated "Working-Memory Eraser" (Deutsch / Van Hedger Inter-Stimulus Distractor).
   * Immediately ducks room reverb send/wet to 0 so previous trial tails NEVER bleed,
   * and synthesizes 100% dry atonal microtonal piano clutter + filtered pink noise + glides
   * to actively overwrite auditory working memory and break relative-pitch anchoring.
   */
  public playWorkingMemoryEraser(
    durationMs?: number,
    styleOverride?: EarWipeStyle
  ): EarWipeHandle {
    const ctx = this.unlock();
    this.duckReverbImmediately(0.012);

    const style = styleOverride ?? this.earWipeStyle ?? 'piano_clutter';
    const actualDurationMs =
      durationMs ?? Math.round(1400 + Math.random() * 450);
    const durSec = actualDurationMs / 1000;
    const startTime = ctx.currentTime + 0.02;
    const endTime = startTime + durSec;
    const fadeIn = Math.min(0.045, durSec * 0.12);
    const fadeOut = Math.min(0.085, durSec * 0.18);

    const busGain = ctx.createGain();
    busGain.gain.setValueAtTime(0.0001, startTime);
    busGain.gain.linearRampToValueAtTime(0.68, startTime + fadeIn);
    busGain.gain.setValueAtTime(0.68, Math.max(startTime + fadeIn, endTime - fadeOut));
    busGain.gain.linearRampToValueAtTime(0.0001, endTime);
    // Connect directly to masterGain (bypassing noteBusGain / reverb completely)
    busGain.connect(this.masterGain!);

    const cleanupNodes: AudioNode[] = [busGain];
    const stoppables: AudioScheduledSourceNode[] = [];

    // Layer 1: Dense Atonal Microtonal Piano Clutter (pitch-similarity interference destroys RP anchors)
    if (style === 'piano_clutter' || style === 'heavy_scramble') {
      const pianoSamples = this.decodedPacks.get('salamander_grand');
      const hasSamples = Boolean(pianoSamples && pianoSamples.length > 0);
      const dissonantSteps = [1, 6, 11, 13, 10, 2, -1, -6, -11, -13, -10, -2];
      const minStepSec = style === 'heavy_scramble' ? 0.058 : 0.085;
      const maxStepSec = style === 'heavy_scramble' ? 0.095 : 0.135;
      const maxVoices = style === 'heavy_scramble' ? 28 : 18;

      let cursor = startTime + 0.012;
      let lastMidi = 48 + Math.floor(Math.random() * 34); // C3..Bb5
      let hitIdx = 0;

      while (cursor < endTime - 0.11 && hitIdx < maxVoices) {
        // Pick an anti-tonal leap avoiding consonant 3rds/4ths/5ths/octaves
        const step =
          dissonantSteps[Math.floor(Math.random() * dissonantSteps.length)];
        let nextMidi = lastMidi + step;
        if (nextMidi < 46 || nextMidi > 86) {
          nextMidi = 46 + Math.floor(Math.random() * 40);
        }
        lastMidi = nextMidi;

        const notesInStrike =
          style === 'heavy_scramble'
            ? Math.random() < 0.62
              ? 2
              : 1
            : Math.random() < 0.34
              ? 2
              : 1;

        for (let n = 0; n < notesInStrike; n++) {
          const strikeMidi =
            n === 0
              ? nextMidi
              : Math.max(
                  45,
                  Math.min(
                    87,
                    nextMidi + (Math.random() < 0.5 ? 1 : 6) * (Math.random() < 0.5 ? 1 : -1)
                  )
                );
          // Random ±18–48 cents off-grid microtonal shift so no 12-TET pitch center can survive
          const detuneSign = Math.random() < 0.5 ? -1 : 1;
          const detuneSemis = detuneSign * (0.18 + Math.random() * 0.3);
          const noteDur = Math.min(
            endTime - cursor - 0.015,
            style === 'heavy_scramble'
              ? 0.13 + Math.random() * 0.09
              : 0.16 + Math.random() * 0.11
          );
          if (noteDur <= 0.04) continue;

          const voicePeak =
            (style === 'heavy_scramble' ? 0.25 : 0.29) *
            (0.72 + Math.random() * 0.35);

          if (hasSamples && pianoSamples) {
            let nearest = pianoSamples[0];
            let minDiff = Math.abs(pianoSamples[0].midi - strikeMidi);
            for (let k = 1; k < pianoSamples.length; k++) {
              const d = Math.abs(pianoSamples[k].midi - strikeMidi);
              if (d < minDiff) {
                minDiff = d;
                nearest = pianoSamples[k];
              }
            }
            const src = ctx.createBufferSource();
            src.buffer = nearest.buffer;
            const rate = Math.pow(2, (strikeMidi + detuneSemis - nearest.midi) / 12);
            src.playbackRate.setValueAtTime(rate, cursor);

            const env = ctx.createGain();
            env.gain.setValueAtTime(0.0001, cursor);
            env.gain.linearRampToValueAtTime(voicePeak, cursor + 0.005);
            env.gain.exponentialRampToValueAtTime(0.0001, cursor + noteDur);

            src.connect(env);
            env.connect(busGain);
            src.start(cursor);
            src.stop(cursor + noteDur + 0.015);
            stoppables.push(src);
            cleanupNodes.push(src, env);
          } else {
            // Crisp dry percussive piano-like fallback when samples are not yet decoded
            const freq = 440 * Math.pow(2, (strikeMidi + detuneSemis - 69) / 12);
            const osc1 = ctx.createOscillator();
            osc1.type = 'triangle';
            osc1.frequency.setValueAtTime(freq, cursor);

            const osc2 = ctx.createOscillator();
            osc2.type = 'sine';
            osc2.frequency.setValueAtTime(freq * 2.008, cursor);

            const h2Gain = ctx.createGain();
            h2Gain.gain.setValueAtTime(0.32, cursor);

            const env = ctx.createGain();
            env.gain.setValueAtTime(0.0001, cursor);
            env.gain.linearRampToValueAtTime(voicePeak * 0.85, cursor + 0.004);
            env.gain.exponentialRampToValueAtTime(0.0001, cursor + noteDur);

            osc1.connect(env);
            osc2.connect(h2Gain);
            h2Gain.connect(env);
            env.connect(busGain);

            osc1.start(cursor);
            osc2.start(cursor);
            osc1.stop(cursor + noteDur + 0.015);
            osc2.stop(cursor + noteDur + 0.015);
            stoppables.push(osc1, osc2);
            cleanupNodes.push(osc1, osc2, h2Gain, env);
          }
        }

        cursor += minStepSec + Math.random() * (maxStepSec - minStepSec);
        hitIdx += 1;
      }
    }

    // Layer 2: Wide 100 Hz - 4,200 Hz dry pink-noise curtain
    if (this.pinkNoiseBuffer) {
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = this.pinkNoiseBuffer;
      noiseSrc.loop = true;

      const noiseHp = ctx.createBiquadFilter();
      noiseHp.type = 'highpass';
      noiseHp.frequency.setValueAtTime(100, startTime);
      noiseHp.Q.setValueAtTime(0.7, startTime);

      const noiseLp = ctx.createBiquadFilter();
      noiseLp.type = 'lowpass';
      noiseLp.frequency.setValueAtTime(4200, startTime);
      noiseLp.Q.setValueAtTime(0.7, startTime);

      const noiseGain = ctx.createGain();
      const noiseLevel =
        style === 'soft_noise' ? 0.72 : style === 'heavy_scramble' ? 0.36 : 0.28;
      noiseGain.gain.setValueAtTime(noiseLevel, startTime);

      noiseSrc.connect(noiseHp);
      noiseHp.connect(noiseLp);
      noiseLp.connect(noiseGain);
      noiseGain.connect(busGain);

      const maxOffset = Math.max(0, this.pinkNoiseBuffer.duration - durSec - 0.1);
      const randomOffset = Math.random() * maxOffset;
      noiseSrc.start(startTime, randomOffset, durSec + 0.03);
      stoppables.push(noiseSrc);
      cleanupNodes.push(noiseSrc, noiseHp, noiseLp, noiseGain);
    }

    // Layer 3: Non-tonal microtonal glides (smears residual melodic pitch contour)
    const glideCount =
      style === 'heavy_scramble' ? 4 : style === 'soft_noise' ? 3 : 2;
    for (let i = 0; i < glideCount; i++) {
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'triangle' : 'sawtooth';

      const fStart = generateNonTonalMicrotonalFreq(185, 1180);
      const direction = i % 2 === 0 ? 1 : -1;
      const pct = 0.08 + Math.random() * 0.12;
      const ratio = direction > 0 ? 1 + pct : 1 - pct;
      const fEnd = snapOffGridMicrotonal(
        Math.max(165, Math.min(1420, fStart * ratio))
      );

      osc.frequency.setValueAtTime(fStart, startTime);
      osc.frequency.exponentialRampToValueAtTime(fEnd, endTime);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3600, startTime);
      lp.Q.setValueAtTime(0.9, startTime);

      const gGain = ctx.createGain();
      const totalGlideLevel = style === 'soft_noise' ? 0.16 : 0.11;
      gGain.gain.setValueAtTime(totalGlideLevel / glideCount, startTime);

      osc.connect(lp);
      lp.connect(gGain);
      gGain.connect(busGain);

      osc.start(startTime);
      osc.stop(endTime + 0.025);
      stoppables.push(osc);
      cleanupNodes.push(osc, lp, gGain);
    }

    this.registerVoice(ctx, busGain, stoppables, cleanupNodes, endTime + 0.05);

    return {
      durationMs: actualDurationMs,
      endAudioTime: endTime,
    };
  }

  // =========================================================================
  // 4 MULTI-HARMONIC PURE WEB AUDIO SYNTH PROFILES (ZERO-DOWNLOAD FALLBACK)
  // =========================================================================

  private synthGrandPiano(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    durationSec: number,
    attackSec: number,
    releaseSec: number,
    gainScale: number,
    velocity: number
  ): void {
    const releaseStart = startTime + durationSec;
    const endTime = releaseStart + releaseSec;
    const brightNorm = 0.65 + ((velocity - 40) / 87) * 0.55;

    // True 3-string trichord (-1.4 / 0 / +1.6 cents)
    const strA = ctx.createOscillator();
    const strB = ctx.createOscillator();
    const strC = ctx.createOscillator();
    if (this.pianoWave) {
      strA.setPeriodicWave(this.pianoWave);
      strB.setPeriodicWave(this.pianoWave);
      strC.setPeriodicWave(this.pianoWave);
    } else {
      strA.type = 'triangle';
      strB.type = 'triangle';
      strC.type = 'triangle';
    }
    strA.frequency.setValueAtTime(freq, startTime);
    strA.detune.setValueAtTime(-1.4, startTime);

    strB.frequency.setValueAtTime(freq, startTime);
    strB.detune.setValueAtTime(0, startTime);

    strC.frequency.setValueAtTime(freq, startTime);
    strC.detune.setValueAtTime(1.6, startTime);

    const strAGain = ctx.createGain();
    strAGain.gain.setValueAtTime(0.38, startTime);
    const strBGain = ctx.createGain();
    strBGain.gain.setValueAtTime(0.36, startTime);
    const strCGain = ctx.createGain();
    strCGain.gain.setValueAtTime(0.35, startTime);

    // Subtle stiff-steel inharmonic upper partial stretch: f_n = n * f0 * sqrt(1 + B * n^2)
    const B = 0.00035 * Math.sqrt(Math.max(0.5, freq / 261.63));
    const f4 = 4 * freq * Math.sqrt(1 + 16 * B);
    const f6 = 6 * freq * Math.sqrt(1 + 36 * B);

    const inharm4 = ctx.createOscillator();
    inharm4.type = 'sine';
    inharm4.frequency.setValueAtTime(f4, startTime);
    const inharm4Gain = ctx.createGain();
    inharm4Gain.gain.setValueAtTime(0.085 * brightNorm, startTime);
    inharm4Gain.gain.exponentialRampToValueAtTime(
      0.002,
      startTime + Math.min(0.32, durationSec * 0.5)
    );

    const inharm6 = ctx.createOscillator();
    inharm6.type = 'sine';
    inharm6.frequency.setValueAtTime(f6, startTime);
    const inharm6Gain = ctx.createGain();
    inharm6Gain.gain.setValueAtTime(0.045 * brightNorm, startTime);
    inharm6Gain.gain.exponentialRampToValueAtTime(
      0.001,
      startTime + Math.min(0.2, durationSec * 0.35)
    );

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    const strikeCutoff = Math.min(9500, Math.max(3800, freq * 12.0 * brightNorm));
    const sustainCutoff = Math.min(4800, Math.max(3600, freq * 6.5 * brightNorm));
    lp.frequency.setValueAtTime(strikeCutoff, startTime);
    lp.frequency.exponentialRampToValueAtTime(
      sustainCutoff,
      startTime + Math.min(0.26, durationSec * 0.35)
    );
    lp.frequency.exponentialRampToValueAtTime(Math.max(2900, sustainCutoff * 0.8), endTime);
    lp.Q.setValueAtTime(0.75, startTime);

    const bodyFilter = ctx.createBiquadFilter();
    bodyFilter.type = 'peaking';
    bodyFilter.frequency.setValueAtTime(360, startTime);
    bodyFilter.Q.setValueAtTime(0.9, startTime);
    bodyFilter.gain.setValueAtTime(1.0, startTime);

    const ampEnv = ctx.createGain();
    const peak = 0.46 * gainScale;
    const atk = Math.max(0.004, attackSec);
    ampEnv.gain.setValueAtTime(0.0001, startTime);
    ampEnv.gain.linearRampToValueAtTime(peak, startTime + atk);
    ampEnv.gain.exponentialRampToValueAtTime(
      peak * 0.56,
      startTime + Math.max(atk + 0.04, Math.min(0.16, durationSec * 0.3))
    );
    ampEnv.gain.exponentialRampToValueAtTime(
      peak * 0.28,
      Math.max(startTime + atk + 0.08, releaseStart)
    );
    ampEnv.gain.exponentialRampToValueAtTime(0.0001, endTime);

    strA.connect(strAGain);
    strB.connect(strBGain);
    strC.connect(strCGain);
    inharm4.connect(inharm4Gain);
    inharm6.connect(inharm6Gain);
    strAGain.connect(lp);
    strBGain.connect(lp);
    strCGain.connect(lp);
    inharm4Gain.connect(lp);
    inharm6Gain.connect(lp);
    lp.connect(bodyFilter);
    bodyFilter.connect(ampEnv);
    ampEnv.connect(this.noteBusGain!);

    const stoppables: AudioScheduledSourceNode[] = [strA, strB, strC, inharm4, inharm6];
    const cleanupNodes: AudioNode[] = [
      strA,
      strB,
      strC,
      strAGain,
      strBGain,
      strCGain,
      inharm4,
      inharm4Gain,
      inharm6,
      inharm6Gain,
      lp,
      bodyFilter,
      ampEnv,
    ];

    if (this.whiteNoiseBuffer && attackSec <= 0.025) {
      const thump = ctx.createBufferSource();
      thump.buffer = this.whiteNoiseBuffer;
      const thumpFilter = ctx.createBiquadFilter();
      thumpFilter.type = 'bandpass';
      thumpFilter.frequency.setValueAtTime(
        Math.min(2600, Math.max(550, freq * 2.2)),
        startTime
      );
      thumpFilter.Q.setValueAtTime(1.4, startTime);

      const thumpGain = ctx.createGain();
      thumpGain.gain.setValueAtTime(0.0001, startTime);
      thumpGain.gain.linearRampToValueAtTime(0.11 * gainScale, startTime + 0.003);
      thumpGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.015);

      thump.connect(thumpFilter);
      thumpFilter.connect(thumpGain);
      thumpGain.connect(this.noteBusGain!);
      thump.start(startTime, Math.random() * 0.6, 0.02);

      stoppables.push(thump);
      cleanupNodes.push(thump, thumpFilter, thumpGain);
    }

    const stopAt = endTime + 0.03;
    strA.start(startTime);
    strB.start(startTime);
    strC.start(startTime);
    inharm4.start(startTime);
    inharm6.start(startTime);

    strA.stop(stopAt);
    strB.stop(stopAt);
    strC.stop(stopAt);
    inharm4.stop(stopAt);
    inharm6.stop(stopAt);

    this.registerVoice(ctx, ampEnv, stoppables, cleanupNodes, stopAt + 0.03);
  }

  private synthBowedString(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    durationSec: number,
    attackSec: number,
    releaseSec: number,
    gainScale: number,
    velocity: number
  ): void {
    const releaseStart = startTime + durationSec;
    const endTime = releaseStart + releaseSec;
    const brightNorm = 0.72 + ((velocity - 40) / 87) * 0.45;
    const bowAttack = Math.max(0.025, attackSec + 0.022);

    const sawA = ctx.createOscillator();
    sawA.type = 'sawtooth';
    sawA.frequency.setValueAtTime(freq, startTime);
    sawA.detune.setValueAtTime(-4.2, startTime);

    const sawB = ctx.createOscillator();
    sawB.type = 'sawtooth';
    sawB.frequency.setValueAtTime(freq, startTime);
    sawB.detune.setValueAtTime(4.2, startTime);

    const bodyTri = ctx.createOscillator();
    bodyTri.type = 'triangle';
    bodyTri.frequency.setValueAtTime(freq, startTime);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.35, startTime);

    const vibOsc = ctx.createOscillator();
    vibOsc.type = 'sine';
    vibOsc.frequency.setValueAtTime(5.2, startTime);
    const vibGain = ctx.createGain();
    vibGain.gain.setValueAtTime(0.0001, startTime);
    vibGain.gain.linearRampToValueAtTime(3.2, startTime + 0.28);

    vibOsc.connect(vibGain);
    vibGain.connect(sawA.detune);
    vibGain.connect(sawB.detune);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(2000, freq * 2.4 * brightNorm), startTime);
    lp.frequency.exponentialRampToValueAtTime(
      Math.min(4400, freq * 4.8 * brightNorm),
      startTime + 0.065
    );
    lp.frequency.exponentialRampToValueAtTime(
      Math.min(3100, freq * 3.2 * brightNorm),
      endTime
    );
    lp.Q.setValueAtTime(1.25, startTime);

    const formant = ctx.createBiquadFilter();
    formant.type = 'peaking';
    formant.frequency.setValueAtTime(1150, startTime);
    formant.Q.setValueAtTime(1.4, startTime);
    formant.gain.setValueAtTime(3.2, startTime);

    const ampEnv = ctx.createGain();
    const peak = 0.28 * gainScale;
    ampEnv.gain.setValueAtTime(0.0001, startTime);
    ampEnv.gain.linearRampToValueAtTime(peak, startTime + bowAttack);
    ampEnv.gain.setValueAtTime(
      peak * 0.92,
      Math.max(startTime + bowAttack + 0.02, releaseStart)
    );
    ampEnv.gain.exponentialRampToValueAtTime(0.0001, endTime);

    sawA.connect(lp);
    sawB.connect(lp);
    bodyTri.connect(bodyGain);
    bodyGain.connect(lp);
    lp.connect(formant);
    formant.connect(ampEnv);
    ampEnv.connect(this.noteBusGain!);

    const stopAt = endTime + 0.03;
    sawA.start(startTime);
    sawB.start(startTime);
    bodyTri.start(startTime);
    vibOsc.start(startTime);

    sawA.stop(stopAt);
    sawB.stop(stopAt);
    bodyTri.stop(stopAt);
    vibOsc.stop(stopAt);

    this.registerVoice(
      ctx,
      ampEnv,
      [sawA, sawB, bodyTri, vibOsc],
      [sawA, sawB, bodyTri, bodyGain, vibOsc, vibGain, lp, formant, ampEnv],
      stopAt + 0.03
    );
  }

  private synthWoodwindClarinet(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    durationSec: number,
    attackSec: number,
    releaseSec: number,
    gainScale: number,
    velocity: number
  ): void {
    const releaseStart = startTime + durationSec;
    const endTime = releaseStart + releaseSec;
    const brightNorm = 0.72 + ((velocity - 40) / 87) * 0.42;
    const windAttack = Math.max(0.02, attackSec + 0.018);

    const boreOsc = ctx.createOscillator();
    if (this.clarinetWave) {
      boreOsc.setPeriodicWave(this.clarinetWave);
    } else {
      boreOsc.type = 'square';
    }
    boreOsc.frequency.setValueAtTime(freq, startTime);

    const warmTri = ctx.createOscillator();
    warmTri.type = 'triangle';
    warmTri.frequency.setValueAtTime(freq, startTime);
    const triGain = ctx.createGain();
    triGain.gain.setValueAtTime(0.32, startTime);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(
      Math.min(5600, Math.max(3600, freq * 6.0 * brightNorm)),
      startTime
    );
    lp.Q.setValueAtTime(0.85, startTime);

    const ampEnv = ctx.createGain();
    const peak = 0.36 * gainScale;
    ampEnv.gain.setValueAtTime(0.0001, startTime);
    ampEnv.gain.linearRampToValueAtTime(peak, startTime + windAttack);
    ampEnv.gain.setValueAtTime(
      peak * 0.9,
      Math.max(startTime + windAttack + 0.02, releaseStart)
    );
    ampEnv.gain.exponentialRampToValueAtTime(0.0001, endTime);

    boreOsc.connect(lp);
    warmTri.connect(triGain);
    triGain.connect(lp);
    lp.connect(ampEnv);
    ampEnv.connect(this.noteBusGain!);

    const stoppables: AudioScheduledSourceNode[] = [boreOsc, warmTri];
    const cleanupNodes: AudioNode[] = [boreOsc, warmTri, triGain, lp, ampEnv];

    if (this.whiteNoiseBuffer) {
      const breath = ctx.createBufferSource();
      breath.buffer = this.whiteNoiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(Math.min(3400, freq * 4.2), startTime);
      bp.Q.setValueAtTime(2.5, startTime);
      const bGain = ctx.createGain();
      bGain.gain.setValueAtTime(0.0001, startTime);
      bGain.gain.linearRampToValueAtTime(0.045 * gainScale, startTime + 0.01);
      bGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.048);
      breath.connect(bp);
      bp.connect(bGain);
      bGain.connect(this.noteBusGain!);
      breath.start(startTime, Math.random() * 0.5, 0.055);
      stoppables.push(breath);
      cleanupNodes.push(breath, bp, bGain);
    }

    const stopAt = endTime + 0.03;
    boreOsc.start(startTime);
    warmTri.start(startTime);
    boreOsc.stop(stopAt);
    warmTri.stop(stopAt);

    this.registerVoice(ctx, ampEnv, stoppables, cleanupNodes, stopAt + 0.03);
  }

  private synthPluckedHarpBell(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    durationSec: number,
    attackSec: number,
    releaseSec: number,
    gainScale: number,
    velocity: number
  ): void {
    const releaseStart = startTime + durationSec;
    const endTime = releaseStart + releaseSec;
    const brightNorm = 0.68 + ((velocity - 40) / 87) * 0.5;
    const atk = Math.max(0.004, attackSec);

    const mainOsc = ctx.createOscillator();
    if (this.harpWave) {
      mainOsc.setPeriodicWave(this.harpWave);
    } else {
      mainOsc.type = 'triangle';
    }
    mainOsc.frequency.setValueAtTime(freq, startTime);

    const shimmer2 = ctx.createOscillator();
    shimmer2.type = 'triangle';
    shimmer2.frequency.setValueAtTime(freq * 2, startTime);
    const shimmer2Gain = ctx.createGain();
    shimmer2Gain.gain.setValueAtTime(0.28 * brightNorm, startTime);
    shimmer2Gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.24);

    const shimmer3 = ctx.createOscillator();
    shimmer3.type = 'sine';
    shimmer3.frequency.setValueAtTime(freq * 3, startTime);
    const shimmer3Gain = ctx.createGain();
    shimmer3Gain.gain.setValueAtTime(0.16 * brightNorm, startTime);
    shimmer3Gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.14);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(7600, freq * 9.5 * brightNorm), startTime);
    lp.frequency.exponentialRampToValueAtTime(
      Math.min(2200, freq * 2.1 * brightNorm),
      startTime + 0.18
    );
    lp.frequency.exponentialRampToValueAtTime(Math.max(480, freq * 1.4), endTime);
    lp.Q.setValueAtTime(1.0, startTime);

    const ampEnv = ctx.createGain();
    const peak = 0.44 * gainScale;
    ampEnv.gain.setValueAtTime(0.0001, startTime);
    ampEnv.gain.linearRampToValueAtTime(peak, startTime + atk);
    ampEnv.gain.exponentialRampToValueAtTime(
      peak * 0.32,
      Math.max(startTime + atk + 0.08, releaseStart)
    );
    ampEnv.gain.exponentialRampToValueAtTime(0.0001, endTime);

    mainOsc.connect(lp);
    shimmer2.connect(shimmer2Gain);
    shimmer2Gain.connect(lp);
    shimmer3.connect(shimmer3Gain);
    shimmer3Gain.connect(lp);
    lp.connect(ampEnv);
    ampEnv.connect(this.noteBusGain!);

    const stopAt = endTime + 0.03;
    mainOsc.start(startTime);
    shimmer2.start(startTime);
    shimmer3.start(startTime);

    mainOsc.stop(stopAt);
    shimmer2.stop(stopAt);
    shimmer3.stop(stopAt);

    this.registerVoice(
      ctx,
      ampEnv,
      [mainOsc, shimmer2, shimmer3],
      [mainOsc, shimmer2, shimmer2Gain, shimmer3, shimmer3Gain, lp, ampEnv],
      stopAt + 0.03
    );
  }

  // =========================================================================
  // STEREO ROOM REVERB IMPULSE, HARMONIC TABLES & PAUL KELLET PINK NOISE
  // =========================================================================

  /**
   * Generates a lush stereo concert-hall impulse response (1.50 s) with ~16 ms pre-delay,
   * natural stereo early reflections, and progressive warm high-frequency wooden-hall rolloff.
   */
  private buildStereoRoomImpulse(ctx: AudioContext): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    // Shorter 0.78 s hall tail on mobile cuts ConvolverNode FFT CPU load in half and
    // decays cleanly during Ear-Wipe without needing disruptive mid-session convolver resets.
    const length = Math.floor(sampleRate * (this.isMobile ? 0.78 : 1.45));
    const preDelaySamples = Math.floor(sampleRate * 0.016);
    const buffer = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lp1 = 0;
      let lp2 = 0;

      for (let i = preDelaySamples; i < length; i++) {
        const tailIdx = i - preDelaySamples;
        const tailNorm = tailIdx / Math.max(1, length - preDelaySamples);
        // Smooth attack into diffuse hall tail over first 18 ms after pre-delay
        const onsetRamp = Math.min(1, tailIdx / Math.max(1, sampleRate * 0.018));
        // Natural ~1.5 s exponential concert-hall decay
        const env = onsetRamp * Math.exp(-tailNorm * 4.6) * (1 - tailNorm * 0.12);
        const white = (Math.random() * 2 - 1) * env;
        // Progressive warm HF absorption: bright early body darkening smoothly into tail
        const lpAlpha = 0.28 - tailNorm * 0.18;
        lp1 += lpAlpha * (white - lp1);
        lp2 += (lpAlpha * 0.85) * (lp1 - lp2);
        data[i] = lp2 * 0.72;
      }

      // Stereo concert-hall early reflections (16–52 ms)
      const taps: readonly [number, number][] =
        ch === 0
          ? [
              [0.016, 0.34],
              [0.025, -0.24],
              [0.036, 0.18],
              [0.049, -0.13],
            ]
          : [
              [0.018, 0.32],
              [0.029, 0.22],
              [0.041, -0.17],
              [0.052, 0.12],
            ];
      for (const [sec, amp] of taps) {
        const idx = Math.floor(sec * sampleRate);
        if (idx < length) {
          data[idx] += amp;
        }
      }
    }

    return buffer;
  }

  private buildHarmonicTables(ctx: AudioContext): void {
    const pianoReal = new Float32Array(12);
    const pianoImag = new Float32Array([
      0, 1.0, 0.54, 0.36, 0.21, 0.14, 0.085, 0.045, 0.028, 0.016, 0.01, 0.006,
    ]);
    this.pianoWave = ctx.createPeriodicWave(pianoReal, pianoImag, {
      disableNormalization: false,
    });

    const clarReal = new Float32Array(12);
    const clarImag = new Float32Array([
      0, 1.0, 0.06, 0.62, 0.04, 0.36, 0.02, 0.2, 0.01, 0.11, 0.005, 0.05,
    ]);
    this.clarinetWave = ctx.createPeriodicWave(clarReal, clarImag, {
      disableNormalization: false,
    });

    const harpReal = new Float32Array(12);
    const harpImag = new Float32Array([
      0, 1.0, 0.52, 0.34, 0.24, 0.18, 0.13, 0.09, 0.06, 0.04, 0.025, 0.015,
    ]);
    this.harpWave = ctx.createPeriodicWave(harpReal, harpImag, {
      disableNormalization: false,
    });
  }

  private buildNoiseBuffers(ctx: AudioContext): void {
    const sampleRate = ctx.sampleRate;
    const pinkLength = Math.floor(sampleRate * 4.0);
    const pinkBuf = ctx.createBuffer(1, pinkLength, sampleRate);
    const pinkData = pinkBuf.getChannelData(0);

    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    let maxAbs = 0.0001;

    for (let i = 0; i < 2048; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      b6 = white * 0.115926;
    }

    for (let i = 0; i < pinkLength; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      const sample = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
      b6 = white * 0.115926;
      pinkData[i] = sample;
      const absVal = Math.abs(sample);
      if (absVal > maxAbs) maxAbs = absVal;
    }

    const normFactor = 0.85 / maxAbs;
    for (let i = 0; i < pinkLength; i++) {
      pinkData[i] *= normFactor;
    }
    this.pinkNoiseBuffer = pinkBuf;

    const whiteLen = Math.floor(sampleRate * 1.5);
    const whiteBuf = ctx.createBuffer(1, whiteLen, sampleRate);
    const whiteData = whiteBuf.getChannelData(0);
    for (let i = 0; i < whiteLen; i++) {
      whiteData[i] = Math.random() * 2 - 1;
    }
    this.whiteNoiseBuffer = whiteBuf;
  }

  private registerVoice(
    ctx: AudioContext,
    envelopeGain: GainNode,
    sources: AudioScheduledSourceNode[],
    nodes: AudioNode[],
    cleanupAudioTime: number
  ): ActiveVoice {
    let cleaned = false;
    let cleanupTimer: number | null = null;

    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      if (cleanupTimer !== null) {
        window.clearTimeout(cleanupTimer);
        cleanupTimer = null;
      }
      this.activeVoices.delete(voice);
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          // ignore
        }
      }
    };

    const voice: ActiveVoice = {
      stop: (fadeSec = 0.016) => {
        if (cleaned) return;
        const now = ctx.currentTime;
        try {
          if (typeof envelopeGain.gain.cancelAndHoldAtTime === 'function') {
            envelopeGain.gain.cancelAndHoldAtTime(now);
          } else {
            envelopeGain.gain.cancelScheduledValues(now);
            envelopeGain.gain.setValueAtTime(
              Math.max(0.0001, envelopeGain.gain.value),
              now
            );
          }
          envelopeGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
        } catch {
          // ignore
        }
        for (const src of sources) {
          try {
            src.stop(now + fadeSec + 0.01);
          } catch {
            // ignore
          }
        }
        window.setTimeout(cleanup, Math.ceil((fadeSec + 0.04) * 1000));
      },
    };

    this.activeVoices.add(voice);
    const msUntilCleanup = Math.max(
      80,
      Math.ceil((cleanupAudioTime - ctx.currentTime) * 1000)
    );
    cleanupTimer = window.setTimeout(cleanup, msUntilCleanup);
    return voice;
  }
}

export const dspEngine = new ChromaDspEngine();
