import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Copy, PanelRightOpen } from 'lucide-react';
import { CanvasArtifact } from '../types/aether';

interface MarkdownRendererProps {
  content: string;
  onOpenCanvas?: (artifact: CanvasArtifact) => void;
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content, onOpenCanvas }) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore clipboard failure safely
    }
  };

  return (
    <div className="prose prose-slate dark:prose-invert max-w-none text-[15px] leading-[1.72] break-words prose-p:my-3 prose-p:leading-[1.72] prose-headings:font-display prose-headings:font-semibold prose-headings:tracking-tight prose-h2:mt-6 prose-h2:mb-2.5 prose-h3:mt-4 prose-h3:mb-2 prose-ul:my-3 prose-ol:my-3 prose-li:my-1 prose-strong:font-semibold prose-strong:text-slate-900 dark:prose-strong:text-white prose-blockquote:border-l-2 prose-blockquote:border-cyan-500 prose-blockquote:bg-sky-50/60 dark:prose-blockquote:bg-[#0B1B42]/50 prose-blockquote:px-4 prose-blockquote:py-1.5 prose-blockquote:rounded-r-xl prose-blockquote:not-italic prose-hr:my-5 prose-hr:border-slate-200 dark:prose-hr:border-slate-800 prose-a:text-blue-600 dark:prose-a:text-blue-400 prose-a:no-underline hover:prose-a:underline prose-table:border-collapse prose-th:border prose-th:border-slate-200 dark:prose-th:border-slate-700 prose-th:bg-slate-50 dark:prose-th:bg-slate-900/70 prose-th:px-3 prose-th:py-2 prose-td:border prose-td:border-slate-200 dark:prose-td:border-slate-800 prose-td:px-3 prose-td:py-2">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noopener noreferrer" className="text-blue-600 dark:text-blue-400 underline underline-offset-2">
              {children}
            </a>
          ),
          code({ className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || '');
            const codeText = String(children).replace(/\n$/, '');
            const isBlock = Boolean(match) || codeText.includes('\n');

            if (!isBlock) {
              return (
                <code
                  className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[13px] font-mono text-slate-800 dark:text-slate-200"
                  {...props}
                >
                  {children}
                </code>
              );
            }

            const lang = match?.[1] || 'text';
            const blockKey = `${lang}-${codeText.slice(0, 24)}`;

            return (
              <div className="my-3 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100">
                <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-3.5 py-2 text-xs text-slate-400">
                  <span className="font-mono">{lang}</span>
                  <div className="flex items-center gap-2">
                    {onOpenCanvas && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenCanvas({
                            id: `canvas-${Date.now()}`,
                            title: `${lang.toUpperCase()} Canvas`,
                            language: lang,
                            code: codeText,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-blue-300 hover:bg-slate-800 transition-colors"
                      >
                        <PanelRightOpen className="w-3.5 h-3.5" />
                        <span>Open Canvas</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopy(codeText, blockKey)}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-300 hover:bg-slate-800 transition-colors"
                    >
                      {copiedKey === blockKey ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
                <pre className="overflow-x-auto p-3.5 text-[13px] leading-relaxed font-mono m-0">
                  <code>{codeText}</code>
                </pre>
              </div>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};
