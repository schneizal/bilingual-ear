import React from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  FileJson,
  FileSpreadsheet,
  FileText,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { LabSettings, LabStoreData } from '../types/psychophysics';
import {
  COACH_PRESCRIPTION_EXAMPLE,
  exportFullBackupJson,
  exportLogbookReportTxt,
  exportTrialsToCsv,
  ImportParseResult,
  MergeSummary,
  ParsedDataMerge,
  parseImportedPayload,
  triggerFileDownload,
} from '../utils/dataBridge';
import { getLocalDateString } from '../utils/psychophysics';

interface DataBridgePanelProps {
  store: LabStoreData;
  onMergeData: (parsed: ParsedDataMerge, applySettings: boolean) => MergeSummary;
  onApplyPrescription: (patch: Partial<LabSettings>) => void;
}

export const DataBridgePanel: React.FC<DataBridgePanelProps> = ({
  store,
  onMergeData,
  onApplyPrescription,
}) => {
  const [pasteOpen, setPasteOpen] = React.useState(false);
  const [pastedText, setPastedText] = React.useState('');
  const [parseResult, setParseResult] = React.useState<ImportParseResult | null>(null);
  const [applyBackupSettings, setApplyBackupSettings] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [copiedSchema, setCopiedSchema] = React.useState(false);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const dateStamp = getLocalDateString();

  const handleDownloadCsv = () => {
    const csv = exportTrialsToCsv(store);
    triggerFileDownload(
      csv,
      `bilingual-ear-trials-${dateStamp}.csv`,
      'text/csv;charset=utf-8'
    );
    setStatusMessage(`Downloaded bilingual-ear-trials-${dateStamp}.csv`);
  };

  const handleDownloadTxt = () => {
    const txt = exportLogbookReportTxt(store);
    triggerFileDownload(
      txt,
      `bilingual-ear-report-${dateStamp}.txt`,
      'text/plain;charset=utf-8'
    );
    setStatusMessage(`Downloaded bilingual-ear-report-${dateStamp}.txt`);
  };

  const handleDownloadJson = () => {
    const json = exportFullBackupJson(store);
    triggerFileDownload(
      json,
      `bilingual-ear-backup-${dateStamp}.json`,
      'application/json;charset=utf-8'
    );
    setStatusMessage(`Downloaded bilingual-ear-backup-${dateStamp}.json`);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusMessage(null);
    setApplyBackupSettings(false);
    try {
      const text = await file.text();
      const parsed = parseImportedPayload(text, store, file.name);
      setParseResult(parsed);
    } catch {
      setParseResult({
        kind: 'error',
        message: 'Could not read the selected file. Please verify the file is valid text.',
      });
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleParsePasted = () => {
    setStatusMessage(null);
    setApplyBackupSettings(false);
    const parsed = parseImportedPayload(pastedText, store, 'pasted.txt');
    setParseResult(parsed);
  };

  const handleConfirmMerge = () => {
    if (!parseResult || parseResult.kind !== 'data_merge') return;
    const summary = onMergeData(parseResult, applyBackupSettings);
    setStatusMessage(
      `Merged ${summary.mergedSessionsCount} new ${
        summary.mergedSessionsCount === 1 ? 'session' : 'sessions'
      }, skipped ${summary.skippedDuplicatesCount} ${
        summary.skippedDuplicatesCount === 1 ? 'duplicate' : 'duplicates'
      }${summary.appliedSettings ? ' (settings updated)' : ''}.`
    );
    setParseResult(null);
    setPastedText('');
  };

  const handleConfirmPrescription = () => {
    if (!parseResult || parseResult.kind !== 'prescription') return;
    onApplyPrescription(parseResult.settingsPatch);
    setStatusMessage(
      `Coach Prescription applied (${parseResult.diffs.length} ${
        parseResult.diffs.length === 1 ? 'parameter' : 'parameters'
      } updated).`
    );
    setParseResult(null);
    setPastedText('');
  };

  const handleCopySchemaHint = async () => {
    try {
      await navigator.clipboard.writeText(COACH_PRESCRIPTION_EXAMPLE);
      setCopiedSchema(true);
      window.setTimeout(() => setCopiedSchema(false), 2000);
    } catch {
      setPastedText(COACH_PRESCRIPTION_EXAMPLE);
      setPasteOpen(true);
    }
  };

  const totalTrialsCount =
    store.sessions.reduce((acc, s) => acc + s.trials.length, 0) +
    store.singingSessions.reduce((acc, s) => acc + s.trials.length, 0);

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <h2 className="text-base font-bold text-zinc-900 dark:text-white">
          Backup &amp; Import
        </h2>
        <span className="text-xs text-zinc-500 dark:text-slate-400 shrink-0 tabular-nums">
          {store.sessions.length + store.singingSessions.length} sessions · {totalTrialsCount} notes
        </span>
      </div>

      {/* 1. EXPORT */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={handleDownloadCsv}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-900 dark:text-zinc-100 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.09] transition-colors cursor-pointer whitespace-nowrap"
        >
          <FileSpreadsheet className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400 shrink-0" />
          Export CSV
        </button>

        <button
          type="button"
          onClick={handleDownloadTxt}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-900 dark:text-zinc-100 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.09] transition-colors cursor-pointer whitespace-nowrap"
        >
          <FileText className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400 shrink-0" />
          Export Report (.TXT)
        </button>

        <button
          type="button"
          onClick={handleDownloadJson}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-900 dark:text-zinc-100 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.09] transition-colors cursor-pointer whitespace-nowrap"
        >
          <FileJson className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400 shrink-0" />
          Full Backup (.JSON)
        </button>
      </div>

      {/* 2. IMPORT */}
      <div className="pt-4 border-t border-zinc-900/[0.06] dark:border-white/[0.06] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.csv,.txt,application/json,text/csv,text/plain"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              Import File
            </button>

            <button
              type="button"
              onClick={() => setPasteOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium bg-zinc-900/[0.045] dark:bg-white/[0.05] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-900/[0.09] dark:hover:bg-white/[0.09] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
              {pasteOpen ? 'Hide Paste' : 'Paste Preset'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleCopySchemaHint()}
            className="inline-flex items-center gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
          >
            {copiedSchema ? (
              <>
                <Check className="w-3 h-3" /> Copied Example
              </>
            ) : (
              <>
                <ClipboardCopy className="w-3 h-3" /> Copy Example
              </>
            )}
          </button>
        </div>

        {/* Mobile-friendly Paste Fallback Box */}
        {pasteOpen && (
          <div className="space-y-2.5 pt-1">
            <textarea
              rows={5}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder='Paste a Coach Prescription JSON block (or full chatbot reply containing ```json ... ```), or backup JSON/CSV text...'
              className="w-full rounded-xl bg-zinc-900/[0.03] dark:bg-white/[0.04] border border-zinc-900/10 dark:border-white/10 p-3 font-mono text-xs text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-zinc-500 resize-y"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleParsePasted}
                disabled={!pastedText.trim()}
                className="px-4 py-2 rounded-full text-xs font-semibold bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 disabled:opacity-40 cursor-pointer"
              >
                Preview Import / Prescription
              </button>
              {pastedText && (
                <button
                  type="button"
                  onClick={() => {
                    setPastedText('');
                    setParseResult(null);
                  }}
                  className="px-3 py-2 rounded-xl text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        )}

        {/* Confirmation Banner */}
        {statusMessage && (
          <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-xs text-emerald-700 dark:text-emerald-300">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              aria-label="Dismiss notice"
              className="text-emerald-600 dark:text-emerald-400 hover:opacity-75 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Error Preview */}
        {parseResult?.kind === 'error' && (
          <div className="flex items-start justify-between gap-3 px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-rose-700 dark:text-rose-300">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{parseResult.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setParseResult(null)}
              aria-label="Dismiss error"
              className="shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Smart Merge Preview Card */}
        {parseResult?.kind === 'data_merge' && (
          <div className="p-4 rounded-xl bg-zinc-900/[0.03] dark:bg-white/[0.04] border border-zinc-900/15 dark:border-white/15 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Smart Merge Ready (Existing History Preserved)
                </div>
                <p className="font-mono text-xs text-slate-600 dark:text-slate-300 mt-1 tabular-nums">
                  New sessions to merge:{' '}
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                    {parseResult.newApCount +
                      parseResult.newSingingCount +
                      parseResult.newRpCount}
                  </span>{' '}
                  ({parseResult.newApCount} AP · {parseResult.newSingingCount} Singing ·{' '}
                  {parseResult.newRpCount} RP) · Duplicates skipped:{' '}
                  <span className="text-slate-500">
                    {parseResult.duplicateApCount +
                      parseResult.duplicateSingingCount +
                      parseResult.duplicateRpCount}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setParseResult(null)}
                aria-label="Cancel import"
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {parseResult.incomingSettings && (
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyBackupSettings}
                  onChange={(e) => setApplyBackupSettings(e.target.checked)}
                  className="w-4 h-4 accent-zinc-900 dark:accent-zinc-200 cursor-pointer"
                />
                <span>Also apply settings from this backup file</span>
              </label>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleConfirmMerge}
                className="px-4 py-2 rounded-full text-xs font-semibold bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 cursor-pointer"
              >
                Confirm Smart Merge
              </button>
              <button
                type="button"
                onClick={() => setParseResult(null)}
                className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Coach Prescription Preview & 1-Click Approval Card */}
        {parseResult?.kind === 'prescription' && (
          <div className="p-4 rounded-xl bg-zinc-900/[0.03] dark:bg-white/[0.04] border border-emerald-600/35 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Lab Director Coach Prescription Detected
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-200 mt-1">
                  &ldquo;{parseResult.note}&rdquo;
                </p>
              </div>
              <button
                type="button"
                onClick={() => setParseResult(null)}
                aria-label="Dismiss prescription"
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-200 dark:border-[#1E293B] rounded-lg">
              <table className="w-full text-left font-mono text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#1E293B] text-[11px] text-slate-500">
                    <th className="px-3 py-1.5">Parameter</th>
                    <th className="px-3 py-1.5">Current</th>
                    <th className="px-3 py-1.5">Prescribed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-[#1E293B]">
                  {parseResult.diffs.map((d) => (
                    <tr key={d.key}>
                      <td className="px-3 py-1.5 text-slate-700 dark:text-slate-300">
                        {d.label}
                      </td>
                      <td className="px-3 py-1.5 text-slate-500">{d.fromValue}</td>
                      <td className="px-3 py-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                        {d.toValue}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleConfirmPrescription}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 hover:bg-emerald-500 dark:hover:bg-emerald-400 cursor-pointer"
              >
                Approve &amp; Apply Prescription
              </button>
              <button
                type="button"
                onClick={() => setParseResult(null)}
                className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
