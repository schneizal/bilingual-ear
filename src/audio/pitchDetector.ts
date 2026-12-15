import { PitchClass } from '../types/psychophysics';

export interface PitchDetectionFrame {
  hasSignal: boolean;
  rms: number;
  rmsDb: number;
  frequencyHz: number | null;
  clarity: number;
  midiFloat: number | null;
  nearestMidi: number | null;
  pitchClass: PitchClass | null;
  octave: number | null;
  /** Signed cents error relative to nearest equal-tempered semitone (-50..+50) */
  centsError: number | null;
}

const EMPTY_FRAME: PitchDetectionFrame = {
  hasSignal: false,
  rms: 0,
  rmsDb: -90,
  frequencyHz: null,
  clarity: 0,
  midiFloat: null,
  nearestMidi: null,
  pitchClass: null,
  octave: null,
  centsError: null,
};

/**
 * Dedicated Real-Time Web Audio Microphone Pitch Detector.
 * Uses the YIN fundamental frequency estimator (cumulative mean normalized
 * difference function + parabolic interpolation) for sub-cent vocal pitch tracking.
 */
export class VocalPitchDetector {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private highpass: BiquadFilterNode | null = null;
  private lowpass: BiquadFilterNode | null = null;
  private analyser: AnalyserNode | null = null;
  private timeBuffer: Float32Array<ArrayBuffer> | null = null;
  private yinBuffer: Float32Array | null = null;
  private running = false;

  public async start(): Promise<void> {
    if (this.running) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Microphone capture is not supported in this browser.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx({ latencyHint: 'interactive' });
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const source = ctx.createMediaStreamSource(stream);

    // Band-limit strictly to human singing fundamental range (~65 Hz to ~1,300 Hz)
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(65, ctx.currentTime);
    hp.Q.setValueAtTime(0.7, ctx.currentTime);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400, ctx.currentTime);
    lp.Q.setValueAtTime(0.7, ctx.currentTime);

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 4096;
    analyser.smoothingTimeConstant = 0;

    source.connect(hp);
    hp.connect(lp);
    lp.connect(analyser);

    this.ctx = ctx;
    this.stream = stream;
    this.sourceNode = source;
    this.highpass = hp;
    this.lowpass = lp;
    this.analyser = analyser;
    this.timeBuffer = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
    this.yinBuffer = new Float32Array(analyser.fftSize / 2);
    this.running = true;
  }

  public isRunning(): boolean {
    return this.running;
  }

  public stop(): void {
    this.running = false;
    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // ignore
      }
      this.sourceNode = null;
    }
    if (this.highpass) {
      try {
        this.highpass.disconnect();
      } catch {
        // ignore
      }
      this.highpass = null;
    }
    if (this.lowpass) {
      try {
        this.lowpass.disconnect();
      } catch {
        // ignore
      }
      this.lowpass = null;
    }
    if (this.analyser) {
      try {
        this.analyser.disconnect();
      } catch {
        // ignore
      }
      this.analyser = null;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.timeBuffer = null;
    this.yinBuffer = null;
  }

  /**
   * Computes a single real-time vocal pitch frame via YIN algorithm.
   */
  public detect(): PitchDetectionFrame {
    if (!this.running || !this.analyser || !this.timeBuffer || !this.yinBuffer || !this.ctx) {
      return EMPTY_FRAME;
    }

    this.analyser.getFloatTimeDomainData(this.timeBuffer);
    const buf = this.timeBuffer;
    const sampleRate = this.ctx.sampleRate;

    // 1. Compute RMS energy & silence gate
    let sumSq = 0;
    for (let i = 0; i < buf.length; i++) {
      sumSq += buf[i] * buf[i];
    }
    const rms = Math.sqrt(sumSq / buf.length);
    const rmsDb = rms > 0 ? 20 * Math.log10(rms) : -90;

    if (rms < 0.011) {
      return {
        ...EMPTY_FRAME,
        rms,
        rmsDb,
      };
    }

    // 2. YIN difference function over vocal period bounds (72 Hz .. 1150 Hz)
    const halfLen = this.yinBuffer.length;
    const minTau = Math.max(2, Math.floor(sampleRate / 1150));
    const maxTau = Math.min(halfLen - 2, Math.ceil(sampleRate / 72));
    const yin = this.yinBuffer;

    yin[0] = 1;
    let runningSum = 0;

    for (let tau = 1; tau <= maxTau; tau++) {
      let diffSum = 0;
      for (let i = 0; i < halfLen; i++) {
        const delta = buf[i] - buf[i + tau];
        diffSum += delta * delta;
      }
      runningSum += diffSum;
      yin[tau] = runningSum > 0 ? (diffSum * tau) / runningSum : 1;
    }

    // 3. Absolute threshold search (YIN threshold = 0.16 for clean vocal detection)
    const threshold = 0.16;
    let tauEstimate = -1;
    for (let tau = minTau; tau <= maxTau; tau++) {
      if (yin[tau] < threshold) {
        while (tau + 1 <= maxTau && yin[tau + 1] < yin[tau]) {
          tau += 1;
        }
        tauEstimate = tau;
        break;
      }
    }

    if (tauEstimate === -1) {
      return {
        ...EMPTY_FRAME,
        hasSignal: true,
        rms,
        rmsDb,
      };
    }

    // 4. Parabolic interpolation around local minimum for sub-cent precision
    let betterTau = tauEstimate;
    if (tauEstimate > 1 && tauEstimate < maxTau) {
      const s0 = yin[tauEstimate - 1];
      const s1 = yin[tauEstimate];
      const s2 = yin[tauEstimate + 1];
      const denom = 2 * s1 - s2 - s0;
      if (Math.abs(denom) > 1e-6) {
        betterTau = tauEstimate + (s2 - s0) / (2 * denom);
      }
    }

    const frequencyHz = sampleRate / betterTau;
    const clarity = Math.max(0, Math.min(1, 1 - yin[tauEstimate]));

    if (!Number.isFinite(frequencyHz) || frequencyHz < 70 || frequencyHz > 1180) {
      return {
        ...EMPTY_FRAME,
        hasSignal: true,
        rms,
        rmsDb,
      };
    }

    const midiFloat = 69 + 12 * Math.log2(frequencyHz / 440);
    const nearestMidi = Math.round(midiFloat);
    const centsError = Math.round((midiFloat - nearestMidi) * 100);
    const pitchClass = (((nearestMidi % 12) + 12) % 12) as PitchClass;
    const octave = Math.floor(nearestMidi / 12) - 1;

    return {
      hasSignal: true,
      rms,
      rmsDb,
      frequencyHz,
      clarity,
      midiFloat,
      nearestMidi,
      pitchClass,
      octave,
      centsError,
    };
  }
}

/**
 * Computes signed circular cents distance from targetPitchClass to a detected midiFloat
 * when Ignore Octave (Chroma Match) is enabled: returns range [-600, +600] cents.
 */
export function getChromaCentsError(
  targetPitchClass: PitchClass,
  detectedMidiFloat: number
): number {
  const detectedPcFloat = ((detectedMidiFloat % 12) + 12) % 12;
  let diffSemitones = detectedPcFloat - targetPitchClass;
  if (diffSemitones > 6) diffSemitones -= 12;
  if (diffSemitones < -6) diffSemitones += 12;
  return Math.round(diffSemitones * 100);
}
