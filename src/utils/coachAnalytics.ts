import {
  ALL_PITCH_CLASSES,
  CoachSettingsProposal,
  INTERVAL_DEFINITIONS,
  LabSettings,
  LabStoreData,
  OCTAVE_BUCKET_LABELS,
  OctaveBucket,
  PitchClass,
} from '../types/psychophysics';
import {
  aggregateTrialMetrics,
  computeDailyTrainingMinutes,
  evaluateTierMastery,
  getActivePitchClasses,
  getLocalDateString,
  getPitchName,
  getTierDefinition,
  midiToNoteLabel,
} from './psychophysics';
import { buildPrescriptionDiffs, sanitizeSettingsPatch } from './dataBridge';

export interface CoachTelemetrySnapshot {
  generatedAtIso: string;
  localDate: string;
  todayActiveMinutes: number;
  currentSettings: Record<string, unknown>;
  absolutePitch: Record<string, unknown>;
  singing: Record<string, unknown>;
  relativePitch: Record<string, unknown>;
  rhythm: Record<string, unknown>;
}

/**
 * Builds a complete, token-efficient diagnostic summary across ALL 4 training labs
 * (Absolute Pitch, Active Singing, Relative Pitch, Rhythm Lab) plus active settings.
 */
export function buildCoachTelemetrySnapshot(
  store: LabStoreData
): CoachTelemetrySnapshot {
  const { settings, sessions, singingSessions, rpSessions, rhythmSessions } = store;
  const conv = settings.enharmonicConvention;
  const today = getLocalDateString();
  const activePcs = getActivePitchClasses(settings);
  const tierDef = getTierDefinition(settings.activeTier);
  const mastery = evaluateTierMastery(sessions, settings.activeTier);

  // 1. Absolute Pitch (all non-cold-boot sessions + active tier + recent 5 sessions)
  const drillAndVerSessions = sessions.filter((s) => s.mode !== 'cold_boot');
  const coldBootSessions = sessions.filter((s) => s.mode === 'cold_boot');
  const activeTierSessions = drillAndVerSessions.filter(
    (s) => s.tier === settings.activeTier
  );
  const allApTrials = drillAndVerSessions.flatMap((s) => s.trials);
  const tierTrials = activeTierSessions.flatMap((s) => s.trials);
  const metrics = aggregateTrialMetrics(
    tierTrials.length > 0 ? tierTrials : allApTrials,
    conv
  );
  const overallMetrics = aggregateTrialMetrics(allApTrials, conv);

  // Top confusion pairs from 12x12 matrix
  const confusions: Array<{ target: string; guessed: string; count: number }> = [];
  for (const tPc of ALL_PITCH_CLASSES) {
    for (const gPc of ALL_PITCH_CLASSES) {
      if (tPc === gPc) continue;
      const count = metrics.confusionMatrix[tPc]?.[gPc] ?? 0;
      if (count > 0) {
        confusions.push({
          target: getPitchName(tPc, conv),
          guessed: getPitchName(gPc, conv),
          count,
        });
      }
    }
  }
  confusions.sort((a, b) => b.count - a.count);

  const perNoteStats = metrics.byPitchClass
    .filter((n) => n.total > 0)
    .sort((a, b) => a.accuracyPct - b.accuracyPct)
    .map((n) => ({
      note: n.label,
      total: n.total,
      accuracyPct: Math.round(n.accuracyPct * 10) / 10,
      meanRtMs: n.meanRtMs,
      timeouts: n.timeouts,
      driftCount: n.plusMinusOneDriftCount,
    }));

  const recentApSessions = drillAndVerSessions.slice(-6).map((s) => {
    const m = aggregateTrialMetrics(s.trials, conv);
    return {
      date: s.localDate,
      mode: s.mode,
      tier: s.tier,
      isCustomPool: Boolean(s.isCustomPool),
      trials: m.totalTrials,
      trueApHitRatePct: Math.round(m.trueApHitRatePct * 10) / 10,
      meanRtMs: m.meanRtMs,
      driftShareOfMissesPct: Math.round(m.driftShareOfMissesPct),
      earWipeEnabled: s.earWipeEnabled ?? true,
    };
  });

  const coldBootTrials = coldBootSessions.flatMap((s) => s.trials);
  const coldBootMetrics = aggregateTrialMetrics(coldBootTrials, conv);

  const octaveSummary = (['oct3', 'oct4', 'oct5_6'] as OctaveBucket[]).map((b) => ({
    register: OCTAVE_BUCKET_LABELS[b],
    total: metrics.byOctave[b].total,
    accuracyPct: Math.round(metrics.byOctave[b].accuracyPct * 10) / 10,
    meanRtMs: metrics.byOctave[b].meanRtMs,
  }));

  const timbreSummary = Object.values(metrics.byTimbre)
    .filter((b) => b.total > 0)
    .map((b) => ({
      timbre: b.label,
      total: b.total,
      accuracyPct: Math.round(b.accuracyPct * 10) / 10,
      meanRtMs: b.meanRtMs,
    }));

  // 2. Active Singing
  const singingTrials = singingSessions.flatMap((s) => s.trials);
  const singingHits = singingTrials.filter((t) => t.outcome === 'hit');
  const singingCents = singingHits
    .map((t) => t.centsError)
    .filter((c): c is number => c !== null);
  const singingLocks = singingHits
    .map((t) => t.timeToLockMs)
    .filter((l): l is number => l !== null);
  const singingByNote = new Map<PitchClass, { hits: number; total: number }>();
  for (const t of singingTrials) {
    const cur = singingByNote.get(t.targetPitchClass) ?? { hits: 0, total: 0 };
    cur.total += 1;
    if (t.outcome === 'hit') cur.hits += 1;
    singingByNote.set(t.targetPitchClass, cur);
  }
  const weakestSungNotes = Array.from(singingByNote.entries())
    .map(([pc, v]) => ({
      note: getPitchName(pc, conv),
      hits: v.hits,
      total: v.total,
      accuracyPct: Math.round((v.hits / v.total) * 100),
    }))
    .sort((a, b) => a.accuracyPct - b.accuracyPct)
    .slice(0, 6);

  // 3. Relative Pitch
  const rpTrials = rpSessions.flatMap((s) => s.trials);
  const rpIntervalTrials = rpTrials.filter((t) => t.exercise === 'intervals');
  const rpChordTrials = rpTrials.filter((t) => t.exercise === 'chords');

  const aggregateRpLabels = (list: typeof rpTrials) => {
    const map = new Map<string, { correct: number; total: number }>();
    for (const t of list) {
      const cur = map.get(t.targetLabel) ?? { correct: 0, total: 0 };
      cur.total += 1;
      if (t.correct) cur.correct += 1;
      map.set(t.targetLabel, cur);
    }
    return Array.from(map.entries())
      .map(([label, v]) => ({
        label,
        correct: v.correct,
        total: v.total,
        accuracyPct: Math.round((v.correct / v.total) * 100),
      }))
      .sort((a, b) => a.accuracyPct - b.accuracyPct);
  };

  // 4. Rhythm Lab
  const rhythmByMode: Record<
    string,
    { sessions: number; avgAccuracyPct: number; avgAbsErrMs: number | null; avgBiasMs: number | null }
  > = {};
  for (const m of ['rhythm_tap', 'rhythm_echo', 'rhythm_pulse', 'rhythm_poly']) {
    const subset = rhythmSessions.filter((s) => s.mode === m);
    if (subset.length === 0) continue;
    const errs = subset
      .map((s) => s.meanAbsErrorMs)
      .filter((v): v is number => v !== null);
    const biases = subset
      .map((s) => s.meanSignedBiasMs)
      .filter((v): v is number => v !== null);
    rhythmByMode[m] = {
      sessions: subset.length,
      avgAccuracyPct:
        Math.round(
          (subset.reduce((acc, s) => acc + s.accuracyPct, 0) / subset.length) * 10
        ) / 10,
      avgAbsErrMs:
        errs.length > 0
          ? Math.round(errs.reduce((a, b) => a + b, 0) / errs.length)
          : null,
      avgBiasMs:
        biases.length > 0
          ? Math.round(biases.reduce((a, b) => a + b, 0) / biases.length)
          : null,
    };
  }

  const recentRhythm = rhythmSessions.slice(-6).map((s) => ({
    date: s.localDate,
    mode: s.mode,
    level: s.level,
    meter: s.timeSignature,
    bpm: s.bpm,
    accuracyPct: s.accuracyPct,
    meanAbsErrorMs: s.meanAbsErrorMs,
    meanSignedBiasMs: s.meanSignedBiasMs,
    spreadSdMs: s.spreadSdMs,
    detail: s.detail,
  }));

  return {
    generatedAtIso: new Date().toISOString(),
    localDate: today,
    todayActiveMinutes: computeDailyTrainingMinutes(sessions, singingSessions, today),
    currentSettings: {
      activeTier: settings.activeTier,
      activeTierName: `${tierDef.name}: ${tierDef.subtitle}`,
      useCustomPitchPool: settings.useCustomPitchPool,
      activePitchNames: activePcs.map((pc) => getPitchName(pc, conv)),
      customPitchClasses: settings.customPitchClasses,
      pitchRange: `${midiToNoteLabel(settings.minMidi, conv)} (${settings.minMidi}) – ${midiToNoteLabel(settings.maxMidi, conv)} (${settings.maxMidi})`,
      cutoffEnabled: settings.cutoffEnabled,
      cutoffMs: settings.cutoffMs,
      trialCount: settings.trialCount,
      stimulusDurationSec: settings.stimulusDurationSec,
      missFeedbackHoldMs: settings.missFeedbackHoldMs,
      earWipeEnabled: settings.earWipeEnabled,
      earWipeStyle: settings.earWipeStyle,
      earWipeMinMs: settings.earWipeMinMs,
      earWipeMaxMs: settings.earWipeMaxMs,
      silentGapMinMs: settings.silentGapMinMs,
      silentGapMaxMs: settings.silentGapMaxMs,
      openingEarWipeBlock2: settings.openingEarWipeBlock2,
      timbreSelectionMode: settings.timbreSelectionMode,
      enabledTimbres: settings.enabledTimbres,
      stillPondPacerEnabled: settings.stillPondPacerEnabled,
      formantBadgesEnabled: settings.formantBadgesEnabled,
      qualiaColorsDrill: settings.qualiaColorsDrill,
      qualiaColorsVerification: settings.qualiaColorsVerification,
      singingToleranceCents: settings.singingToleranceCents,
      singingHoldMs: settings.singingHoldMs,
      singingGuidedMeter: settings.singingGuidedMeter,
      singingEarWipe: settings.singingEarWipe,
      rpIntervalsCount: settings.rpIntervals.length,
      rpIntervalsLabels: settings.rpIntervals.map(
        (s) =>
          INTERVAL_DEFINITIONS.find((d) => d.semitones === s)?.shortLabel ?? String(s)
      ),
      rpDirection: settings.rpDirection,
      rpChordQualities: settings.rpChordQualities,
    },
    absolutePitch: {
      totalDrillAndVerificationSessions: drillAndVerSessions.length,
      totalTrialsAllTiers: overallMetrics.totalTrials,
      activeTierScopeTrials: metrics.totalTrials,
      trueApHitRatePct: Math.round(metrics.trueApHitRatePct * 10) / 10,
      overallAccuracyPct: Math.round(metrics.overallAccuracyPct * 10) / 10,
      meanRtMs: metrics.meanRtMs,
      medianRtMs: metrics.medianRtMs,
      timeoutCount: metrics.timeouts,
      plusMinusOneDriftCount: metrics.plusMinusOneDriftCount,
      driftShareOfMissesPct: Math.round(metrics.driftShareOfMissesPct),
      extremeOctaveAccuracyPct:
        metrics.extremeOctaveAccuracyPct !== null
          ? Math.round(metrics.extremeOctaveAccuracyPct * 10) / 10
          : null,
      nonPianoAccuracyPct:
        metrics.nonPianoAccuracyPct !== null
          ? Math.round(metrics.nonPianoAccuracyPct * 10) / 10
          : null,
      acMixupTotal: metrics.acMixup.total,
      masteryConsecutiveDays: `${mastery.currentConsecutiveDays}/3`,
      masteryUnlocked: mastery.unlockedByMastery,
      latestMasteryCriteria: mastery.latestPassingCriteria,
      perNoteWeakestFirst: perNoteStats,
      topConfusions: confusions.slice(0, 8),
      byOctave: octaveSummary,
      byTimbre: timbreSummary,
      coldBoot: {
        sessions: coldBootSessions.length,
        trials: coldBootMetrics.totalTrials,
        accuracyPct: Math.round(coldBootMetrics.overallAccuracyPct * 10) / 10,
        meanRtMs: coldBootMetrics.meanRtMs,
      },
      recentSessions: recentApSessions,
    },
    singing: {
      sessions: singingSessions.length,
      totalTrials: singingTrials.length,
      hitRatePct:
        singingTrials.length > 0
          ? Math.round((singingHits.length / singingTrials.length) * 1000) / 10
          : null,
      meanAbsCentsError:
        singingCents.length > 0
          ? Math.round(
              singingCents.reduce((s, c) => s + Math.abs(c), 0) / singingCents.length
            )
          : null,
      meanLockTimeMs:
        singingLocks.length > 0
          ? Math.round(
              singingLocks.reduce((s, l) => s + l, 0) / singingLocks.length
            )
          : null,
      weakestSungNotes,
    },
    relativePitch: {
      sessions: rpSessions.length,
      intervalTrials: rpIntervalTrials.length,
      intervalAccuracyPct:
        rpIntervalTrials.length > 0
          ? Math.round(
              (rpIntervalTrials.filter((t) => t.correct).length /
                rpIntervalTrials.length) *
                1000
            ) / 10
          : null,
      weakestIntervals: aggregateRpLabels(rpIntervalTrials).slice(0, 8),
      chordTrials: rpChordTrials.length,
      chordAccuracyPct:
        rpChordTrials.length > 0
          ? Math.round(
              (rpChordTrials.filter((t) => t.correct).length / rpChordTrials.length) *
                1000
            ) / 10
          : null,
      chordBreakdown: aggregateRpLabels(rpChordTrials),
    },
    rhythm: {
      totalSessions: rhythmSessions.length,
      byMode: rhythmByMode,
      recentSessions: recentRhythm,
    },
  };
}

/**
 * Extracts a structured `coach-settings` or `json` prescription block from the AI's reply,
 * strictly validates every field with `sanitizeSettingsPatch`, removes no-op fields,
 * and returns clean prose text + an interactive reviewable proposal.
 */
export function extractCoachProposal(
  rawText: string,
  currentSettings: LabSettings
): { cleanText: string; proposal: CoachSettingsProposal | null } {
  const blockRegex = /```(?:coach-settings|json)\s*([\s\S]*?)```/gi;
  let match: RegExpExecArray | null;
  let foundProposal: CoachSettingsProposal | null = null;
  let cleanText = rawText;

  while ((match = blockRegex.exec(rawText)) !== null) {
    const rawJson = match[1].trim();
    try {
      const parsed = JSON.parse(rawJson) as Record<string, unknown>;
      const rawPatchObj =
        parsed &&
        typeof parsed === 'object' &&
        parsed.settingsPatch &&
        typeof parsed.settingsPatch === 'object'
          ? (parsed.settingsPatch as Record<string, unknown>)
          : parsed &&
              typeof parsed === 'object' &&
              parsed.settings &&
              typeof parsed.settings === 'object'
            ? (parsed.settings as Record<string, unknown>)
            : parsed;

      if (rawPatchObj && typeof rawPatchObj === 'object') {
        const sanitized = sanitizeSettingsPatch(rawPatchObj, currentSettings);
        // Strip no-op fields where value wouldn't actually change
        const effectivePatch: Partial<LabSettings> = {};
        for (const k of Object.keys(sanitized) as (keyof LabSettings)[]) {
          const cur = currentSettings[k];
          const nxt = sanitized[k];
          if (JSON.stringify(cur) !== JSON.stringify(nxt)) {
            (effectivePatch as Record<string, unknown>)[k] = nxt;
          }
        }

        if (Object.keys(effectivePatch).length > 0) {
          const diffs = buildPrescriptionDiffs(currentSettings, effectivePatch);
          foundProposal = {
            id: `prop_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
            title:
              typeof parsed.title === 'string' && parsed.title.trim()
                ? parsed.title.trim()
                : 'Suggested Preset Adjustments',
            reason:
              typeof parsed.reason === 'string' && parsed.reason.trim()
                ? parsed.reason.trim()
                : typeof parsed.note === 'string' && parsed.note.trim()
                  ? parsed.note.trim()
                  : 'Tailored to your recent training telemetry.',
            settingsPatch: effectivePatch,
            diffs,
            status: 'pending',
          };
          cleanText = cleanText.replace(match[0], '').trim();
          break;
        }
      }
    } catch {
      // Ignore non-JSON fenced blocks
    }
  }

  return { cleanText: cleanText || rawText.trim(), proposal: foundProposal };
}

/**
 * Instant offline fallback audit when the device has no network connection.
 */
export function buildOfflineFallbackAudit(store: LabStoreData): {
  cleanText: string;
  proposal: CoachSettingsProposal | null;
} {
  const snap = buildCoachTelemetrySnapshot(store);
  const ap = snap.absolutePitch as {
    totalTrialsAllTiers: number;
    trueApHitRatePct: number;
    meanRtMs: number | null;
    driftShareOfMissesPct: number;
    perNoteWeakestFirst: Array<{ note: string; accuracyPct: number; total: number }>;
    topConfusions: Array<{ target: string; guessed: string; count: number }>;
  };
  const lines: string[] = [
    '**Offline Quick Audit** *(Live AI Coach requires an internet connection; showing on-device analysis)*',
    '',
  ];

  const patch: Partial<LabSettings> = {};
  if (ap.totalTrialsAllTiers === 0) {
    lines.push(
      '- You have no Absolute Pitch sessions recorded yet. Start with a 3-minute **Calibration** and one **Practice Drill** so I can map your weak notes and confusion pairs.'
    );
  } else {
    lines.push(
      `- **Absolute Pitch**: ${ap.trueApHitRatePct}% true AP hit rate across ${ap.totalTrialsAllTiers} trials${ap.meanRtMs ? ` (avg RT ${ap.meanRtMs} ms)` : ''}.`
    );
    if (ap.driftShareOfMissesPct >= 40) {
      lines.push(
        `- **Relative-Pitch Drift Flag**: ${ap.driftShareOfMissesPct}% of your misses are ±1 semitone neighbors. Strengthen the Ear-Wipe with **Heavy Scramble (1600–2200 ms)** to break residual pitch anchoring.`
      );
      patch.earWipeEnabled = true;
      patch.earWipeStyle = 'heavy_scramble';
      patch.earWipeMinMs = 1600;
      patch.earWipeMaxMs = 2200;
    }
    if (ap.topConfusions.length > 0) {
      const top = ap.topConfusions[0];
      lines.push(
        `- **Top Mix-up**: **${top.target} → ${top.guessed}** (${top.count}×).`
      );
    }
    if (ap.perNoteWeakestFirst.length >= 2) {
      const w = ap.perNoteWeakestFirst.slice(0, 3);
      lines.push(
        `- **Weakest Notes**: ${w.map((n) => `${n.note} (${n.accuracyPct}%)`).join(', ')}.`
      );
    }
  }

  let proposal: CoachSettingsProposal | null = null;
  const effectivePatch: Partial<LabSettings> = {};
  for (const k of Object.keys(patch) as (keyof LabSettings)[]) {
    if (JSON.stringify(store.settings[k]) !== JSON.stringify(patch[k])) {
      (effectivePatch as Record<string, unknown>)[k] = patch[k];
    }
  }
  if (Object.keys(effectivePatch).length > 0) {
    proposal = {
      id: `prop_off_${Date.now().toString(36)}`,
      title: 'Strengthen Anti-RP Ear-Wipe',
      reason: 'High ±1 semitone drift suggests residual pitch memory between trials.',
      settingsPatch: effectivePatch,
      diffs: buildPrescriptionDiffs(store.settings, effectivePatch),
      status: 'pending',
    };
  }

  return { cleanText: lines.join('\n'), proposal };
}
