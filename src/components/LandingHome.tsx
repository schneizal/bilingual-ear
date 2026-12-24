import React from 'react';
import {
  ArrowRight,
  AudioLines,
  Mic,
  Sparkles,
  Timer,
  Volume2,
  Zap,
} from 'lucide-react';
import { AppRoute } from '../types/psychophysics';
import { dspEngine } from '../audio/dspEngine';

interface LandingHomeProps {
  totalSessions: number;
  onNavigate: (route: AppRoute) => void;
}

const DEMO_AP_NOTES = [
  { midi: 69, label: 'A4', hz: '440 Hz' },
  { midi: 65, label: 'F4', hz: '349 Hz' },
  { midi: 73, label: 'C#5', hz: '554 Hz' },
] as const;

const TIER_PREVIEW = [
  { tier: 'Tier 1', count: '3 notes', notes: 'F · A · C#' },
  { tier: 'Tier 2', count: '6 notes', notes: '+ G · B · Eb' },
  { tier: 'Tier 3', count: '8 notes', notes: '+ C · F#' },
  { tier: 'Tier 4', count: '10 notes', notes: '+ D · Ab' },
  { tier: 'Tier 5', count: '12 notes', notes: '+ E · Bb' },
] as const;

export const LandingHome: React.FC<LandingHomeProps> = ({
  totalSessions,
  onNavigate,
}) => {
  const [activeDemo, setActiveDemo] = React.useState<
    'none' | 'ap' | 'rp' | 'wipe'
  >('none');
  const [demoNoteIdx, setDemoNoteIdx] = React.useState(0);
  const [demoCaption, setDemoCaption] = React.useState<string>('');
  const timerRef = React.useRef<number | null>(null);

  const clearDemoTimer = React.useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    return () => {
      clearDemoTimer();
      dspEngine.stopAll(0.02);
    };
  }, [clearDemoTimer]);

  const handlePlayApDemo = React.useCallback(async () => {
    clearDemoTimer();
    const note = DEMO_AP_NOTES[demoNoteIdx];
    setDemoNoteIdx((prev) => (prev + 1) % DEMO_AP_NOTES.length);
    setActiveDemo('ap');
    setDemoCaption(`${note.label} · ${note.hz}`);
    await dspEngine.unlockAsync();
    dspEngine.stopAll(0.015);
    dspEngine.playNote(note.midi, 'grand_piano', {
      durationSec: 1.05,
      gainScale: 0.9,
    });
    timerRef.current = window.setTimeout(() => {
      setActiveDemo('none');
      setDemoCaption('');
    }, 2400);
  }, [clearDemoTimer, demoNoteIdx]);

  const handlePlayRpDemo = React.useCallback(async () => {
    clearDemoTimer();
    setActiveDemo('rp');
    setDemoCaption('C4 → G4 · Perfect 5th');
    await dspEngine.unlockAsync();
    dspEngine.stopAll(0.015);
    dspEngine.playInterval(60, 67, 'grand_piano', 'ascending', {
      overlapSustain: true,
      note1DurationSec: 0.65,
      note2DurationSec: 0.95,
      delaySec: 0.52,
    });
    timerRef.current = window.setTimeout(() => {
      setActiveDemo('none');
      setDemoCaption('');
    }, 2600);
  }, [clearDemoTimer]);

  const handlePlayWipeDemo = React.useCallback(async () => {
    clearDemoTimer();
    setActiveDemo('wipe');
    setDemoCaption('Clearing short-term pitch memory…');
    await dspEngine.unlockAsync();
    dspEngine.stopAll(0.015);
    dspEngine.playWorkingMemoryEraser(1450, 'piano_clutter');
    timerRef.current = window.setTimeout(() => {
      setActiveDemo('none');
      setDemoCaption('');
    }, 2200);
  }, [clearDemoTimer]);

  const scrollToSection = React.useCallback((id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  return (
    <div className="mx-auto max-w-5xl px-5 sm:px-8">
      {/* ===================================================================
          HERO — Plain-English Pitch & Instant Entry
         =================================================================== */}
      <section className="pt-14 sm:pt-20 pb-14 sm:pb-20 border-b border-zinc-900/[0.07] dark:border-white/[0.07]">
        <div className="max-w-3xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
            Ear Training Studio · Offline Web App
          </p>

          <h1 className="mt-5 text-4xl sm:text-5xl md:text-[56px] font-semibold tracking-tight leading-[1.06] text-zinc-900 dark:text-[#EDEDEA]">
            Hear every note by name, by distance, and in time.
          </h1>

          <p className="mt-6 text-base sm:text-lg leading-relaxed text-zinc-600 dark:text-zinc-400 max-w-2xl">
            Bilingual Ear is a focused musical ear-training lab designed to
            teach the brain two distinct listening skills — recognizing any
            single note on its own (<span className="text-zinc-900 dark:text-[#EDEDEA] font-medium">Perfect Pitch</span>)
            and hearing the relationships between notes (<span className="text-zinc-900 dark:text-[#EDEDEA] font-medium">Relative Pitch</span>)
            — alongside singing accuracy and rhythm.
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('hub')}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-semibold bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer"
            >
              <span>{totalSessions > 0 ? 'Continue Training' : 'Open Studio'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('concept')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-full text-sm font-medium text-zinc-700 dark:text-zinc-300 bg-zinc-900/[0.045] dark:bg-white/[0.06] hover:bg-zinc-900/[0.08] dark:hover:bg-white/[0.1] transition-colors cursor-pointer"
            >
              How it works
            </button>
          </div>
        </div>

        {/* Quiet architectural key-facts strip */}
        <dl className="mt-14 pt-8 border-t border-zinc-900/[0.06] dark:border-white/[0.06] grid grid-cols-2 sm:grid-cols-4 gap-y-6 gap-x-8">
          <div>
            <dt className="text-xs text-zinc-500 dark:text-zinc-400">
              Training Labs
            </dt>
            <dd className="mt-1 text-xl font-semibold tracking-tight text-zinc-900 dark:text-[#EDEDEA] tabular-nums">
              4 Integrated
            </dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500 dark:text-zinc-400">
              Studio Acoustics
            </dt>
            <dd className="mt-1 text-xl font-semibold tracking-tight text-zinc-900 dark:text-[#EDEDEA] tabular-nums">
              7 Instruments
            </dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500 dark:text-zinc-400">
              Interval Range
            </dt>
            <dd className="mt-1 text-xl font-semibold tracking-tight text-zinc-900 dark:text-[#EDEDEA] tabular-nums">
              25 Intervals
            </dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500 dark:text-zinc-400">
              Access &amp; Privacy
            </dt>
            <dd className="mt-1 text-xl font-semibold tracking-tight text-zinc-900 dark:text-[#EDEDEA]">
              Offline Ready
            </dd>
          </div>
        </dl>
      </section>

      {/* ===================================================================
          SECTION 1 — Why "Bilingual"? (Explained for Complete Beginners)
         =================================================================== */}
      <section
        id="concept"
        className="py-16 sm:py-20 border-b border-zinc-900/[0.07] dark:border-white/[0.07] scroll-mt-16"
      >
        <div className="max-w-2xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
            The Core Idea
          </p>
          <h2 className="mt-3 text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-900 dark:text-[#EDEDEA]">
            Why is it called &ldquo;Bilingual&rdquo; Ear?
          </h2>
          <p className="mt-3 text-sm sm:text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
            Musicians hear sound in two completely different ways — like
            speaking two languages. Most training tools only teach one, or
            accidentally mix them together. Bilingual Ear trains both cleanly.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-10 md:gap-0">
          {/* Absolute Pitch */}
          <div className="md:pr-12 flex flex-col justify-between">
            <div>
              <span className="text-xs font-semibold tabular-nums text-zinc-400 dark:text-zinc-500">
                01
              </span>
              <h3 className="mt-2 text-xl font-semibold tracking-tight text-zinc-900 dark:text-[#EDEDEA]">
                Absolute Pitch{' '}
                <span className="font-normal text-zinc-500 dark:text-zinc-400">
                  (Perfect Pitch)
                </span>
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                Recognizing any single musical note instantly on its own, with
                no starting clue — just like seeing the color{' '}
                <span className="text-zinc-900 dark:text-[#EDEDEA] font-medium">
                  blue
                </span>{' '}
                and knowing it is blue without comparing it to another color.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                You hear one isolated note and name it immediately — faster than
                your brain can calculate.
              </p>
            </div>

            <div className="mt-6 pt-5 border-t border-zinc-900/[0.06] dark:border-white/[0.06] flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void handlePlayApDemo()}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  activeDemo === 'ap'
                    ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214]'
                    : 'bg-zinc-900/[0.05] dark:bg-white/[0.07] text-zinc-800 dark:text-zinc-200 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.12]'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Hear one isolated note</span>
              </button>
              {activeDemo === 'ap' && demoCaption && (
                <span className="text-xs font-medium tabular-nums text-zinc-600 dark:text-zinc-300">
                  {demoCaption}
                </span>
              )}
            </div>
          </div>

          {/* Relative Pitch */}
          <div className="md:pl-12 md:border-l md:border-zinc-900/[0.07] dark:md:border-white/[0.07] pt-10 md:pt-0 border-t md:border-t-0 border-zinc-900/[0.07] dark:border-white/[0.07] flex flex-col justify-between">
            <div>
              <span className="text-xs font-semibold tabular-nums text-zinc-400 dark:text-zinc-500">
                02
              </span>
              <h3 className="mt-2 text-xl font-semibold tracking-tight text-zinc-900 dark:text-[#EDEDEA]">
                Relative Pitch{' '}
                <span className="font-normal text-zinc-500 dark:text-zinc-400">
                  (Intervals &amp; Harmony)
                </span>
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                Hearing the distance between two notes, or the mood of a chord —
                the reason you can recognize{' '}
                <span className="text-zinc-900 dark:text-[#EDEDEA] font-medium">
                  Happy Birthday
                </span>{' '}
                whether a child or a bass singer starts it.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
                Together, both skills make a musician fluent: instant note
                identity plus deep understanding of harmony.
              </p>
            </div>

            <div className="mt-6 pt-5 border-t border-zinc-900/[0.06] dark:border-white/[0.06] flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void handlePlayRpDemo()}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  activeDemo === 'rp'
                    ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214]'
                    : 'bg-zinc-900/[0.05] dark:bg-white/[0.07] text-zinc-800 dark:text-zinc-200 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.12]'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Hear a two-note interval</span>
              </button>
              {activeDemo === 'rp' && demoCaption && (
                <span className="text-xs font-medium tabular-nums text-zinc-600 dark:text-zinc-300">
                  {demoCaption}
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================
          SECTION 2 — The Four Training Labs
         =================================================================== */}
      <section
        id="labs"
        className="py-16 sm:py-20 border-b border-zinc-900/[0.07] dark:border-white/[0.07] scroll-mt-16"
      >
        <div className="max-w-2xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
            Inside The Studio
          </p>
          <h2 className="mt-3 text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-900 dark:text-[#EDEDEA]">
            Four labs covering every dimension of the musical ear.
          </h2>
        </div>

        <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-x-14 gap-y-12">
          {/* Lab 1: Absolute Pitch */}
          <article className="pt-6 border-t border-zinc-900/[0.08] dark:border-white/[0.08]">
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2.5 text-zinc-900 dark:text-[#EDEDEA]">
                <Zap className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
                <h3 className="text-lg font-semibold tracking-tight">
                  Absolute Pitch Lab
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('block2_drill')}
                className="text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                Open →
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Guided note calibration, timed reaction drills, blind verification
              tests, and daily &ldquo;First Note&rdquo; memory checks. Designed
              to build instant note recognition without guessing or comparing.
            </p>
            <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-500">
              5 symmetric tiers · 7 real instruments · anti-cheat memory reset
            </p>
          </article>

          {/* Lab 2: Active Singing */}
          <article className="pt-6 border-t border-zinc-900/[0.08] dark:border-white/[0.08]">
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2.5 text-zinc-900 dark:text-[#EDEDEA]">
                <Mic className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
                <h3 className="text-lg font-semibold tracking-tight">
                  Active Singing Lab
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('ap_singing')}
                className="text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                Open →
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              True mastery means producing a note, not just tapping a label.
              Uses your microphone to measure your voice in real time, down to
              fractions of a semitone, proving you truly hear the pitch inside
              your head.
            </p>
            <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-500">
              Live mic pitch tracker · cent precision · blind recall mode
            </p>
          </article>

          {/* Lab 3: Relative Pitch */}
          <article className="pt-6 border-t border-zinc-900/[0.08] dark:border-white/[0.08]">
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2.5 text-zinc-900 dark:text-[#EDEDEA]">
                <AudioLines className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
                <h3 className="text-lg font-semibold tracking-tight">
                  Relative Pitch Gym
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('rp_intervals')}
                className="text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                Open →
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Complete ear training for musical distance and harmony: all 25
              intervals (from unison up to two full octaves) plus major, minor,
              diminished, and augmented chords in every inversion.
            </p>
            <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-500">
              25 intervals (P1–P15) · chord inversions · ascending, descending &amp; harmonic
            </p>
          </article>

          {/* Lab 4: Rhythm */}
          <article className="pt-6 border-t border-zinc-900/[0.08] dark:border-white/[0.08]">
            <div className="flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2.5 text-zinc-900 dark:text-[#EDEDEA]">
                <Timer className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
                <h3 className="text-lg font-semibold tracking-tight">
                  Comprehensive Rhythm Lab
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('rhythm_tap')}
                className="text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                Open →
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Four timing disciplines in one place: sight-reading musical
              notation, echoing rhythms purely by ear, keeping a steady internal
              pulse across silent bars, and tapping two-handed polyrhythms.
            </p>
            <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-500">
              12 time signatures · 10 rhythmic focuses · 18 two-hand polyrhythms
            </p>
          </article>
        </div>
      </section>

      {/* ===================================================================
          SECTION 3 — What Makes It Different (The Science, Made Simple)
         =================================================================== */}
      <section
        id="method"
        className="py-16 sm:py-20 border-b border-zinc-900/[0.07] dark:border-white/[0.07] scroll-mt-16"
      >
        <div className="max-w-2xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
            The Method
          </p>
          <h2 className="mt-3 text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-900 dark:text-[#EDEDEA]">
            Built around how auditory memory actually works.
          </h2>
          <p className="mt-3 text-sm sm:text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
            Ordinary ear-training apps feel like quizzes, so the brain quietly
            takes shortcuts. Bilingual Ear removes every shortcut.
          </p>
        </div>

        <div className="mt-12 divide-y divide-zinc-900/[0.07] dark:divide-white/[0.07]">
          {/* Pillar 1: Ear-Wipe */}
          <div className="py-8 first:pt-0 grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-8 items-start">
            <div className="md:col-span-4">
              <span className="text-xs font-semibold tabular-nums text-zinc-400 dark:text-zinc-500">
                01
              </span>
              <h3 className="mt-1 text-base sm:text-lg font-semibold tracking-tight text-zinc-900 dark:text-[#EDEDEA]">
                Anti-Cheat Ear Reset (&ldquo;Ear-Wipe&rdquo;)
              </h3>
            </div>
            <div className="md:col-span-8 space-y-4">
              <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                When an app plays Question 1 and then Question 2 right after,
                your brain remembers the first note and measures the jump to the
                second — silently turning a Perfect Pitch drill into Relative
                Pitch. Between every trial, Bilingual Ear plays a brief
                out-of-tune cascade of notes that clears short-term memory so
                every note is heard completely fresh.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void handlePlayWipeDemo()}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                    activeDemo === 'wipe'
                      ? 'bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214]'
                      : 'bg-zinc-900/[0.05] dark:bg-white/[0.07] text-zinc-800 dark:text-zinc-200 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.12]'
                  }`}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Hear Ear-Wipe</span>
                </button>
                {activeDemo === 'wipe' && demoCaption && (
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    {demoCaption}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Pillar 2: Symmetric 5-Tier Ladder */}
          <div className="py-8 grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-8 items-start">
            <div className="md:col-span-4">
              <span className="text-xs font-semibold tabular-nums text-zinc-400 dark:text-zinc-500">
                02
              </span>
              <h3 className="mt-1 text-base sm:text-lg font-semibold tracking-tight text-zinc-900 dark:text-[#EDEDEA]">
                Symmetric 5-Tier Progression
              </h3>
            </div>
            <div className="md:col-span-8 space-y-4">
              <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                Starting with white piano keys (C, D, E) creates a lifelong bias
                where sharp and flat notes feel harder. Bilingual Ear starts
                with three evenly spaced notes across the octave and unlocks the
                next tier only after three consecutive days of verified blind
                accuracy.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-1">
                {TIER_PREVIEW.map((item) => (
                  <div
                    key={item.tier}
                    className="pt-2.5 border-t border-zinc-900/[0.1] dark:border-white/[0.1]"
                  >
                    <div className="text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
                      {item.tier} · {item.count}
                    </div>
                    <div className="mt-1 text-xs font-semibold text-zinc-900 dark:text-[#EDEDEA] tabular-nums">
                      {item.notes}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Pillar 3: Multi-Instrument Acoustics */}
          <div className="py-8 grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-8 items-start">
            <div className="md:col-span-4">
              <span className="text-xs font-semibold tabular-nums text-zinc-400 dark:text-zinc-500">
                03
              </span>
              <h3 className="mt-1 text-base sm:text-lg font-semibold tracking-tight text-zinc-900 dark:text-[#EDEDEA]">
                Real Studio Instruments
              </h3>
            </div>
            <div className="md:col-span-8">
              <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                If you only train on one piano, your ear memorizes the piano&rsquo;s
                sound rather than the pitch itself. Bilingual Ear mixes studio
                recordings of Grand Piano, Violin, Cello, Clarinet, Flute, Harp,
                and Classical Guitar across low, middle, and high octaves — and
                runs offline on mobile without audio stutter.
              </p>
            </div>
          </div>

          {/* Pillar 4: Built-in AI Lab Coach */}
          <div className="py-8 last:pb-0 grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-8 items-start">
            <div className="md:col-span-4">
              <span className="text-xs font-semibold tabular-nums text-zinc-400 dark:text-zinc-500">
                04
              </span>
              <h3 className="mt-1 text-base sm:text-lg font-semibold tracking-tight text-zinc-900 dark:text-[#EDEDEA]">
                Built-In AI Lab Coach
              </h3>
            </div>
            <div className="md:col-span-8 space-y-3">
              <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                Every tap, reaction speed, confusion pair, singing error, and
                rhythm slip is tracked automatically. Ask the built-in AI Coach
                what is holding you back — it reads your full training history,
                explains patterns clearly, and proposes custom setting
                adjustments that you review and approve in one click.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('ai_coach')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-900 dark:text-[#EDEDEA] hover:opacity-75 transition-opacity cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Open AI Coach →</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================
          SECTION 4 — What a 10-Minute Daily Session Looks Like
         =================================================================== */}
      <section className="py-16 sm:py-20 border-b border-zinc-900/[0.07] dark:border-white/[0.07]">
        <div className="max-w-2xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500 dark:text-zinc-400">
            Daily Workflow
          </p>
          <h2 className="mt-3 text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-900 dark:text-[#EDEDEA]">
            Ten focused minutes a day.
          </h2>
        </div>

        <ol className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <li className="pt-4 border-t border-zinc-900/[0.1] dark:border-white/[0.1]">
            <span className="text-xs font-semibold tabular-nums text-zinc-400 dark:text-zinc-500">
              Step 01
            </span>
            <h3 className="mt-1.5 text-base font-semibold text-zinc-900 dark:text-[#EDEDEA]">
              Calibrate
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Listen calmly to your active notes across instruments to refresh
              each note&rsquo;s distinct character.
            </p>
          </li>

          <li className="pt-4 border-t border-zinc-900/[0.1] dark:border-white/[0.1]">
            <span className="text-xs font-semibold tabular-nums text-zinc-400 dark:text-zinc-500">
              Step 02
            </span>
            <h3 className="mt-1.5 text-base font-semibold text-zinc-900 dark:text-[#EDEDEA]">
              Timed Drill
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Answer on the circular pitch wheel under a strict speed limit so
              responses become automatic reflex.
            </p>
          </li>

          <li className="pt-4 border-t border-zinc-900/[0.1] dark:border-white/[0.1]">
            <span className="text-xs font-semibold tabular-nums text-zinc-400 dark:text-zinc-500">
              Step 03
            </span>
            <h3 className="mt-1.5 text-base font-semibold text-zinc-900 dark:text-[#EDEDEA]">
              Ear Reset
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Take a short auditory washout break to clear working memory before
              testing true long-term recall.
            </p>
          </li>

          <li className="pt-4 border-t border-zinc-900/[0.1] dark:border-white/[0.1]">
            <span className="text-xs font-semibold tabular-nums text-zinc-400 dark:text-zinc-500">
              Step 04
            </span>
            <h3 className="mt-1.5 text-base font-semibold text-zinc-900 dark:text-[#EDEDEA]">
              Blind Verification
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Test with hints turned off and scores logged automatically — pass
              three days in a row to unlock new notes.
            </p>
          </li>
        </ol>
      </section>

      {/* ===================================================================
          CLOSING BAND & FOOTER
         =================================================================== */}
      <section className="py-16 sm:py-20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-8">
          <div className="max-w-xl">
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-900 dark:text-[#EDEDEA]">
              Ready to step inside the studio?
            </h2>
            <p className="mt-3 text-sm sm:text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
              Starts instantly in your browser with no sign-up required. Works
              offline as an installable app, with optional cloud sync across
              devices.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('hub')}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-semibold bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 active:scale-[0.99] transition-all cursor-pointer"
            >
              <span>Open Studio</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('telemetry')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-full text-sm font-medium text-zinc-700 dark:text-zinc-300 bg-zinc-900/[0.045] dark:bg-white/[0.06] hover:bg-zinc-900/[0.08] dark:hover:bg-white/[0.1] transition-colors cursor-pointer"
            >
              View Stats
            </button>
          </div>
        </div>

        <footer className="mt-16 pt-6 border-t border-zinc-900/[0.07] dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-4 text-xs text-zinc-500 dark:text-zinc-400">
          <span>Bilingual Ear · Absolute Pitch, Relative Pitch, Singing &amp; Rhythm</span>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => onNavigate('hub')}
              className="hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              Studio
            </button>
            <button
              type="button"
              onClick={() => onNavigate('ai_coach')}
              className="hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              AI Coach
            </button>
            <button
              type="button"
              onClick={() => onNavigate('protocol')}
              className="hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              Sound Test
            </button>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              Settings
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
};
