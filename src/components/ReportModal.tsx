import React from 'react';
import { Check, ClipboardCopy, X } from 'lucide-react';

interface ReportModalProps {
  markdown: string | null;
  onClose: () => void;
}

export const ReportModal: React.FC<ReportModalProps> = ({ markdown, onClose }) => {
  const [copied, setCopied] = React.useState(false);
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);

  React.useEffect(() => {
    setCopied(false);
  }, [markdown]);

  if (!markdown) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      if (textareaRef.current) {
        textareaRef.current.select();
        document.execCommand('copy');
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2400);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
    >
      <div className="w-full max-w-3xl bg-[#FAF9F6] dark:bg-[#10141D] rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="px-6 py-4 border-b border-zinc-900/[0.07] dark:border-white/[0.07] flex items-center justify-between gap-4">
          <h2
            id="report-modal-title"
            className="text-base font-bold text-zinc-900 dark:text-white"
          >
            Session Report
          </h2>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full bg-zinc-900 dark:bg-[#EDEDEA] text-white dark:text-[#111214] hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Copied
                </>
              ) : (
                <>
                  <ClipboardCopy className="w-3.5 h-3.5" />
                  Copy
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="w-8 h-8 inline-flex items-center justify-center rounded-full text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-900/[0.06] dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 flex-1 overflow-hidden">
          <textarea
            ref={textareaRef}
            readOnly
            value={markdown}
            className="w-full h-[55vh] bg-zinc-900/[0.035] dark:bg-white/[0.035] rounded-2xl p-4 text-xs text-zinc-800 dark:text-slate-200 leading-relaxed focus:outline-none resize-none"
          />
        </div>
      </div>
    </div>
  );
};
