/**
 * ChromaLab AP / Bilingual Ear — Precision Rhythm Lab Audio Engine
 *
 * Pure Web Audio API acoustic percussion synthesizer & sub-millisecond output clock.
 * - Zero external downloads, < 2 ms transient attack, zero clicks, zero AudioNode leaks.
 * - Distinct timbral families for Metronome, Echo/Tap Clave, Polyrhythm Right/Left,
 *   and tactile Tap Feedback.
 */

import { dspEngine } from './dspEngine';

interface ActivePercussionVoice {
  stop: (fadeSec?: number) => void;
}

class RhythmAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private activeVoices: Set<ActivePercussionVoice> = new Set();
  private volume = 0.85;
  private unlocked = false;

  // =========================================================================
  // AUDIO CONTEXT, COMPRESSOR & HARDWARE UNLOCK
  // =========================================================================

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      // Share the single master AudioContext with dspEngine so mobile OS mixers
      // never fight over two concurrent Web Audio hardware streams.
      this.ctx = dspEngine.getAudioContext();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(16, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(3.5, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.002, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.12, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);

      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      this.buildNoiseBuffer(this.ctx);
    }
    return this.ctx;
  }

  private buildNoiseBuffer(ctx: AudioContext): void {
    const length = Math.floor(ctx.sampleRate * 0.5);
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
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
      // Retry on next user gesture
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
        // Proceed gracefully if resume is rejected outside gesture
      }
    }
    this.playSilentUnlockBuffer(ctx);
    return ctx;
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0.1, Math.min(1.0, v));
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      if (typeof this.masterGain.gain.cancelAndHoldAtTime === 'function') {
        this.masterGain.gain.cancelAndHoldAtTime(now);
      } else {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      }
      this.masterGain.gain.linearRampToValueAtTime(this.volume, now + 0.015);
    }
  }

  // =========================================================================
  // PRECISION AUDIO CLOCK (SUB-MILLISECOND OUTPUT SYNC)
  // =========================================================================

  public nowAudioTime(): number {
    const ctx = this.ensureContext();
    return ctx.currentTime;
  }

  public audioTimeToPerfMs(audioTime: number): number {
    const ctx = this.ensureContext();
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
          return ts.performanceTime + (audioTime - ts.contextTime) * 1000;
        }
      } catch {
        // Fallback below
      }
    }

    const baseLatency = ctx.baseLatency ?? 0;
    const outputLatency =
      (ctx as AudioContext & { outputLatency?: number }).outputLatency ?? 0;
    const deltaSec = audioTime - ctx.currentTime + baseLatency + outputLatency;
    return nowPerf + deltaSec * 1000;
  }

  // =========================================================================
  // ACOUSTIC PERCUSSION VOICES
  // =========================================================================

  /**
   * Metronome click:
   * - Downbeat: crisp resonant woodblock (~1240 Hz + 2480 Hz woody bandpass, 35 ms decay)
   * - Regular beat: clean warm woodblock (~860 Hz, 28 ms decay)
   * - Subdivision tick: subtle crisp rim/tick (~1680 Hz, 16 ms decay, softer gain)
   */
  public playMetronomeClick(
    time: number,
    isDownbeat: boolean,
    isSubdivision = false
  ): void {
    const ctx = this.ensureContext();
    if (!this.masterGain) return;

    const t = Math.max(ctx.currentTime, time);

    if (isSubdivision) {
      this.triggerWoodHit(ctx, t, {
        freqHz: 1680,
        harmonicHz: 3360,
        harmonicRatio: 0.2,
        decaySec: 0.016,
        peakGain: 0.2,
        noiseCenterHz: 3200,
        noiseGain: 0.08,
        noiseDecaySec: 0.008,
      });
      return;
    }

    if (isDownbeat) {
      this.triggerWoodHit(ctx, t, {
        freqHz: 1240,
        harmonicHz: 2480,
        harmonicRatio: 0.35,
        decaySec: 0.035,
        peakGain: 0.56,
        noiseCenterHz: 2480,
        noiseGain: 0.18,
        noiseDecaySec: 0.012,
      });
      return;
    }

    this.triggerWoodHit(ctx, t, {
      freqHz: 860,
      harmonicHz: 1720,
      harmonicRatio: 0.22,
      decaySec: 0.028,
      peakGain: 0.4,
      noiseCenterHz: 1850,
      noiseGain: 0.11,
      noiseDecaySec: 0.01,
    });
  }

  /**
   * Echo & Tap pattern voice:
   * Focused warm clave / studio rimshot (~1020 Hz + short woody click transient),
   * timbrally distinct from the metronome.
   */
  public playPatternHit(time: number, accent = false): void {
    const ctx = this.ensureContext();
    if (!this.masterGain) return;

    const t = Math.max(ctx.currentTime, time);
    this.triggerWoodHit(ctx, t, {
      freqHz: accent ? 1045 : 1015,
      harmonicHz: accent ? 2090 : 2030,
      harmonicRatio: accent ? 0.34 : 0.26,
      decaySec: accent ? 0.052 : 0.042,
      peakGain: accent ? 0.64 : 0.48,
      noiseCenterHz: accent ? 2900 : 2500,
      noiseGain: accent ? 0.22 : 0.14,
      noiseDecaySec: 0.011,
    });
  }

  /**
   * Polyrhythm two-hand voices:
   * - Right hand ('right'): bright crisp clave (~1140 Hz, accented on beat 1)
   * - Left hand ('left'): warm resonant wood tom (~310 Hz -> 235 Hz pitch body, accented on beat 1)
   */
  public playPolyVoice(
    time: number,
    hand: 'right' | 'left',
    isBeat1 = false
  ): void {
    const ctx = this.ensureContext();
    if (!this.masterGain) return;

    const t = Math.max(ctx.currentTime, time);

    if (hand === 'right') {
      this.triggerWoodHit(ctx, t, {
        freqHz: isBeat1 ? 1160 : 1135,
        harmonicHz: isBeat1 ? 2320 : 2270,
        harmonicRatio: 0.32,
        decaySec: isBeat1 ? 0.048 : 0.038,
        peakGain: isBeat1 ? 0.6 : 0.45,
        noiseCenterHz: 2700,
        noiseGain: isBeat1 ? 0.18 : 0.12,
        noiseDecaySec: 0.01,
        pan: 0.28,
      });
      return;
    }

    // Left hand: warm resonant wood tom (~310 Hz -> 235 Hz)
    const decaySec = isBeat1 ? 0.105 : 0.088;
    const peakGain = isBeat1 ? 0.64 : 0.48;
    const endTime = t + decaySec + 0.01;

    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = 'sine';
    bodyOsc.frequency.setValueAtTime(310, t);
    bodyOsc.frequency.exponentialRampToValueAtTime(235, t + 0.034);

    const overtoneOsc = ctx.createOscillator();
    overtoneOsc.type = 'triangle';
    overtoneOsc.frequency.setValueAtTime(465, t);
    overtoneOsc.frequency.exponentialRampToValueAtTime(355, t + 0.028);

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.18, t);
    overtoneGain.gain.exponentialRampToValueAtTime(0.001, t + 0.032);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(peakGain, t + 0.0018);
    env.gain.exponentialRampToValueAtTime(0.0001, endTime);

    const dest = this.createOptionalPanner(ctx, env, -0.28);
    dest.connect(this.masterGain);

    bodyOsc.connect(env);
    overtoneOsc.connect(overtoneGain);
    overtoneGain.connect(env);

    const stoppables: AudioScheduledSourceNode[] = [bodyOsc, overtoneOsc];
    const nodes: AudioNode[] = [bodyOsc, overtoneOsc, overtoneGain, env];
    if (dest !== env) nodes.push(dest);

    if (this.noiseBuffer) {
      const mallet = ctx.createBufferSource();
      mallet.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(920, t);
      bp.Q.setValueAtTime(1.6, t);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, t);
      nGain.gain.linearRampToValueAtTime(isBeat1 ? 0.14 : 0.09, t + 0.001);
      nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.014);

      mallet.connect(bp);
      bp.connect(nGain);
      nGain.connect(dest);
      mallet.start(t, Math.random() * 0.3, 0.018);
      stoppables.push(mallet);
      nodes.push(mallet, bp, nGain);
    }

    const stopAt = endTime + 0.02;
    bodyOsc.start(t);
    overtoneOsc.start(t);
    bodyOsc.stop(stopAt);
    overtoneOsc.stop(stopAt);

    this.registerVoice(ctx, env, stoppables, nodes, stopAt + 0.03);
  }

  /**
   * Immediate ultra-low-latency muted tactile wood tap on user pad/key hit.
   */
  public playTapFeedback(hand: 'single' | 'right' | 'left' = 'single'): void {
    const ctx = this.unlock();
    if (!this.masterGain) return;

    const t = ctx.currentTime + 0.002;
    if (hand === 'right') {
      this.triggerWoodHit(ctx, t, {
        freqHz: 920,
        harmonicHz: 1840,
        harmonicRatio: 0.18,
        decaySec: 0.02,
        peakGain: 0.24,
        noiseCenterHz: 2100,
        noiseGain: 0.07,
        noiseDecaySec: 0.008,
        pan: 0.25,
      });
    } else if (hand === 'left') {
      this.triggerWoodHit(ctx, t, {
        freqHz: 420,
        harmonicHz: 840,
        harmonicRatio: 0.16,
        decaySec: 0.026,
        peakGain: 0.26,
        noiseCenterHz: 1100,
        noiseGain: 0.06,
        noiseDecaySec: 0.009,
        pan: -0.25,
      });
    } else {
      this.triggerWoodHit(ctx, t, {
        freqHz: 720,
        harmonicHz: 1440,
        harmonicRatio: 0.16,
        decaySec: 0.022,
        peakGain: 0.24,
        noiseCenterHz: 1650,
        noiseGain: 0.065,
        noiseDecaySec: 0.008,
      });
    }
  }

  /**
   * Cleanly mutes and stops all active or future scheduled percussion voices.
   */
  public stopAll(fadeSec = 0.006): void {
    for (const voice of Array.from(this.activeVoices)) {
      voice.stop(fadeSec);
    }
    this.activeVoices.clear();
  }

  // =========================================================================
  // INTERNAL SYNTHESIS & VOICE LIFECYCLE HELPERS
  // =========================================================================

  private createOptionalPanner(
    ctx: AudioContext,
    source: AudioNode,
    pan: number | undefined
  ): AudioNode {
    if (
      pan !== undefined &&
      Math.abs(pan) > 0.01 &&
      typeof ctx.createStereoPanner === 'function'
    ) {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), ctx.currentTime);
      source.connect(panner);
      return panner;
    }
    return source;
  }

  private triggerWoodHit(
    ctx: AudioContext,
    t: number,
    spec: {
      freqHz: number;
      harmonicHz: number;
      harmonicRatio: number;
      decaySec: number;
      peakGain: number;
      noiseCenterHz: number;
      noiseGain: number;
      noiseDecaySec: number;
      pan?: number;
    }
  ): void {
    if (!this.masterGain) return;
    const endTime = t + spec.decaySec + 0.008;

    const mainOsc = ctx.createOscillator();
    mainOsc.type = 'sine';
    mainOsc.frequency.setValueAtTime(spec.freqHz, t);

    const harmOsc = ctx.createOscillator();
    harmOsc.type = 'triangle';
    harmOsc.frequency.setValueAtTime(spec.harmonicHz, t);

    const harmGain = ctx.createGain();
    harmGain.gain.setValueAtTime(spec.harmonicRatio, t);
    harmGain.gain.exponentialRampToValueAtTime(0.001, t + spec.decaySec * 0.65);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(spec.peakGain, t + 0.0015);
    env.gain.exponentialRampToValueAtTime(0.0001, endTime);

    const dest = this.createOptionalPanner(ctx, env, spec.pan);
    dest.connect(this.masterGain);

    mainOsc.connect(env);
    harmOsc.connect(harmGain);
    harmGain.connect(env);

    const stoppables: AudioScheduledSourceNode[] = [mainOsc, harmOsc];
    const nodes: AudioNode[] = [mainOsc, harmOsc, harmGain, env];
    if (dest !== env) nodes.push(dest);

    if (this.noiseBuffer && spec.noiseGain > 0) {
      const clickSrc = ctx.createBufferSource();
      clickSrc.buffer = this.noiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(spec.noiseCenterHz, t);
      bp.Q.setValueAtTime(2.0, t);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, t);
      nGain.gain.linearRampToValueAtTime(spec.noiseGain, t + 0.001);
      nGain.gain.exponentialRampToValueAtTime(0.0001, t + spec.noiseDecaySec);

      clickSrc.connect(bp);
      bp.connect(nGain);
      nGain.connect(dest);
      clickSrc.start(t, Math.random() * 0.3, spec.noiseDecaySec + 0.006);

      stoppables.push(clickSrc);
      nodes.push(clickSrc, bp, nGain);
    }

    const stopAt = endTime + 0.015;
    mainOsc.start(t);
    harmOsc.start(t);
    mainOsc.stop(stopAt);
    harmOsc.stop(stopAt);

    this.registerVoice(ctx, env, stoppables, nodes, stopAt + 0.025);
  }

  private registerVoice(
    ctx: AudioContext,
    envelopeGain: GainNode,
    sources: AudioScheduledSourceNode[],
    nodes: AudioNode[],
    cleanupAudioTime: number
  ): void {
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

    const voice: ActivePercussionVoice = {
      stop: (fadeSec = 0.006) => {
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
            src.stop(now + fadeSec + 0.006);
          } catch {
            // ignore
          }
        }
        window.setTimeout(cleanup, Math.ceil((fadeSec + 0.03) * 1000));
      },
    };

    this.activeVoices.add(voice);
    const msUntilCleanup = Math.max(
      60,
      Math.ceil((cleanupAudioTime - ctx.currentTime) * 1000)
    );
    cleanupTimer = window.setTimeout(cleanup, msUntilCleanup);
  }
}

export const rhythmAudio = new RhythmAudioEngine();
