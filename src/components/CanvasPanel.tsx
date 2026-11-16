import React, { useState } from 'react';
import { Check, Code2, Copy, Download, Eye, X } from 'lucide-react';
import { CanvasArtifact } from '../types/aether';

interface CanvasPanelProps {
  artifact: CanvasArtifact;
  onUpdate: (next: CanvasArtifact) => void;
  onClose: () => void;
}

export const CanvasPanel: React.FC<CanvasPanelProps> = ({ artifact, onUpdate, onClose }) => {
  const isPreviewable = ['html', 'svg', 'htm'].includes(artifact.language.toLowerCase());
  const [tab, setTab] = useState<'code' | 'preview'>(isPreviewable ? 'preview' : 'code');
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(artifact.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownload = () => {
    const ext = artifact.language === 'javascript' ? 'js' : artifact.language === 'typescript' ? 'ts' : artifact.language || 'txt';
    const blob = new Blob([artifact.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `india-canvas.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const srcDoc =
    artifact.language.toLowerCase() === 'svg'
      ? `<!doctype html><html><body style="margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#0f172a;">${artifact.code}</body></html>`
      : artifact.code;

  return (
    <aside className="fixed inset-0 z-40 lg:static lg:inset-auto lg:w-[440px] xl:w-[500px] shrink-0 flex flex-col border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420]">
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-4 h-14 shrink-0">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
            {artifact.title}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
            {artifact.language || 'plain'} · {artifact.code.split('\n').length} lines
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isPreviewable && (
            <div className="flex items-center rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5">
              <button
                type="button"
                onClick={() => setTab('preview')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  tab === 'preview'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('code')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  tab === 'code'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[40px] min-h-[40px] flex items-center justify-center"
            title="Copy content"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[40px] min-h-[40px] flex items-center justify-center"
            title="Download file"
          >
            <Download className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[40px] min-h-[40px] flex items-center justify-center"
            aria-label="Close canvas"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-hidden">
        {tab === 'preview' && isPreviewable ? (
          <iframe
            title="Live Canvas Preview"
            sandbox="allow-scripts"
            srcDoc={srcDoc}
            className="w-full h-full border-0 bg-white"
          />
        ) : (
          <textarea
            value={artifact.code}
            onChange={(e) => onUpdate({ ...artifact, code: e.target.value })}
            spellCheck={false}
            className="w-full h-full resize-none bg-slate-950 text-slate-100 p-4 font-mono text-[13px] leading-relaxed focus:outline-none"
          />
        )}
      </div>
    </aside>
  );
};
