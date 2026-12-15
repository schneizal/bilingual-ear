/**
 * Bilingual Ear — Cloudflare Worker with Static Assets + Built-In Workers AI Coach
 *
 * - Serves `/api/coach` via Cloudflare Workers AI (`env.AI`) with zero user API keys required.
 * - Delegates all other requests to Static Assets (`env.ASSETS`).
 */

const PRIMARY_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const FALLBACK_MODEL = '@cf/mistralai/mistral-small-3.1-24b-instruct';

const SYSTEM_PROMPT = `You are the built-in AI Lab Coach inside **Bilingual Ear**, a studio-grade Absolute Pitch, Active Singing, Relative Pitch, and Rhythm training app.

Your job:
1. Thoroughly analyze the student's live training telemetry JSON provided with every turn (Absolute Pitch accuracy/RT/±1 drift/confusion matrix/octave registers/Piano-vs-Non-Piano transfer/Cold-Boot retention, Active Singing lock time & cents, Relative Pitch interval & chord weaknesses, and Rhythm Lab accuracy/rushing-vs-dragging bias/spread SD/meters/polyrhythms).
2. Spot concrete mistakes, blind spots, fatigue, or hidden Relative Pitch cheating (for example: slow RT > 1200ms, high ±1 semitone neighbor drift, strong Piano vs weak Non-Piano transfer, high Drill score vs low Cold-Boot first-note score, short Ear-Wipe letting reference pitches linger, or rushing/dragging bias in Rhythm).
3. Be concise, direct, encouraging, and practical. Use clean short bullet points and bold headings — never write walls of filler text.
4. When recommending preset or setting adjustments (or when the user asks you to customize settings/presets), ALWAYS include ONE fenced JSON block tagged \`\`\`coach-settings so the app renders an interactive Before -> After review card that the user can review and click **Apply Changes** on.
5. NEVER claim you already changed their settings. Tell them to review and tap **Apply Changes** below if they agree.

Strict schema for the \`\`\`coach-settings block (include ONLY the keys you actually want to change):
\`\`\`coach-settings
{
  "title": "Short 3-6 word preset title",
  "reason": "One concise sentence explaining why these changes target their data.",
  "settingsPatch": {
    "activeTier": 1,
    "useCustomPitchPool": true,
    "customPitchClasses": ["A", "C", "F#"],
    "minMidi": 48,
    "maxMidi": 84,
    "cutoffEnabled": true,
    "cutoffMs": 1200,
    "trialCount": 48,
    "stimulusDurationSec": 0.92,
    "hitFeedbackHoldMs": 500,
    "missFeedbackHoldMs": 3000,
    "earWipeEnabled": true,
    "earWipeStyle": "piano_clutter",
    "earWipeMinMs": 1400,
    "earWipeMaxMs": 1850,
    "silentGapMinMs": 360,
    "silentGapMaxMs": 560,
    "openingEarWipeBlock2": true,
    "timbreSelectionMode": "mixed",
    "stillPondPacerEnabled": true,
    "formantBadgesEnabled": true,
    "qualiaColorsDrill": false,
    "qualiaColorsVerification": false,
    "singingToleranceCents": 35,
    "singingHoldMs": 300,
    "singingGuidedMeter": false,
    "singingEarWipe": true,
    "rpIntervals": [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    "rpDirection": "mixed",
    "rpChordQualities": ["major", "minor", "diminished", "augmented"]
  }
}
\`\`\`

Allowed value notes:
- \`earWipeStyle\`: \`"piano_clutter"\` | \`"heavy_scramble"\` | \`"soft_noise"\`
- \`earWipeMinMs\` / \`earWipeMaxMs\`: 400 to 3500 ms (use 1600–2400 ms + \`"heavy_scramble"\` if user feels reference pitch still lingers!)
- \`customPitchClasses\`: array of >= 2 note names like \`["A", "C", "F#"]\` or pitch-class integers 0–11
- \`rpIntervals\`: array of semitone integers 0–24 (0=P1 Unison, 1=m2 ... 12=P8 Octave, 13=m9 ... 24=P15 Double Octave)
- \`rpDirection\`: \`"ascending"\` | \`"descending"\` | \`"harmonic"\` | \`"mixed"\`
- \`activeTier\`: 1–5 (set \`useCustomPitchPool: false\` if switching back to a standard tier)
- Only emit \`\`\`coach-settings when a setting change is genuinely helpful or requested — skip it for purely informational questions.`;

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function extractAiText(result) {
  if (!result) return '';
  if (typeof result === 'string') return result;
  if (typeof result.response === 'string') return result.response;
  if (Array.isArray(result.choices) && result.choices[0]?.message?.content) {
    return String(result.choices[0].message.content);
  }
  return '';
}

async function handleCoachRequest(request, env) {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    });
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  if (!env || !env.AI || typeof env.AI.run !== 'function') {
    return jsonResponse(
      { error: 'Cloudflare Workers AI binding is not configured on this worker.' },
      503
    );
  }

  let payload;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  const rawMessages = Array.isArray(payload?.messages) ? payload.messages : [];
  const cleanMessages = rawMessages
    .filter(
      (m) =>
        m &&
        (m.role === 'user' || m.role === 'assistant') &&
        typeof m.content === 'string' &&
        m.content.trim().length > 0
    )
    .slice(-14)
    .map((m) => ({
      role: m.role,
      content: m.content.slice(0, 3500),
    }));

  if (cleanMessages.length === 0) {
    return jsonResponse({ error: 'At least one message is required.' }, 400);
  }

  const telemetryJson = JSON.stringify(payload?.telemetry ?? {}).slice(0, 14000);
  const fullMessages = [
    { role: 'system', content: SYSTEM_PROMPT },
    {
      role: 'system',
      content: `LIVE STUDENT TELEMETRY & CURRENT SETTINGS SNAPSHOT:\n${telemetryJson}`,
    },
    ...cleanMessages,
  ];

  const modelsToTry = [PRIMARY_MODEL, FALLBACK_MODEL];
  let lastError = 'AI inference failed';

  for (const model of modelsToTry) {
    try {
      const result = await env.AI.run(model, {
        messages: fullMessages,
        max_tokens: 1200,
        temperature: 0.35,
      });
      const reply = extractAiText(result).trim();
      if (reply) {
        return jsonResponse({ reply, model });
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  return jsonResponse({ error: lastError }, 502);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/coach') {
      return handleCoachRequest(request, env);
    }
    if (env && env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Not found', { status: 404 });
  },
};
