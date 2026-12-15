ChromaLab AP — Bundled Sound Packs Guide
=========================================

You can bundle your own default acoustic or studio sample packs directly inside
this app before publishing in AI Studio:

1. Create a folder for your pack inside `public/soundpacks/`:
   Example: `public/soundpacks/steinway_d/`

2. Drop one or more `.mp3`, `.wav`, or `.ogg` note samples into that folder:
   Example:
     public/soundpacks/steinway_d/C3.mp3
     public/soundpacks/steinway_d/F#3.mp3
     public/soundpacks/steinway_d/C4.mp3
     public/soundpacks/steinway_d/F#4.mp3
     public/soundpacks/steinway_d/C5.mp3
     public/soundpacks/steinway_d/C6.mp3

   (You can supply anywhere from 1 single sample up to a full chromatic set.
   ChromaLab's multi-sample Web Audio engine automatically picks the nearest
   root sample and pitch-shifts with exact 12-TET A4=440 Hz math.)

3. Register the pack inside `public/soundpacks/manifest.json`:

   [
     {
       "id": "steinway_d",
       "name": "Steinway Model D",
       "isPianoLike": true,
       "description": "Custom studio concert grand samples.",
       "samples": {
         "48": "C3.mp3",
         "54": "F#3.mp3",
         "60": "C4.mp3",
         "66": "F#4.mp3",
         "72": "C5.mp3",
         "84": "C6.mp3"
       }
     }
   ]

   - `id`: Unique alphanumeric/underscore identifier (must match folder name).
   - `name`: Display name shown in Settings, DSP Audition, and Telemetry.
   - `isPianoLike`: `true` for pianos/keyboards, `false` for non-piano voices
     (used by Block 4 Mastery Gate and Morning Cold-Boot non-piano enforcement).
   - `samples`: Map of MIDI note numbers (e.g. "48" = C3, "60" = C4, "69" = A4,
     "84" = C6) or note names (e.g. "C4", "F#3") to filenames inside the folder.
