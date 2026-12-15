import React from 'react';
import { ClipboardCopy, Trash2 } from 'lucide-react';
import {
  LabSettings,
  LabStoreData,
  OctaveBucket,
  PitchClass,
  RelativePitchSessionRecord,
  RhythmSessionRecord,
  SessionRecord,
  SingingSessionRecord,
  SoundPackMeta,
  TIERS,
  TierId,
} from '../types/psychophysics';
import {
  aggregateSingingMetrics,
  aggregateTrialMetrics,
  buildLabDirectorReport,
  evaluateTierMastery,
  getCircularSemitoneError,
  getPitchName,
  getTierDefinition,
} from '../utils/psychophysics';
import { MergeSummary, ParsedDataMerge } from '../utils/dataBridge';
import { DataBridgePanel } from './DataBridgePanel';

type TelemetryScope =
  | 'all_blocks'
  | 'block4_only'
  | 'block2_only'
  | 'cold_boot'
  | 'session';

type StatsTab = 'overview' | 'notes' | 'export';

interface TelemetryDashboardProps {
  store: LabStoreData;
  settings: LabSettings;
  soundPacks: SoundPackMeta[];
  sessions: SessionRecord[];
  singingSessions: SingingSessionRecord[];
  rpSessions: RelativePitchSessionRecord[];
  rhythmSessions: RhythmSessionRecord[];
  initialSessionId: string | null;
  onSelectTier: (tierId: TierId) => void;
  onOpenReport: (markdown: string) => void;
  onMergeData: (parsed: ParsedDataMerge, applySettings: boolean) => MergeSummary;
  onApplyPrescription: (patch: Partial<LabSettings>) => void;
  onResetAllData: () => void;
}

const OCTAVE_SHORT_LABELS: Record<OctaveBucket, string> = {
  oct3: 'Low (≤B3)',
  oct4: 'Mid (C4–B4)',
  oct5_6: 'High (≥C5)',
};

export const TelemetryDashboard: React.FC<TelemetryDashboardProps> = ({
  store,
  settings,
  soundPacks,
  sessions,
  singingSessions,
  rpSessions,
  rhythmSessions,
  initialSessionId,
  onSelectTier,
  onOpenReport,
  onMergeData,
  onApplyPrescription,
  onResetAllData,
}) => {
  const [tab, setTab] = React.useState<StatsTab>('overview');
  const [tierFilter, setTierFilter] = React.useState<TierId | 'custom'>(
    settings.useCustomPitchPool ? 'custom' : settings.activeTier
  );
  const [scope, setScope] = React.useState<TelemetryScope>(
    initialSessionId ? 'session' : 'all_blocks'
  );
  const [selectedSessionId, setSelectedSessionId] = React.useState<string | null>(
    initialSessionId
  );
  const [confirmReset, setConfirmReset] = React.useState<boolean>(false);
  const [hoveredCell, setHoveredCell] = React.useState<{
    target: PitchClass;
    guessed: PitchClass;
    count: number;
  } | null>(null);

  React.useEffect(() => {
    if (initialSessionId) {
      setSelectedSessionId(initialSessionId);
      setScope('session');
      setTab('overview');
    }
  }, [initialSessionId]);

  React.useEffect(() => {
    setTierFilter(settings.useCustomPitchPool ? 'custom' : settings.activeTier);
  }, [settings.activeTier, settings.useCustomPitchPool]);

  const conv = settings.enharmonicConvention;
  const isDark = settings.theme === 'dark';
  const activeTierId: TierId = tierFilter === 'custom' ? settings.activeTier : tierFilter;
  const tierDef = getTierDefinition(activeTierId);
  const mastery = React.useMemo(
    () => evaluateTierMastery(sessions, activeTierId),
    [sessions, activeTierId]
  );

  const tierSessions = React.useMemo(
    () =>
      sessions
        .filter((s) =>
          tierFilter === 'custom'
            ? Boolean(s.isCustomPool)
            : s.tier === tierFilter && !s.isCustomPool
        )
        .sort((a, b) => b.startedAtIso.localeCompare(a.startedAtIso)),
    [sessions, tierFilter]
  );

  const selectedSession = React.useMemo(
    () => sessions.find((s) => s.id === selectedSessionId) ?? null,
    [sessions, selectedSessionId]
  );

  const { scopedTrials, scopeLabel } = React.useMemo(() => {
    if (scope === 'session' && selectedSession) {
      const modeName =
        selectedSession.mode === 'block4_verification'
          ? 'Blind Test'
          : selectedSession.mode === 'block2_drill'
            ? 'Drill'
            : 'First Note';
      return {
        scopedTrials: selectedSession.trials,
        scopeLabel: `${modeName} · ${selectedSession.localDate}`,
      };
    }

    const scopePrefix = tierFilter === 'custom' ? 'Custom' : tierDef.name;

    if (scope === 'block4_only') {
      return {
        scopedTrials: tierSessions
          .filter((s) => s.mode === 'block4_verification')
          .flatMap((s) => s.trials),
        scopeLabel: `${scopePrefix} · Blind`,
      };
    }

    if (scope === 'block2_only') {
      return {
        scopedTrials: tierSessions
          .filter((s) => s.mode === 'block2_drill')
          .flatMap((s) => s.trials),
        scopeLabel: `${scopePrefix} · Drill`,
      };
    }

    if (scope === 'cold_boot') {
      return {
        scopedTrials: sessions
          .filter((s) => s.mode === 'cold_boot')
          .flatMap((s) => s.trials),
        scopeLabel: 'First Note',
      };
    }

    return {
      scopedTrials: tierSessions
        .filter((s) => s.mode !== 'cold_boot')
        .flatMap((s) => s.trials),
      scopeLabel: scopePrefix,
    };
  }, [scope, selectedSession, sessions, tierDef.name, tierFilter, tierSessions]);

  const metrics = React.useMemo(
    () => aggregateTrialMetrics(scopedTrials, conv),
    [scopedTrials, conv]
  );

  const singingStats = React.useMemo(
    () => aggregateSingingMetrics(singingSessions),
    [singingSessions]
  );

  const rpSummary = React.useMemo(() => {
    const intS = rpSessions.filter((s) => s.exercise === 'intervals');
    const chS = rpSessions.filter((s) => s.exercise === 'chords');
    const intTotal = intS.reduce((a, s) => a + s.total, 0);
    const intCorrect = intS.reduce((a, s) => a + s.correct, 0);
    const chTotal = chS.reduce((a, s) => a + s.total, 0);
    const chCorrect = chS.reduce((a, s) => a + s.correct, 0);
    return {
      intTotal,
      intAcc: intTotal > 0 ? Math.round((intCorrect / intTotal) * 100) : 0,
      chTotal,
      chAcc: chTotal > 0 ? Math.round((chCorrect / chTotal) * 100) : 0,
    };
  }, [rpSessions]);

  const rhythmSummary = React.useMemo(() => {
    const totalExpected = rhythmSessions.reduce((a, s) => a + s.totalExpected, 0);
    const hitCount = rhythmSessions.reduce((a, s) => a + s.hitCount, 0);
    const absErrors = rhythmSessions
      .map((s) => s.meanAbsErrorMs)
      .filter((v): v is number => v !== null);
    const meanAbsErrorMs =
      absErrors.length > 0
        ? Math.round(absErrors.reduce((a, b) => a + b, 0) / absErrors.length)
        : null;
    return {
      totalSessions: rhythmSessions.length,
      accPct: totalExpected > 0 ? Math.round((hitCount / totalExpected) * 100) : 0,
      meanAbsErrorMs,
    };
  }, [rhythmSessions]);

  const matrixPitchClasses: readonly PitchClass[] = React.useMemo(() => {
    const base =
      scope === 'session' && selectedSession
        ? selectedSession.isCustomPool
          ? []
          : getTierDefinition(selectedSession.tier).pitchClasses
        : tierFilter === 'custom'
          ? settings.customPitchClasses
          : tierDef.pitchClasses;
    const seen = new Set<PitchClass>(base);
    for (const t of scopedTrials) {
      seen.add(t.targetPitchClass);
      if (t.guessedPitchClass !== null) seen.add(t.guessedPitchClass);
    }
    return Array.from(seen).sort((a, b) => a - b);
  }, [
    scope,
    scopedTrials,
    selectedSession,
    settings.customPitchClasses,
    tierDef.pitchClasses,
    tierFilter,
  ]);

  const maxMatrixCell = React.useMemo(() => {
    let maxVal = 1;
    for (const r of matrixPitchClasses) {
      for (const c of matrixPitchClasses) {
        const val = metrics.confusionMatrix[r][c];
        if (val > maxVal) maxVal = val;
      }
    }
    return maxVal;
  }, [matrixPitchClasses, metrics.confusionMatrix]);

  const activeSoundRows = React.useMemo(() => {
    const rows = soundPacks
      .map((pack) => {
        const b = metrics.byTimbre[pack.id];
        return {
          id: pack.id,
          label: pack.label,
          total: b?.total ?? 0,
          hits: b?.hits ?? 0,
          accuracyPct: b?.accuracyPct ?? 0,
        };
      })
      .filter((r) => r.total > 0);
    if (rows.length > 0) return rows;
    return soundPacks.slice(0, 4).map((pack) => ({
      id: pack.id,
      label: pack.label,
      total: 0,
      hits: 0,
      accuracyPct: 0,
    }));
  }, [metrics.byTimbre, soundPacks]);

  const handleCopyReportClick = () => {
    const report = buildLabDirectorReport({
      tierId:
        scope === 'session' && selectedSession
          ? selectedSession.tier
          : settings.activeTier,
      selectedSession: scope === 'session' ? selectedSession : null,
      allSessions: sessions,
      singingSessions,
      scopeLabel,
      trials: scopedTrials,
      convention: conv,
    });
    onOpenReport(report);
  };

  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8 py-6 space-y-7">
      {/* Top Bar: Clean 3-Tab Switcher + Compact Filters */}
      <div className="pb-4 border-b border-zinc-900/[0.07] dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          {(
            [
              { id: 'overview', label: 'Overview' },
              { id: 'notes', label: 'Notes' },
              { id: 'export', label: 'Export' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`text-sm font-semibold pb-1 transition-colors cursor-pointer border-b-2 ${
                tab === item.id
                  ? 'text-zinc-900 dark:text-[#EDEDEA] border-zinc-900 dark:border-[#EDEDEA]'
                  : 'text-zinc-400 dark:text-zinc-500 border-transparent hover:text-zinc-700 dark:hover:text-zinc-300'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab !== 'export' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center p-0.5 bg-zinc-900/[0.045] dark:bg-white/[0.05] rounded-full">
              {TIERS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTierFilter(t.id);
                    onSelectTier(t.id);
                    if (scope === 'session') setScope('all_blocks');
                  }}
                  className={`px-2.5 py-1 text-xs rounded-full transition-colors cursor-pointer ${
                    tierFilter === t.id
                      ? 'bg-white dark:bg-white/[0.14] text-zinc-900 dark:text-white font-semibold shadow-xs'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  T{t.id}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setTierFilter('custom');
                  if (scope === 'session') setScope('all_blocks');
                }}
                className={`px-2.5 py-1 text-xs rounded-full transition-colors cursor-pointer ${
                  tierFilter === 'custom'
                    ? 'bg-white dark:bg-white/[0.14] text-zinc-900 dark:text-white font-semibold shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                Custom
              </button>
            </div>

            <div className="inline-flex items-center p-0.5 bg-zinc-900/[0.045] dark:bg-white/[0.05] rounded-full">
              {[
                { id: 'all_blocks' as TelemetryScope, label: 'All' },
                { id: 'block2_only' as TelemetryScope, label: 'Drill' },
                { id: 'block4_only' as TelemetryScope, label: 'Blind' },
                { id: 'cold_boot' as TelemetryScope, label: 'First' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setScope(item.id)}
                  className={`px-2.5 py-1 text-xs rounded-full transition-colors cursor-pointer ${
                    scope === item.id
                      ? 'bg-white dark:bg-white/[0.14] text-zinc-900 dark:text-white font-semibold shadow-xs'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* TAB 1: OVERVIEW (Calm Single-Screen Landscape Layout) */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Left 7 Columns: Key Numbers + Confusion Grid + Bars */}
          <div className="lg:col-span-7 space-y-8">
            {/* 3 Calm Headline Numbers */}
            <div className="grid grid-cols-3 gap-6">
              <div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400">Accuracy</div>
                <div className="tabular-nums text-3xl sm:text-4xl font-bold text-zinc-900 dark:text-[#EDEDEA] mt-1">
                  {metrics.totalTrials > 0
                    ? `${metrics.trueApHitRatePct.toFixed(0)}%`
                    : '—'}
                </div>
                <div className="tabular-nums text-xs text-zinc-400 dark:text-zinc-500 mt-0.5">
                  {metrics.trueApHits}/{metrics.totalTrials}
                </div>
              </div>

              <div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400">Avg Time</div>
                <div className="tabular-nums text-3xl sm:text-4xl font-bold text-zinc-900 dark:text-[#EDEDEA] mt-1">
                  {metrics.meanRtMs !== null ? `${metrics.meanRtMs}` : '—'}
                  {metrics.meanRtMs !== null && (
                    <span className="text-sm font-normal text-zinc-400 ml-0.5">ms</span>
                  )}
                </div>
                <div className="tabular-nums text-xs text-zinc-400 dark:text-zinc-500 mt-0.5">
                  ±1: {metrics.plusMinusOneDriftCount} · Slow: {metrics.timeouts}
                </div>
              </div>

              <div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400">Streak</div>
                <div className="tabular-nums text-3xl sm:text-4xl font-bold text-zinc-900 dark:text-[#EDEDEA] mt-1">
                  {mastery.currentConsecutiveDays}/3
                  <span className="text-sm font-normal text-zinc-400 ml-0.5">d</span>
                </div>
                <div className="tabular-nums text-xs text-zinc-400 dark:text-zinc-500 mt-0.5">
                  Best {mastery.longestConsecutiveDays}d
                </div>
              </div>
            </div>

            {/* Clean Confusion Grid */}
            <div className="pt-6 border-t border-zinc-900/[0.06] dark:border-white/[0.06] space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-zinc-900 dark:text-[#EDEDEA]">
                  Mix-ups
                </span>
                <span className="text-xs text-zinc-400 dark:text-zinc-500 tabular-nums">
                  {hoveredCell
                    ? `${getPitchName(hoveredCell.target, conv)} → ${getPitchName(hoveredCell.guessed, conv)}: ${hoveredCell.count}`
                    : `A ↔ C: ${metrics.acMixup.total} (A→C ${metrics.acMixup.aToC} · C→A ${metrics.acMixup.cToA})`}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-separate border-spacing-1 text-xs tabular-nums">
                  <thead>
                    <tr>
                      <th className="text-left text-[11px] font-normal text-zinc-400 dark:text-zinc-500 px-1.5 py-1">
                        {' '}
                      </th>
                      {matrixPitchClasses.map((pc) => (
                        <th
                          key={pc}
                          className="text-center text-[11px] font-medium text-zinc-500 dark:text-zinc-400 px-1.5 py-1"
                        >
                          {getPitchName(pc, conv)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {matrixPitchClasses.map((targetPc) => (
                      <tr key={targetPc}>
                        <td className="text-left font-semibold text-zinc-700 dark:text-zinc-300 px-1.5 py-1">
                          {getPitchName(targetPc, conv)}
                        </td>
                        {matrixPitchClasses.map((guessedPc) => {
                          const count = metrics.confusionMatrix[targetPc][guessedPc];
                          const semitoneErr = getCircularSemitoneError(targetPc, guessedPc);
                          const isDiag = targetPc === guessedPc;
                          const isNear = !isDiag && Math.abs(semitoneErr) === 1;
                          const alpha = count > 0 ? 0.16 + (count / maxMatrixCell) * 0.45 : 0;

                          let bg = isDark
                            ? 'rgba(255,255,255,0.03)'
                            : 'rgba(24,24,27,0.035)';
                          let textClass = 'text-zinc-400 dark:text-zinc-600';

                          if (count > 0) {
                            if (isDiag) {
                              bg = `rgba(61, 153, 112, ${alpha.toFixed(2)})`;
                              textClass = 'text-zinc-900 dark:text-[#EDEDEA] font-semibold';
                            } else if (isNear) {
                              bg = `rgba(198, 139, 60, ${alpha.toFixed(2)})`;
                              textClass = 'text-zinc-900 dark:text-[#EDEDEA] font-semibold';
                            } else {
                              bg = `rgba(200, 90, 83, ${alpha.toFixed(2)})`;
                              textClass = 'text-zinc-900 dark:text-[#EDEDEA] font-semibold';
                            }
                          }

                          return (
                            <td
                              key={guessedPc}
                              style={{ backgroundColor: bg }}
                              onMouseEnter={() =>
                                setHoveredCell({
                                  target: targetPc,
                                  guessed: guessedPc,
                                  count,
                                })
                              }
                              onMouseLeave={() => setHoveredCell(null)}
                              className={`text-center py-2 px-1 rounded-md ${textClass} cursor-default transition-colors`}
                            >
                              {count > 0 ? count : '·'}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Octave & Sound Slim Monochrome Bars */}
            <div className="pt-6 border-t border-zinc-900/[0.06] dark:border-white/[0.06] grid grid-cols-1 sm:grid-cols-2 gap-8">
              <div className="space-y-3">
                <div className="text-sm font-semibold text-zinc-900 dark:text-[#EDEDEA]">
                  Octaves
                </div>
                {(['oct3', 'oct4', 'oct5_6'] as OctaveBucket[]).map((key) => {
                  const o = metrics.byOctave[key];
                  return (
                    <div key={key} className="space-y-1">
                      <div className="flex justify-between text-xs tabular-nums">
                        <span className="text-zinc-600 dark:text-zinc-300">
                          {OCTAVE_SHORT_LABELS[key]}
                        </span>
                        <span className="text-zinc-900 dark:text-[#EDEDEA] font-medium">
                          {o.total > 0 ? `${o.accuracyPct.toFixed(0)}%` : '—'}
                        </span>
                      </div>
                      <div className="h-1 bg-zinc-900/[0.07] dark:bg-white/[0.08] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-zinc-900 dark:bg-[#EDEDEA] rounded-full transition-all"
                          style={{ width: `${o.total > 0 ? o.accuracyPct : 0}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-3">
                <div className="text-sm font-semibold text-zinc-900 dark:text-[#EDEDEA]">
                  Sounds
                </div>
                {activeSoundRows.map((row) => (
                  <div key={row.id} className="space-y-1">
                    <div className="flex justify-between text-xs tabular-nums gap-2">
                      <span className="text-zinc-600 dark:text-zinc-300 truncate">
                        {row.label}
                      </span>
                      <span className="text-zinc-900 dark:text-[#EDEDEA] font-medium shrink-0">
                        {row.total > 0 ? `${row.accuracyPct.toFixed(0)}%` : '—'}
                      </span>
                    </div>
                    <div className="h-1 bg-zinc-900/[0.07] dark:bg-white/[0.08] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-zinc-900 dark:bg-[#EDEDEA] rounded-full transition-all"
                        style={{ width: `${row.total > 0 ? row.accuracyPct : 0}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right 5 Columns: Recent Sessions + Singing / RP Totals */}
          <div className="lg:col-span-5 lg:border-l lg:border-zinc-900/[0.07] dark:lg:border-white/[0.07] lg:pl-10 space-y-6">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-zinc-900 dark:text-[#EDEDEA]">
                Recent ({sessions.length})
              </span>
              {scope === 'session' && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSessionId(null);
                    setScope('all_blocks');
                  }}
                  className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                >
                  Show all
                </button>
              )}
            </div>

            <div className="max-h-[360px] overflow-y-auto divide-y divide-zinc-900/[0.05] dark:divide-white/[0.05]">
              {sessions.length === 0 ? (
                <div className="py-6 text-xs text-zinc-400 dark:text-zinc-500">
                  No sessions yet.
                </div>
              ) : (
                [...sessions]
                  .sort((a, b) => b.startedAtIso.localeCompare(a.startedAtIso))
                  .slice(0, 20)
                  .map((s) => {
                    const sm = aggregateTrialMetrics(s.trials, conv);
                    const isSelected = scope === 'session' && selectedSessionId === s.id;
                    const label =
                      s.mode === 'block4_verification'
                        ? 'Blind'
                        : s.mode === 'block2_drill'
                          ? 'Drill'
                          : 'First';
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setSelectedSessionId(s.id);
                          setScope('session');
                        }}
                        className={`w-full text-left py-2.5 px-2.5 rounded-lg flex items-center justify-between gap-3 text-xs transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-zinc-900/[0.07] dark:bg-white/[0.09]'
                            : 'hover:bg-zinc-900/[0.035] dark:hover:bg-white/[0.04]'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-zinc-900 dark:text-[#EDEDEA]">
                            {label}
                          </span>
                          <span className="text-zinc-400 dark:text-zinc-500 ml-2 tabular-nums">
                            {s.localDate} · {s.trials.length}
                          </span>
                        </div>
                        <div className="tabular-nums shrink-0 flex items-center gap-3">
                          <span className="font-semibold text-zinc-900 dark:text-[#EDEDEA]">
                            {sm.overallAccuracyPct.toFixed(0)}%
                          </span>
                          <span className="text-zinc-400 dark:text-zinc-500">
                            {sm.meanRtMs !== null ? `${sm.meanRtMs}ms` : '—'}
                          </span>
                        </div>
                      </button>
                    );
                  })
              )}
            </div>

            {/* Quiet Singing, Relative Pitch & Rhythm Footer */}
            <div className="pt-5 border-t border-zinc-900/[0.06] dark:border-white/[0.06] grid grid-cols-3 gap-4 text-xs tabular-nums">
              <div>
                <div className="text-zinc-400 dark:text-zinc-500">Singing</div>
                <div className="text-base font-semibold text-zinc-900 dark:text-[#EDEDEA] mt-0.5">
                  {singingStats.totalTrials > 0
                    ? `${singingStats.accuracyPct.toFixed(0)}%`
                    : '—'}
                  {singingStats.meanAbsCentsError !== null && (
                    <span className="text-xs font-normal text-zinc-400 ml-1.5">
                      ±{singingStats.meanAbsCentsError}¢
                    </span>
                  )}
                </div>
              </div>
              <div>
                <div className="text-zinc-400 dark:text-zinc-500">Intervals / Chords</div>
                <div className="text-base font-semibold text-zinc-900 dark:text-[#EDEDEA] mt-0.5">
                  {rpSummary.intTotal > 0 ? `${rpSummary.intAcc}%` : '—'}
                  <span className="text-zinc-400 font-normal mx-1">/</span>
                  {rpSummary.chTotal > 0 ? `${rpSummary.chAcc}%` : '—'}
                </div>
              </div>
              <div>
                <div className="text-zinc-400 dark:text-zinc-500">Rhythm</div>
                <div className="text-base font-semibold text-zinc-900 dark:text-[#EDEDEA] mt-0.5">
                  {rhythmSummary.totalSessions > 0 ? `${rhythmSummary.accPct}%` : '—'}
                  {rhythmSummary.meanAbsErrorMs !== null && (
                    <span className="text-xs font-normal text-zinc-400 ml-1.5">
                      ±{rhythmSummary.meanAbsErrorMs}ms
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: NOTES (Clean Minimal Table) */}
      {tab === 'notes' && (
        <div className="overflow-x-auto max-w-3xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-900/[0.07] dark:border-white/[0.07] text-xs text-zinc-400 dark:text-zinc-500">
                <th className="py-2.5 pr-4 font-medium">Note</th>
                <th className="py-2.5 px-3 text-right font-medium">Accuracy</th>
                <th className="py-2.5 px-3 text-right font-medium">Right</th>
                <th className="py-2.5 px-3 text-right font-medium">Wrong</th>
                <th className="py-2.5 pl-3 text-right font-medium">Avg</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-900/[0.05] dark:divide-white/[0.05] text-sm tabular-nums">
              {matrixPitchClasses.map((pc) => {
                const row = metrics.byPitchClass[pc];
                return (
                  <tr
                    key={pc}
                    className="hover:bg-zinc-900/[0.025] dark:hover:bg-white/[0.03] transition-colors"
                  >
                    <td className="py-3 pr-4 font-bold text-zinc-900 dark:text-[#EDEDEA]">
                      {row.label}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-zinc-900 dark:text-[#EDEDEA]">
                      {row.total > 0 ? `${row.accuracyPct.toFixed(0)}%` : '—'}
                    </td>
                    <td className="py-3 px-3 text-right text-zinc-600 dark:text-zinc-300">
                      {row.trueApHits}
                    </td>
                    <td className="py-3 px-3 text-right text-zinc-400 dark:text-zinc-500">
                      {row.misses + row.timeouts}
                    </td>
                    <td className="py-3 pl-3 text-right text-zinc-500 dark:text-zinc-400">
                      {row.meanRtMs !== null ? `${row.meanRtMs}ms` : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: EXPORT & MANAGE */}
      {tab === 'export' && (
        <div className="max-w-3xl space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-zinc-900/[0.07] dark:border-white/[0.07]">
            <span className="text-sm font-semibold text-zinc-900 dark:text-[#EDEDEA]">
              Session Report
            </span>
            <button
              type="button"
              onClick={handleCopyReportClick}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-full bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 transition-opacity cursor-pointer"
            >
              <ClipboardCopy className="w-3.5 h-3.5" />
              Copy Report
            </button>
          </div>

          <DataBridgePanel
            store={store}
            onMergeData={onMergeData}
            onApplyPrescription={onApplyPrescription}
          />

          <div className="pt-6 border-t border-zinc-900/[0.07] dark:border-white/[0.07] flex items-center justify-between">
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              Clear saved history
            </span>
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-full bg-zinc-900/[0.05] dark:bg-white/[0.06] text-zinc-600 dark:text-zinc-300 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            ) : (
              <div className="inline-flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    onResetAllData();
                    setConfirmReset(false);
                    setSelectedSessionId(null);
                    setScope('all_blocks');
                  }}
                  className="font-semibold text-rose-600 dark:text-rose-400 cursor-pointer"
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="text-zinc-500 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
