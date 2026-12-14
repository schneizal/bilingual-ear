# Bilingual Ear

A studio-grade **Absolute Pitch**, **Active Singing**, **Relative Pitch**, and **Rhythm Training** web application (offline-ready PWA) built with React, TypeScript, Tailwind CSS, and pure Web Audio DSP.

**Live App:** https://app.bilingual-ear.workers.dev

## Features

- **Absolute Pitch Training**
  - 5-tier symmetric anti-white-key progression (`F / A / C#` through all 12 pitch classes) + custom pitch pools
  - Stratified `(pitch class, octave register, timbre)` trial scheduling, Working-Memory Eraser (Ear-Wipe), Still Pond pacer, and Cold-Boot daily retention checks
  - Multi-instrument studio acoustic sound packs (`Grand Piano`, `Violin`, `Clarinet`, `Harp`, `Cello`, `Flute`, `Classical Guitar`) plus custom sound-pack import
- **Active Singing Lab**
  - Real-time microphone pitch detection (`YIN` / autocorrelation) with cents tolerance, hold-time verification, and optional blind mode
- **Relative Pitch Gym**
  - **All 25 Intervals (`P1` Unison through `P15` Double Octave)** — Simple (`P1–P8`), Compound (`m9–P15`), Diatonic, Major/Minor, and custom pools across Ascending, Descending, Harmonic, and Mixed playback
  - **Triad & Inversion Trainer** — Major, Minor, Diminished, and Augmented triads across Root, 1st, and 2nd inversions (arpeggiated or blocked)
- **Comprehensive Rhythm Lab**
  - **Tap Rhythm (Sight-Reading)** & **Echo Rhythm (By Ear)** with custom SVG percussion notation, 5 progressive levels, 10 rhythmic-interval focus drills (`Whole/Half/Quarter`, `Eighths`, `Dotted & Ties`, `Syncopation`, `16ths`, `Triplets`, `Quintuplets`, `Sextuplets`, `32nd Bursts`), and 12 time signatures (`4/4` through `7/4`, `2/2`, `9/8`, `12/8`, `5/8`, `7/8`)
  - **Pulse & Gap (Internal Clock)** with 13 click subdivisions (`Whole` through `7-let`, `2 & 4`, `& Upbeat`, `Dotted 8th`, `Swing`), configurable beats/bar (`2–7`), silent gaps up to `8` bars, and re-entry accuracy tracking
  - **Polyrhythm Trainer** with 18 directional cross-rhythms (`3:2`, `4:3`, `5:2`, `5:3`, `5:4`, `6:5`, `7:2`, `7:3`, `7:4` + hand swap) and dual-hand tap pads (`F` / `J`)
- **Offline PWA & Optional Cloud Sync**
  - Works 100% offline in guest mode via `localStorage`, IndexedDB, and Service Worker caching
  - Optional Supabase Auth + Row-Level Security cloud sync across devices

## Run Locally

### Prerequisites
- Node.js 20+

### Setup
```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

### Optional Cloud Sync (Supabase)
Copy `.env.example` to `.env.local` and add your public Supabase project URL and publishable key:
```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_KEY_HERE
```
Database schema & RLS policies live in [`supabase/schema.sql`](./supabase/schema.sql).

## Build & Type-Check

```bash
npm run lint
npm run build
```
