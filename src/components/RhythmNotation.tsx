import React from 'react';
import {
  GradedOnset,
  RhythmEvent,
  RhythmGradeResult,
  RhythmPattern,
} from '../types/rhythm';
import { TIME_SIGNATURES } from '../utils/rhythmEngine';

interface RhythmNotationProps {
  pattern: RhythmPattern;
  playheadProgress?: number | null;
  gradeResult?: RhythmGradeResult | null;
  hidden?: boolean;
  isDarkTheme?: boolean;
  bpm?: number;
}

const SVG_W = 820;
const SVG_H = 156;
const STAFF_Y = 94;
const STEM_TOP_Y = 52;
const START_X = 76;
const END_X = 796;
const TRACK_W = END_X - START_X;

function isDottedDuration(d: number): boolean {
  return (
    Math.abs(d - 1.5) < 0.02 ||
    Math.abs(d - 0.75) < 0.02 ||
    Math.abs(d - 3.0) < 0.02
  );
}

function getStatusColor(status: GradedOnset['status']): string {
  if (status === 'perfect') return '#3D9970';
  if (status === 'early' || status === 'late') return '#C68B3C';
  return '#C85A53';
}

export const RhythmNotation: React.FC<RhythmNotationProps> = ({
  pattern,
  playheadProgress = null,
  gradeResult = null,
  hidden = false,
  isDarkTheme = true,
  bpm = 90,
}) => {
  const sig = TIME_SIGNATURES[pattern.timeSignature];
  const totalBeats = Math.max(1, pattern.totalBeats);

  const ink = isDarkTheme ? '#EDEDEA' : '#18181B';
  const mutedInk = isDarkTheme ? 'rgba(255,255,255,0.22)' : 'rgba(24,24,27,0.22)';
  const subtleInk = isDarkTheme ? 'rgba(255,255,255,0.45)' : 'rgba(24,24,27,0.45)';
  const staffStroke = isDarkTheme ? 'rgba(255,255,255,0.18)' : 'rgba(24,24,27,0.2)';
  const playheadStroke = isDarkTheme ? '#EDEDEA' : '#18181B';

  const beatToX = React.useCallback(
    (beat: number) => START_X + (beat / totalBeats) * TRACK_W,
    [totalBeats]
  );

  // Map eventId -> x position and GradedOnset
  const eventPositions = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const ev of pattern.events) {
      map.set(ev.id, beatToX(ev.beatOffset));
    }
    return map;
  }, [beatToX, pattern.events]);

  const gradedByEventId = React.useMemo(() => {
    const map = new Map<string, GradedOnset>();
    if (gradeResult) {
      for (const o of gradeResult.onsets) {
        map.set(o.eventId, o);
      }
    }
    return map;
  }, [gradeResult]);

  // Group beamed notes by beamGroup
  const beamGroups = React.useMemo(() => {
    const groups = new Map<number, RhythmEvent[]>();
    for (const ev of pattern.events) {
      if (ev.isRest || ev.beamGroup === undefined) continue;
      const list = groups.get(ev.beamGroup) ?? [];
      list.push(ev);
      groups.set(ev.beamGroup, list);
    }
    return Array.from(groups.values()).filter((g) => g.length >= 2);
  }, [pattern.events]);

  // Group tuplet brackets (3, 5, 6) cleanly by contiguous tuplet span
  const tupletGroups = React.useMemo(() => {
    const groups: Array<{ num: 3 | 5 | 6; events: RhythmEvent[] }> = [];
    let currentNum: 3 | 5 | 6 | null = null;
    let currentEvents: RhythmEvent[] = [];
    let accBeats = 0;

    const flush = () => {
      if (currentNum !== null && currentEvents.length >= 2) {
        groups.push({ num: currentNum, events: currentEvents });
      }
      currentNum = null;
      currentEvents = [];
      accBeats = 0;
    };

    for (const ev of pattern.events) {
      if (ev.tuplet) {
        if (currentNum !== null && currentNum !== ev.tuplet) {
          flush();
        }
        currentNum = ev.tuplet;
        currentEvents.push(ev);
        accBeats += ev.durationBeats;
        const targetSpan =
          ev.tuplet === 3 && ev.durationBeats > 0.5 && currentEvents.length === 3
            ? 2
            : ev.tuplet === 5 && ev.durationBeats > 0.25
              ? 1.5
              : 1;
        if (
          currentEvents.length >= ev.tuplet ||
          Math.abs(accBeats - targetSpan) < 0.015 ||
          Math.abs(accBeats - 2) < 0.015
        ) {
          flush();
        }
      } else if (currentEvents.length > 0) {
        flush();
      }
    }
    flush();
    return groups;
  }, [pattern.events]);

  // Barlines & pulse ticks
  const barlineXs = React.useMemo(() => {
    const xs: number[] = [];
    for (let b = 1; b <= pattern.bars; b++) {
      xs.push(beatToX(b * sig.barBeats));
    }
    return xs;
  }, [beatToX, pattern.bars, sig.barBeats]);

  const pulseTickXs = React.useMemo(() => {
    const xs: number[] = [];
    for (let b = 0; b < pattern.bars; b++) {
      const barStart = b * sig.barBeats;
      for (const offset of sig.pulseOffsets) {
        xs.push(beatToX(barStart + offset));
      }
    }
    return xs;
  }, [beatToX, pattern.bars, sig.barBeats, sig.pulseOffsets]);

  const totalDurationMs = (totalBeats * 60_000) / Math.max(20, bpm);

  return (
    <div className="w-full select-none">
      <svg
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label={`Rhythm notation in ${pattern.timeSignature}`}
      >
        {/* Main single percussion staff line */}
        <line
          x1={14}
          y1={STAFF_Y}
          x2={END_X}
          y2={STAFF_Y}
          stroke={staffStroke}
          strokeWidth={1.5}
        />

        {/* Neutral percussion clef (two vertical bars) */}
        <rect x={18} y={STAFF_Y - 12} width={3} height={24} rx={1} fill={ink} opacity={0.8} />
        <rect x={24} y={STAFF_Y - 12} width={3} height={24} rx={1} fill={ink} opacity={0.8} />

        {/* Time signature */}
        <text
          x={44}
          y={STAFF_Y - 5}
          textAnchor="middle"
          fill={ink}
          className="font-mono font-bold text-[18px]"
        >
          {sig.numerator}
        </text>
        <text
          x={44}
          y={STAFF_Y + 17}
          textAnchor="middle"
          fill={ink}
          className="font-mono font-bold text-[18px]"
        >
          {sig.denominator}
        </text>

        {/* Subtle pulse ticks */}
        {pulseTickXs.map((px, i) => (
          <line
            key={`pt-${i}`}
            x1={px}
            y1={STAFF_Y - 4}
            x2={px}
            y2={STAFF_Y + 4}
            stroke={mutedInk}
            strokeWidth={1}
          />
        ))}

        {/* Barlines */}
        {barlineXs.map((bx, i) => {
          const isFinal = i === barlineXs.length - 1;
          return (
            <g key={`bar-${i}`}>
              <line
                x1={isFinal ? bx - 4 : bx}
                y1={STAFF_Y - 18}
                x2={isFinal ? bx - 4 : bx}
                y2={STAFF_Y + 18}
                stroke={mutedInk}
                strokeWidth={1.25}
              />
              {isFinal && (
                <line
                  x1={bx}
                  y1={STAFF_Y - 18}
                  x2={bx}
                  y2={STAFF_Y + 18}
                  stroke={ink}
                  strokeWidth={2.5}
                  opacity={0.7}
                />
              )}
            </g>
          );
        })}

        {hidden ? (
          <g>
            {pulseTickXs.map((px, i) => (
              <circle
                key={`hidden-dot-${i}`}
                cx={px}
                cy={STAFF_Y}
                r={3.5}
                fill={subtleInk}
              />
            ))}
            <text
              x={(START_X + END_X) / 2}
              y={STAFF_Y - 28}
              textAnchor="middle"
              fill={subtleInk}
              className="font-sans text-[12px] font-medium tracking-wide"
            >
              Listen — pattern hidden until tap-back
            </text>
          </g>
        ) : (
          <g>
            {/* Noteheads, Stems, Flags, Rests, Dots */}
            {pattern.events.map((ev, idx) => {
              const cx = beatToX(ev.beatOffset);
              const graded = gradedByEventId.get(ev.id);
              const noteColor = graded ? getStatusColor(graded.status) : ink;

              if (ev.isRest) {
                return (
                  <g key={ev.id}>
                    {ev.durationBeats >= 3.9 ? (
                      /* Whole rest hangs below the line */
                      <rect
                        x={cx - 6}
                        y={STAFF_Y}
                        width={12}
                        height={5}
                        fill={subtleInk}
                      />
                    ) : ev.durationBeats >= 1.99 ? (
                      /* Half rest sits on top of the line */
                      <rect
                        x={cx - 6}
                        y={STAFF_Y - 5}
                        width={12}
                        height={5}
                        fill={subtleInk}
                      />
                    ) : ev.durationBeats >= 0.95 ? (
                      <path
                        d={`M ${cx - 2} ${STAFF_Y - 14} L ${cx + 4} ${STAFF_Y - 6} L ${cx - 3} ${STAFF_Y + 1} L ${cx + 3} ${STAFF_Y + 9} C ${cx - 2} ${STAFF_Y + 11}, ${cx - 4} ${STAFF_Y + 15}, ${cx + 1} ${STAFF_Y + 17}`}
                        fill="none"
                        stroke={subtleInk}
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    ) : ev.durationBeats >= 0.45 ? (
                      <g>
                        <circle cx={cx - 3} cy={STAFF_Y - 6} r={2.6} fill={subtleInk} />
                        <path
                          d={`M ${cx - 2} ${STAFF_Y - 5} Q ${cx + 3} ${STAFF_Y - 4}, ${cx + 4} ${STAFF_Y - 8} L ${cx - 1} ${STAFF_Y + 10}`}
                          fill="none"
                          stroke={subtleInk}
                          strokeWidth={1.8}
                          strokeLinecap="round"
                        />
                      </g>
                    ) : (
                      <g>
                        <circle cx={cx - 3} cy={STAFF_Y - 8} r={2.3} fill={subtleInk} />
                        <circle cx={cx - 4} cy={STAFF_Y} r={2.3} fill={subtleInk} />
                        <path
                          d={`M ${cx - 2} ${STAFF_Y - 7} Q ${cx + 3} ${STAFF_Y - 6}, ${cx + 4} ${STAFF_Y - 10} L ${cx - 2} ${STAFF_Y + 12}`}
                          fill="none"
                          stroke={subtleInk}
                          strokeWidth={1.7}
                          strokeLinecap="round"
                        />
                      </g>
                    )}
                    {isDottedDuration(ev.durationBeats) && (
                      <circle cx={cx + 10} cy={STAFF_Y - 4} r={2} fill={subtleInk} />
                    )}
                  </g>
                );
              }

              const isHollow = ev.durationBeats >= 1.99;
              const hasStem = ev.durationBeats < 3.9;
              const isBeamed =
                ev.beamGroup !== undefined &&
                beamGroups.some((g) => g.some((item) => item.id === ev.id));
              const needsFlag = hasStem && !isBeamed && ev.durationBeats <= 0.55;
              const isSixteenth = ev.durationBeats <= 0.28;
              const isThirtySecond = ev.durationBeats <= 0.14;
              const stemX = cx + 5.5;

              // Tie to next event
              const nextEv = pattern.events[idx + 1];
              const nextX = nextEv ? beatToX(nextEv.beatOffset) : null;

              return (
                <g key={ev.id}>
                  {/* Notehead */}
                  <ellipse
                    cx={cx}
                    cy={STAFF_Y}
                    rx={6.4}
                    ry={4.5}
                    transform={`rotate(-18 ${cx} ${STAFF_Y})`}
                    fill={isHollow ? 'none' : noteColor}
                    stroke={noteColor}
                    strokeWidth={isHollow ? 2 : 1}
                  />

                  {/* Stem */}
                  {hasStem && (
                    <line
                      x1={stemX}
                      y1={STAFF_Y - 1}
                      x2={stemX}
                      y2={STEM_TOP_Y}
                      stroke={noteColor}
                      strokeWidth={1.6}
                    />
                  )}

                  {/* Unbeamed flag */}
                  {needsFlag && (
                    <g>
                      <path
                        d={`M ${stemX} ${STEM_TOP_Y} Q ${stemX + 10} ${STEM_TOP_Y + 6}, ${stemX + 8} ${STEM_TOP_Y + 16}`}
                        fill="none"
                        stroke={noteColor}
                        strokeWidth={1.8}
                        strokeLinecap="round"
                      />
                      {isSixteenth && (
                        <path
                          d={`M ${stemX} ${STEM_TOP_Y + 7} Q ${stemX + 10} ${STEM_TOP_Y + 13}, ${stemX + 8} ${STEM_TOP_Y + 23}`}
                          fill="none"
                          stroke={noteColor}
                          strokeWidth={1.8}
                          strokeLinecap="round"
                        />
                      )}
                      {isThirtySecond && (
                        <path
                          d={`M ${stemX} ${STEM_TOP_Y + 13} Q ${stemX + 10} ${STEM_TOP_Y + 19}, ${stemX + 8} ${STEM_TOP_Y + 29}`}
                          fill="none"
                          stroke={noteColor}
                          strokeWidth={1.8}
                          strokeLinecap="round"
                        />
                      )}
                    </g>
                  )}

                  {/* Augmentation dot */}
                  {isDottedDuration(ev.durationBeats) && (
                    <circle cx={cx + 11} cy={STAFF_Y - 5} r={2.1} fill={noteColor} />
                  )}

                  {/* Accent mark */}
                  {ev.accent && (
                    <path
                      d={`M ${cx - 5} ${STAFF_Y + 13} L ${cx + 5} ${STAFF_Y + 16.5} L ${cx - 5} ${STAFF_Y + 20}`}
                      fill="none"
                      stroke={noteColor}
                      strokeWidth={1.4}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}

                  {/* Curved tie arc */}
                  {ev.tiesForward && nextX !== null && (
                    <path
                      d={`M ${cx + 2} ${STAFF_Y + 8} Q ${(cx + nextX) / 2} ${STAFF_Y + 22}, ${nextX - 2} ${STAFF_Y + 8}`}
                      fill="none"
                      stroke={ink}
                      strokeWidth={1.4}
                      opacity={0.75}
                    />
                  )}
                </g>
              );
            })}

            {/* Beams */}
            {beamGroups.map((group, gi) => {
              const first = group[0];
              const last = group[group.length - 1];
              const x1 = beatToX(first.beatOffset) + 5.5;
              const x2 = beatToX(last.beatOffset) + 5.5;

              return (
                <g key={`beam-${gi}`}>
                  <line
                    x1={x1}
                    y1={STEM_TOP_Y + 1.5}
                    x2={x2}
                    y2={STEM_TOP_Y + 1.5}
                    stroke={ink}
                    strokeWidth={3.8}
                    strokeLinecap="butt"
                  />
                  {/* Secondary 16th beams */}
                  {group.map((ev, idx) => {
                    if (ev.durationBeats > 0.28) return null;
                    const currX = beatToX(ev.beatOffset) + 5.5;
                    const next = group[idx + 1];
                    const prev = group[idx - 1];
                    if (next && next.durationBeats <= 0.28) {
                      const nx = beatToX(next.beatOffset) + 5.5;
                      return (
                        <line
                          key={`b2-${ev.id}`}
                          x1={currX}
                          y1={STEM_TOP_Y + 7.5}
                          x2={nx}
                          y2={STEM_TOP_Y + 7.5}
                          stroke={ink}
                          strokeWidth={3.2}
                        />
                      );
                    }
                    if (!prev || prev.durationBeats > 0.28) {
                      const hookEnd = next ? currX + 9 : currX - 9;
                      return (
                        <line
                          key={`b2h-${ev.id}`}
                          x1={currX}
                          y1={STEM_TOP_Y + 7.5}
                          x2={hookEnd}
                          y2={STEM_TOP_Y + 7.5}
                          stroke={ink}
                          strokeWidth={3.2}
                        />
                      );
                    }
                    return null;
                  })}
                  {/* Tertiary 32nd beams */}
                  {group.map((ev, idx) => {
                    if (ev.durationBeats > 0.14) return null;
                    const currX = beatToX(ev.beatOffset) + 5.5;
                    const next = group[idx + 1];
                    const prev = group[idx - 1];
                    if (next && next.durationBeats <= 0.14) {
                      const nx = beatToX(next.beatOffset) + 5.5;
                      return (
                        <line
                          key={`b3-${ev.id}`}
                          x1={currX}
                          y1={STEM_TOP_Y + 13}
                          x2={nx}
                          y2={STEM_TOP_Y + 13}
                          stroke={ink}
                          strokeWidth={2.8}
                        />
                      );
                    }
                    if (!prev || prev.durationBeats > 0.14) {
                      const hookEnd = next ? currX + 8 : currX - 8;
                      return (
                        <line
                          key={`b3h-${ev.id}`}
                          x1={currX}
                          y1={STEM_TOP_Y + 13}
                          x2={hookEnd}
                          y2={STEM_TOP_Y + 13}
                          stroke={ink}
                          strokeWidth={2.8}
                        />
                      );
                    }
                    return null;
                  })}
                </g>
              );
            })}

            {/* Tuplet ("3", "5", "6") brackets */}
            {tupletGroups.map((group, ti) => {
              if (group.events.length < 2) return null;
              const x1 = beatToX(group.events[0].beatOffset) - 4;
              const x2 = beatToX(group.events[group.events.length - 1].beatOffset) + 9;
              const mid = (x1 + x2) / 2;
              const y = STEM_TOP_Y - 10;
              return (
                <g key={`tup-${ti}`}>
                  <path
                    d={`M ${x1} ${y + 4} L ${x1} ${y} L ${mid - 7} ${y} M ${mid + 7} ${y} L ${x2} ${y} L ${x2} ${y + 4}`}
                    fill="none"
                    stroke={subtleInk}
                    strokeWidth={1.1}
                  />
                  <text
                    x={mid}
                    y={y + 3.5}
                    textAnchor="middle"
                    fill={subtleInk}
                    className="font-mono text-[10px] font-semibold"
                  >
                    {group.num}
                  </text>
                </g>
              );
            })}
          </g>
        )}

        {/* Post-grading onset markers & ±ms chips */}
        {!hidden &&
          gradeResult &&
          gradeResult.onsets.map((onset) => {
            const x = eventPositions.get(onset.eventId);
            if (x === undefined) return null;
            const color = getStatusColor(onset.status);
            const label =
              onset.status === 'missed'
                ? 'miss'
                : onset.offsetMs !== null
                  ? `${onset.offsetMs > 0 ? '+' : ''}${onset.offsetMs}`
                  : '';

            return (
              <g key={`gr-${onset.eventId}`}>
                <circle cx={x} cy={27} r={3.2} fill={color} />
                <text
                  x={x}
                  y={16}
                  textAnchor="middle"
                  fill={color}
                  className="font-mono text-[9.5px] font-semibold tabular-nums"
                >
                  {label}
                </text>
              </g>
            );
          })}

        {/* Extra taps markers */}
        {!hidden &&
          gradeResult &&
          gradeResult.extraTapsMs.map((ms, idx) => {
            const clamped = Math.max(0, Math.min(1, ms / totalDurationMs));
            const x = START_X + clamped * TRACK_W;
            return (
              <line
                key={`ext-${idx}`}
                x1={x}
                y1={STAFF_Y - 16}
                x2={x}
                y2={STAFF_Y + 16}
                stroke="#C85A53"
                strokeWidth={1.5}
                strokeDasharray="2 2"
                opacity={0.65}
              />
            );
          })}

        {/* Live sweeping playhead */}
        {playheadProgress !== null && playheadProgress !== undefined && (
          <line
            x1={START_X + Math.max(0, Math.min(1, playheadProgress)) * TRACK_W}
            y1={20}
            x2={START_X + Math.max(0, Math.min(1, playheadProgress)) * TRACK_W}
            y2={132}
            stroke={playheadStroke}
            strokeWidth={1.75}
            opacity={0.85}
          />
        )}
      </svg>
    </div>
  );
};
