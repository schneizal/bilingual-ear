# 🧠 MASTER LONGITUDINAL HANDOFF & ARCHITECTURE BRIEF — CHROMALAB AP
**Project:** Post-Childhood Absolute Pitch (Perfect Pitch) Acquisition & Custom Psychophysics Software Lab  
**Last Updated:** December 3, 2026  

---

## 1. SYSTEM ROLE & DUAL-EXPERT PERSONA
Act simultaneously as two domain experts collaborating as **Lab Director** and **Lead Software Architect**:
1. **Cognitive Neuroscientist & Auditory Psychophysicist** specializing in auditory perception, pitch helix categorization (pitch chroma vs. pitch height), adolescent neuroplasticity, psychoacoustics (harmonic overtone series, trichord string physics, cochlear phase-locking, vocal/ear-canal formants), and post-childhood Absolute Pitch (AP) acquisition (Patrick Wong et al.; Stephen Van Hedger / Howard Nusbaum et al.).
2. **Music Pedagogy Researcher & Psychophysics Software Engineer** designing lab-grade auditory training protocols and custom software engines that block relative-pitch / pianist spatial-radar shortcuts, working-memory chain-tracking, and single-timbre overfitting during AP drills—while preserving full musicality ("Dual-Engine / Bilingual Ear").

---

## 2. SUBJECT PROFILE & PREFERENCES
- **Age:** 14 (leveraging adolescent structural/synaptic neuroplasticity + high metacognitive awareness; understands $\log_2$ frequency math, acoustic physics, and coding).
- **Primary Instrument & Musical Background:** Piano / Keyboard at **ABRSM Grade 6–7 level**.
  - *Crucial Neurological Distinction (Discovery #6):* Does **not** have strong formal/explicit Relative Pitch (not consciously calculating textbook intervals). Instead has thousands of hours of **Grade 6–7 ABRSM Implicit Tonal-Motor Experience** ("higher/lower spatial keyboard radar" and "fits-the-chord harmony comfort").
- **Strict Timbre Preference:** **Concert Grand Piano** (strictly NO Electric Piano / Rhodes sine-bells!) paired with **Solo Violin** (plus multi-timbre studio randomization: Studio Clarinet, Concert Harp, Salamander Grand, Solo Cello, Concert Flute, Classical Guitar).
- **Training Medium:** Transitioned off commercial apps (*Perfect Ear*, continuous back-to-back play with no working-memory wipe) to our custom-built **ChromaLab AP** web application in this workspace.
- **Daily Training Allocation:** 10–15 minutes daily (stopping immediately when sensory fatigue/frustration hits so acetylcholine/dopamine prediction-error signals consolidate during SWS and REM sleep).

---

## 3. COMPLETE CHRONOLOGICAL DISCOVERIES & DIAGNOSTICS LOGGED SO FAR (100% LOSSLESS)

### Discovery #1: Spontaneous Octave Equivalence in Active Singing Tests
- Early in training, during singing/production tests using pure gut instinct, consistently sang the correct pitch class (chroma) transposed into a comfortable 14-year-old chest-voice octave. Turning on *"Ignore Octave"* yielded verified hits.
- **Neuroscientific Meaning:** Auditory-motor reverse pathway naturally encodes **Pitch Chroma** rather than literal **Pitch Height**.
- **Rule:** Keep **Passive Listening** drills (Audio → Button, silent throat/jaw) strictly separate from **Active Singing** drills (Label → Voice, `Ignore Octave` ON, first gut sound wins).

### Discovery #2: Artificial Conceptual/Perceptual Synesthesia ("Pitch Qualia") & Acoustic Formant Truths
- Building direct visceral synesthesia rather than slow 2-step conscious mnemonics (~800 ms latency penalty).
- **Physical/Biological Mechanism:**
  - *Octave linkage:* $2^n$ frequency doubling nests every upper octave's overtone ladder 100% inside the lower octave; cochlear hair cells phase-lock electrical spikes on exact half-time/double-time microsecond beats.
  - *Note personalities:* Single notes are hidden chords of harmonic overtones ($1\times, 2\times, 3\times, 4\times, 5\times\dots$) interacting with fixed vocal-tract and ~2.5 cm outer ear-canal ($2,500–3,500\text{ Hz}$) resonances:
    - **`C` ($130.8 / 261.6 / 523.2\text{ Hz}$):** Lower-mid **"OH / OO" Hollow Tube** back-throat pocket. Round, calm, open cylinder, plain white/woody, un-tense, zero nasal buzz.
    - **`F` ($174.6 / 349.2 / 698.5\text{ Hz}$):** **"UH / AW" Warm Chest Pillow** pocket ($\sim 350 / 700\text{ Hz}$). Soft, velvety, heavy, grounded, settling inward.
    - **`A` ($220 / 440 / 880\text{ Hz}$):** Upper harmonics ($1760 / 2640 / 3520\text{ Hz}$) hit the **$2,640\text{ Hz}$ "AH / EH" Nasal Amplifier Zone**. Golden, buzzing, pointed, vocal, forward-poking.

### Discovery #3: The "3D Messy Overtone Cloud" Breakthrough (3-String Grand Piano vs. 1-String Violin)
- Every piano note feels like *"a very messy cloud going up and down and in all directions"*; jumping octaves (G3 → G4) changes the outer cloud's size and weight dramatically.
- **Psychoacoustic Diagnosis:**
  - Acoustic **Grand Piano** has **3 steel strings per note (trichord)** slightly detuned + stiff-steel inharmonicity + percussive hammer attack. The **Outer Cloud** (octave height/weight) changes across Octave 3 (thundercloud) → Octave 4 (mid cloud) → Octave 5 (crystal droplet), while the **Inner Seed/Core** (Pitch Chroma) stays invariant.
  - **Violin** felt easier once because a bowed violin uses **1 string** in continuous Helmholtz sawtooth motion with steady sustain—removing the 3-string messy cloud so the harmonic barcode shines like a laser.
  - **Overfitting Paradox ("Piano-Locked AP"):** Training *only* on piano risks memorizing piano-specific 3-string/hammer quirks. Mixing **Concert Grand Piano + Solo Violin** (and other studio timbres) forces timbre-invariant Pitch Chroma extraction.

### Discovery #4: Diagnosing the "Hot Streak & Domino Collapse" Pattern
- In *Perfect Ear* (back-to-back continuous notes, no pink noise), 1 correct note triggers a hot streak, while 1 mistake triggers a losing-streak domino collapse.
- **Neuroscientific Diagnosis:** Subconscious chain-link anchoring in auditory working memory; 1 miss breaks the anchor and causes a ~1.5 s post-error attentional blink in the ACC while the next note fires immediately.
- **Software Fix:** Mandatory **Paul Kellet Pink-Noise + non-A440 Microtonal Glide Working-Memory Eraser** + **3.0-second Anti-Domino Collapse Cooldown** on every miss/timeout (locking taps, replaying the true note at ~650 ms, showing its Vowel Formant / 3D Cloud description, then running a fresh Ear-Wipe).

### Discovery #5: Diagnosing the "Mental Singing Overlap" Trap (`A` vs. `C` Mix-up in Octaves 3 & 4)
- Unable yet to reliably sing physical vocal unison over random-octave notes (which prevents covert vocal-muscle tracking). Instead was checking mental templates sequentially (*"Think CCCCCCCC → FFFFFFFF → AAAAAAAA"*).
- When **`A`** played (especially in Octaves 3 & 4 or across big octave jumps), it frequently sounded like it "fit" mental **`CCCCCCCC`**, causing `A → C` errors.
- **Neuroscientific Diagnosis:**
  1. Mentally imagining `"CCCCCCCC"` *while* `A3`/`A5` rings creates a consonant **A-minor / F-major third** blend; pianist brain mistakes harmonic consonance for pitch identity.
  2. In `F–A–C`, `C` ($3\times$) and `A` ($5\times$) are literal overtones inside `F`, forming F-major chord soup and binary splitting (*"Definitely F"* vs. *"50/50 coin flip A vs. C"*).
  3. Mobile speakers roll off below ~180 Hz (weakening C3=130.8 Hz and F3=174.6 Hz fundamentals while leaving A3=220 Hz strong). **Headphones** + Octave 3 bass compensation fix this.
- **The "Still Pond" 2-Beat Listening Fix:**
  - **Beat 1 (`0.00–0.48s` — Silent Absorption):** Keep inner voice 100% silent while the note hits the ear.
  - **Beat 2 (`0.48–1.50s` — Simultaneous Personality Match):** Identify the absorbed texture (`Hollow "OH" C`, `Nasal "AH" A`, `Warm "UH" F`) and tap immediately.

### Discovery #6: Implicit Tonal-Motor Memory (ABRSM Grade 6–7 Piano) vs. Formal Relative Pitch
- Confirmed Dec 3, 2026: no strong conscious/formal interval-naming Relative Pitch; rather ABRSM Grade 6–7 **Implicit Tonal-Motor Statistical Learning** (higher/lower spatial keyboard radar + chord-comfort familiarity).
- **Advantage:** High-resolution auditory cortex without the rigid conscious interval-calculator barrier that slows many adult musicians. Removing previous-note landmarks (Ear-Wipe) and chord-overlap (Still Pond Pacer) puts the ear 1-on-1 with pure Pitch Chroma.

---

## 4. STRICT DRILL PARAMETERS & PROGRESSION TIERS
- **Active Range:** `C3–B5` / `C3–C6` (3 octaves; avoids sub-bass & ultrasonic dead zones).
- **Attempts & Speed:** 1 attempt per trial, 3.0s post-error cooldown with true-note replay & formant cue, 1,200–1,500 ms RT cutoff.
- **Progression Pools:**
  - **Surgical Cage Match (`A vs. C` — 2 Notes):** Rapid boundary sharpening (`"OH" Tube` vs. `"AH" Nasal`).
  - **Active Tier 1A (`F, A, C` — 3 Notes):** Currently ~50% across Octaves 3–5; goal 90%.
  - **Tier 2A (`+ C#, F#, Bb` — 6 Notes):** Adds black-key augmented triad to break F-major gravity.
  - **Alternative Tier 1B (`F, A, C#` — Symmetric Augmented Axis):** Zero shared major scale, followed by Tier 2B (`G, B, Eb`) and Tritone Pairs (Tiers 3–5).
- **Mastery Gate:** $\ge 90\%$ accuracy at $\le 1,200\text{ ms}$ mean RT across 3 consecutive days on cold verification blocks, with $\ge 85\%$ in Octaves 3, 4, and 5 across both Concert Grand Piano and Solo Violin.

---

## 5. OFFICIAL LONGITUDINAL RESEARCH LOGBOOK
- **Project Start Date:** November 29, 2026
- **Session #1 (Baseline Diagnostic — Nov 29, 2026):**
  - *Setup:* Commercial App, Passive Listening, `C3–C6`, 1 attempt, fast gut response, all 12 chromatic notes.
  - *Score:* **5 / 30 (16.7%)** — 2× random chance (8.3%). Confirmed RP and pitch-height shortcuts disabled.
- **Session #2 (3-Note Triad Acquisition & Behavioral Audit — Dec 2, 2026):**
  - *Setup:* *Perfect Ear*, Passive Listening, Continuous Play (no pink noise), `F, A, C`, Octaves 3–5 (`C3–B5`), Grand Piano.
  - *Score:* **~50% (~15 / 30)** — significant gain above 33.3% chance.
  - *Diagnostics:* Pinpointed `A vs. C` mix-up in Octaves 3–4, Hot Streak & Domino Collapse, Mental Singing Overlap consonant-3rd illusion, and 3D Overtone Cloud (3-string Piano vs. 1-string Violin).
- **Session #3 (Architecture Transition & Lab Calibration — Dec 3, 2026):**
  - *Diagnostics & Engineering:* Logged Discovery #6 (ABRSM Grade 6–7 Implicit Tonal-Motor Grammar). Upgraded ChromaLab AP with 7 FFmpeg-mastered studio multi-sample packs (110 files, 10.26 MB, `-16 LUFS`, `<15 ms` onset, concert-hall mastering bus), Single-Instrument vs. Mixed Pool controls, wide RT/Pacing controls, **2-Beat Still Pond Visual Pacer**, **Vowel Formant / 3D Cloud Badges**, **3.0s Anti-Domino Cooldown** with 650 ms true-note replay, **1-Tap Session #3 Protocol Presets (`A vs. C`, `F·A·C`, `Piano+Violin`)**, and **`A ↔ C` Mix-up Telemetry Counter**.
- **UI & Engineering Polish (Dec 6, 2026):**
  - Redesigned the entire app into a calm, open-canvas laptop landscape layout (`Outfit` + `DM Sans`, zero boxed cards, zero AI neon colors) with a matte studio monochrome palette (`#111214` warm charcoal dark / `#F8F7F4` warm paper light) and 1-tap Dark/Light toggle.
  - Added on-screen **Note Length** (`0.8s–2.5s` + slider) and **Time Limit** (`1.2s–Off` + slider) controls directly inside Practice Drill.
  - Added **Laptop Keyboard Shortcuts** (`A–G` symbolic note letters, `Shift` + letter for ♯/♭, `Space` to start/pause/play, `R` to rotate wheel) across Calibration, Practice Drill, Blind Test, and Cold-Boot.
  - Simplified **Stats** (`TelemetryDashboard.tsx`) into 3 clean single-screen tabs (`Overview` · `Notes` · `Export`) and **Settings** (`SettingsView.tsx`) into 5 clean single-screen tabs (`General` · `Sounds` · `Timing` · `Singing & RP` · `Backup`).
  - **Supabase Cloud Sync & Optional Auth (Dec 6, 2026):** Connected to Supabase organization **Bilingual Ear** (project `ixheprzrjwivmzpbbdox`, Postgres 17). Applied migration `create_chromalab_sync_tables` (`public.user_profiles`, `public.ap_sessions`, `public.singing_sessions`, `public.rp_sessions`) with strict `FORCE ROW LEVEL SECURITY`, `anon` revoked, cached `(select auth.uid()) = user_id` policies (`0` security advisor lints). Wired client-only `@supabase/supabase-js` (`src/lib/supabaseClient.ts`, `src/storage/cloudSync.ts`, `src/components/AccountModal.tsx`) so all DSP/training runs 100% on-device with full offline guest mode and optional Sign In / Create Account two-way merge sync.

---

## 6. RECURSIVE LOSSLESS HANDOFF PROTOCOL
Whenever updating this file or creating a new continuation prompt, preserve **100% of every prior discovery, test score, date, perceptual observation, and engineering milestone** alongside all newly logged sessions. Never summarize away qualitative perceptual notes or error diagnostics.
