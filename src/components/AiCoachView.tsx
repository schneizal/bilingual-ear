import React from 'react';
import {
  ArrowRight,
  Check,
  Loader2,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  CoachMessage,
  CoachSettingsProposal,
  LabSettings,
  LabStoreData,
} from '../types/psychophysics';
import {
  buildCoachTelemetrySnapshot,
  buildOfflineFallbackAudit,
  extractCoachProposal,
} from '../utils/coachAnalytics';

interface AiCoachViewProps {
  store: LabStoreData;
  onUpdateSettings: (patch: Partial<LabSettings>) => void;
  onUpdateCoachHistory: (updater: (prev: CoachMessage[]) => CoachMessage[]) => void;
}

const QUICK_PROMPTS = [
  {
    label: 'Audit all my data',
    prompt:
      'Audit all of my training data across Absolute Pitch, Singing, Relative Pitch, and Rhythm. Point out anything I may be doing wrong, blind spots, or bad habits, and propose concrete preset/setting changes if helpful.',
  },
  {
    label: 'Check for RP cheating',
    prompt:
      'Check my Absolute Pitch data and current settings for signs that I might be relying on relative pitch (RT, ±1 semitone drift, Cold-Boot retention, Ear-Wipe length/style). Suggest exact settings to fix it.',
  },
  {
    label: 'Fix my weak notes',
    prompt:
      'Look at my weakest notes and confusion pairs, then design a focused custom drill preset I can review and apply right now.',
  },
  {
    label: 'Analyze my rhythm',
    prompt:
      'Analyze my Rhythm Lab performance (accuracy, rushing vs dragging bias, spread SD, meters, polyrhythms) and tell me exactly what to practice next.',
  },
  {
    label: 'Build today’s plan',
    prompt:
      'Based on my recent progress and today’s active minutes, build a concise 15-minute practice plan and suggest any preset tweaks.',
  },
] as const;

/** Safe lightweight inline bold (`**text**`) renderer */
function renderInlineBold(line: string): React.ReactNode {
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-zinc-900 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderFormattedContent(text: string): React.ReactNode {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300 selectable-text">
      {lines.map((raw, idx) => {
        const line = raw.trim();
        if (!line) return <div key={idx} className="h-1" />;
        if (line.startsWith('### ') || line.startsWith('## ')) {
          const clean = line.replace(/^#{2,3}\s+/, '');
          return (
            <div
              key={idx}
              className="pt-2 text-sm font-semibold text-zinc-900 dark:text-white"
            >
              {renderInlineBold(clean)}
            </div>
          );
        }
        if (line.startsWith('- ') || line.startsWith('* ')) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-2 w-1 h-1 rounded-full bg-zinc-400 dark:bg-zinc-500 shrink-0" />
              <span className="flex-1">{renderInlineBold(line.slice(2))}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineBold(line)}</p>;
      })}
    </div>
  );
}

export const AiCoachView: React.FC<AiCoachViewProps> = ({
  store,
  onUpdateSettings,
  onUpdateCoachHistory,
}) => {
  const messages = store.coachHistory ?? [];
  const [input, setInput] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const [errorText, setErrorText] = React.useState<string | null>(null);
  const [confirmClear, setConfirmClear] = React.useState(false);

  const bottomRef = React.useRef<HTMLDivElement | null>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);

  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const dataSummary = React.useMemo(() => {
    const parts: string[] = [];
    if (store.sessions.length > 0) parts.push(`${store.sessions.length} AP`);
    if (store.singingSessions.length > 0)
      parts.push(`${store.singingSessions.length} Singing`);
    if (store.rpSessions.length > 0) parts.push(`${store.rpSessions.length} RP`);
    if (store.rhythmSessions.length > 0)
      parts.push(`${store.rhythmSessions.length} Rhythm`);
    return parts.length > 0 ? `${parts.join(' · ')} sessions synced` : 'Settings & baseline ready';
  }, [
    store.rhythmSessions.length,
    store.rpSessions.length,
    store.sessions.length,
    store.singingSessions.length,
  ]);

  const sendMessage = React.useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || sending) return;

      setErrorText(null);
      setInput('');
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
      setConfirmClear(false);

      const userMsg: CoachMessage = {
        id: `msg_u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        role: 'user',
        content: trimmed,
        createdAtIso: new Date().toISOString(),
      };

      const nextHistory = [...messages, userMsg];
      onUpdateCoachHistory(() => nextHistory);
      setSending(true);

      try {
        const snapshot = buildCoachTelemetrySnapshot(store);
        const recentForModel = nextHistory.slice(-14).map((m) => ({
          role: m.role,
          content: m.content,
        }));

        const res = await fetch('/api/coach', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: recentForModel,
            telemetry: snapshot,
          }),
        });

        const data = (await res.json().catch(() => null)) as {
          reply?: string;
          model?: string;
          error?: string;
        } | null;

        if (!res.ok || !data?.reply) {
          throw new Error(data?.error || `Coach unavailable (HTTP ${res.status})`);
        }

        const { cleanText, proposal } = extractCoachProposal(
          data.reply,
          store.settings
        );

        const assistantMsg: CoachMessage = {
          id: `msg_a_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
          role: 'assistant',
          content: cleanText,
          createdAtIso: new Date().toISOString(),
          model: data.model,
          proposal,
        };

        onUpdateCoachHistory((prev) => [...prev, assistantMsg]);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Could not reach AI Coach.';
        setErrorText(msg);

        // Offer instant on-device fallback audit so user always gets useful feedback
        const fallback = buildOfflineFallbackAudit(store);
        const fallbackMsg: CoachMessage = {
          id: `msg_a_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
          role: 'assistant',
          content: fallback.cleanText,
          createdAtIso: new Date().toISOString(),
          model: 'on-device-fallback',
          proposal: fallback.proposal,
        };
        onUpdateCoachHistory((prev) => [...prev, fallbackMsg]);
      } finally {
        setSending(false);
      }
    },
    [messages, onUpdateCoachHistory, sending, store]
  );

  const handleApplyProposal = React.useCallback(
    (messageId: string, proposal: CoachSettingsProposal) => {
      // Capture exact previous values for 1-tap Undo
      const previousValues: Partial<LabSettings> = {};
      for (const k of Object.keys(proposal.settingsPatch) as (keyof LabSettings)[]) {
        (previousValues as Record<string, unknown>)[k] = store.settings[k];
      }

      onUpdateSettings(proposal.settingsPatch);
      onUpdateCoachHistory((prev) =>
        prev.map((m) =>
          m.id === messageId && m.proposal
            ? {
                ...m,
                proposal: {
                  ...m.proposal,
                  status: 'applied',
                  previousValues,
                },
              }
            : m
        )
      );
    },
    [onUpdateCoachHistory, onUpdateSettings, store.settings]
  );

  const handleUndoProposal = React.useCallback(
    (messageId: string, proposal: CoachSettingsProposal) => {
      if (proposal.previousValues) {
        onUpdateSettings(proposal.previousValues);
      }
      onUpdateCoachHistory((prev) =>
        prev.map((m) =>
          m.id === messageId && m.proposal
            ? {
                ...m,
                proposal: {
                  ...m.proposal,
                  status: 'pending',
                },
              }
            : m
        )
      );
    },
    [onUpdateCoachHistory, onUpdateSettings]
  );

  const handleDismissProposal = React.useCallback(
    (messageId: string) => {
      onUpdateCoachHistory((prev) =>
        prev.map((m) =>
          m.id === messageId && m.proposal
            ? {
                ...m,
                proposal: {
                  ...m.proposal,
                  status: 'dismissed',
                },
              }
            : m
        )
      );
    },
    [onUpdateCoachHistory]
  );

  const handleClearChat = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    onUpdateCoachHistory(() => []);
    setConfirmClear(false);
    setErrorText(null);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-8 pt-5 pb-4 flex flex-col min-h-[calc(100vh-4.5rem)]">
      {/* Top Context Strip */}
      <div className="pb-4 border-b border-zinc-900/[0.06] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Sparkles className="w-4 h-4 text-zinc-700 dark:text-zinc-200" />
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
            {dataSummary}
          </span>
        </div>

        {messages.length > 0 && (
          <div className="flex items-center gap-1.5">
            {confirmClear ? (
              <>
                <button
                  type="button"
                  onClick={handleClearChat}
                  className="px-3 py-1 text-xs font-semibold rounded-full bg-rose-600 text-white hover:opacity-90 cursor-pointer"
                >
                  Confirm Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-2.5 py-1 text-xs rounded-full bg-zinc-900/[0.05] dark:bg-white/[0.06] text-zinc-600 dark:text-zinc-300 cursor-pointer"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleClearChat}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-900/[0.05] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear Chat
              </button>
            )}
          </div>
        )}
      </div>

      {/* Chat Stream */}
      <div className="flex-1 py-6 space-y-6">
        {messages.length === 0 ? (
          <div className="py-10 sm:py-14 space-y-8 text-center max-w-xl mx-auto">
            <div className="space-y-2">
              <h1 className="text-2xl font-bold text-zinc-900 dark:text-white tracking-tight">
                AI Lab Coach
              </h1>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Reads all of your pitch, singing, interval, and rhythm telemetry directly. Proposes preset changes for your review before applying anything.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  disabled={sending}
                  onClick={() => void sendMessage(q.prompt)}
                  className="px-3.5 py-2 text-xs font-medium rounded-full bg-zinc-900/[0.05] dark:bg-white/[0.06] text-zinc-800 dark:text-zinc-200 hover:bg-zinc-900 hover:text-white dark:hover:bg-[#EDEDEA] dark:hover:text-[#111214] transition-colors cursor-pointer disabled:opacity-45"
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={
                msg.role === 'user' ? 'flex justify-end' : 'space-y-3'
              }
            >
              {msg.role === 'user' ? (
                <div className="max-w-[85%] sm:max-w-[75%] px-4 py-2.5 rounded-2xl bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] text-sm leading-relaxed selectable-text">
                  {msg.content}
                </div>
              ) : (
                <div className="space-y-3 pb-4 border-b border-zinc-900/[0.05] dark:border-white/[0.05]">
                  {renderFormattedContent(msg.content)}

                  {/* Reviewable Settings Proposal */}
                  {msg.proposal && msg.proposal.diffs.length > 0 && (
                    <div className="mt-3 pt-3.5 pb-3.5 px-4 rounded-2xl bg-zinc-900/[0.035] dark:bg-white/[0.04] border border-zinc-900/[0.08] dark:border-white/[0.08] space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-700 dark:text-zinc-200 shrink-0" />
                          <span className="text-xs font-semibold text-zinc-900 dark:text-white">
                            {msg.proposal.title}
                          </span>
                        </div>
                        {msg.proposal.status === 'applied' && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                            <Check className="w-3 h-3" />
                            Applied
                          </span>
                        )}
                        {msg.proposal.status === 'dismissed' && (
                          <span className="text-[11px] font-medium text-zinc-400">
                            Dismissed
                          </span>
                        )}
                      </div>

                      {msg.proposal.reason && (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          {msg.proposal.reason}
                        </p>
                      )}

                      <div className="divide-y divide-zinc-900/[0.06] dark:divide-white/[0.06] border-y border-zinc-900/[0.06] dark:border-white/[0.06]">
                        {msg.proposal.diffs.map((d) => (
                          <div
                            key={d.key}
                            className="py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <span className="text-zinc-500 dark:text-zinc-400">
                              {d.label}
                            </span>
                            <span className="inline-flex items-center gap-1.5 tabular-nums font-medium">
                              <span className="text-zinc-400 line-through">
                                {d.fromValue}
                              </span>
                              <ArrowRight className="w-3 h-3 text-zinc-400" />
                              <span className="text-zinc-900 dark:text-white font-semibold">
                                {d.toValue}
                              </span>
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        {msg.proposal.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                handleApplyProposal(msg.id, msg.proposal!)
                              }
                              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-full bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 transition-opacity cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Apply Changes
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDismissProposal(msg.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-full bg-zinc-900/[0.05] dark:bg-white/[0.06] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.1] cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              Dismiss
                            </button>
                          </>
                        )}
                        {msg.proposal.status === 'applied' && (
                          <button
                            type="button"
                            onClick={() =>
                              handleUndoProposal(msg.id, msg.proposal!)
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full bg-zinc-900/[0.05] dark:bg-white/[0.06] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.1] cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Undo
                          </button>
                        )}
                        {msg.proposal.status === 'dismissed' && (
                          <button
                            type="button"
                            onClick={() =>
                              handleApplyProposal(msg.id, msg.proposal!)
                            }
                            className="px-3 py-1 text-xs font-medium rounded-full bg-zinc-900/[0.05] dark:bg-white/[0.06] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                          >
                            Apply anyway
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))
        )}

        {sending && (
          <div className="inline-flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Analyzing your telemetry…
          </div>
        )}

        {errorText && (
          <div className="text-xs text-amber-600 dark:text-amber-400">
            Note: {errorText}
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Compact Quick Chips Row when chat already has messages */}
      {messages.length > 0 && !sending && (
        <div className="flex flex-wrap gap-1.5 pb-2.5">
          {QUICK_PROMPTS.slice(0, 4).map((q) => (
            <button
              key={q.label}
              type="button"
              onClick={() => void sendMessage(q.prompt)}
              className="px-2.5 py-1 text-[11px] font-medium rounded-full bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
            >
              {q.label}
            </button>
          ))}
        </div>
      )}

      {/* Sticky Minimal Composer */}
      <div className="sticky bottom-0 pt-2 pb-2 bg-[#F8F7F4]/95 dark:bg-[#111214]/95 backdrop-blur-md border-t border-zinc-900/[0.07] dark:border-white/[0.07]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="flex items-end gap-2"
        >
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              const el = e.target;
              el.style.height = 'auto';
              el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (textareaRef.current) {
                  textareaRef.current.style.height = 'auto';
                }
                void sendMessage(input);
              }
            }}
            placeholder="Ask your coach…"
            disabled={sending}
            className="flex-1 resize-none overflow-y-auto rounded-2xl px-4 py-2.5 text-sm leading-5 bg-zinc-900/[0.045] dark:bg-white/[0.06] text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-zinc-400 dark:focus:ring-zinc-500 max-h-32"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label="Send message"
            className="w-10 h-10 shrink-0 inline-flex items-center justify-center rounded-full bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 disabled:opacity-35 transition-opacity cursor-pointer disabled:cursor-default"
          >
            {sending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
