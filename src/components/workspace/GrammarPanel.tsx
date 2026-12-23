import React from 'react';
import {
  LuCheck,
  LuCheckCheck,
  LuCpu,
  LuGlobe,
  LuLoaderCircle,
  LuRefreshCw,
  LuSpellCheck,
  LuX,
} from 'react-icons/lu';
import type { GrammarIssue } from '@/lib/proofread';
import { useWorkspaceStore } from '@/store/useWorkspaceStore';
import { useGrammarStore } from '@/store/useGrammarStore';

interface GrammarPanelProps {
  noteText: string;
}

export const GrammarPanel: React.FC<GrammarPanelProps> = ({ noteText }) => {
  const settings = useWorkspaceStore((s) => s.settings);
  const open = useGrammarStore((s) => s.open);
  const issues = useGrammarStore((s) => s.issues);
  const engine = useGrammarStore((s) => s.engine);
  const loading = useGrammarStore((s) => s.loading);
  const error = useGrammarStore((s) => s.error);
  const checkedOnce = useGrammarStore((s) => s.checkedOnce);
  const runCheck = useGrammarStore((s) => s.runCheck);
  const applyFix = useGrammarStore((s) => s.applyFix);
  const dismissIssue = useGrammarStore((s) => s.dismissIssue);
  const close = useGrammarStore((s) => s.close);

  if (!open) return null;

  const allowOnline = settings.translationAllowOnlineFallback !== false;

  const handleRecheck = () => {
    void runCheck(noteText, allowOnline);
  };

  const handleFixAll = () => {
    // Apply from end to start? applyFix shifts later offsets automatically, so iterating forward is safe.
    const fixable = issues.filter((item) => item.replacements.length > 0);
    for (const item of fixable) {
      const latest = useGrammarStore
        .getState()
        .issues.find((cur) => cur.id === item.id);
      if (latest && latest.replacements[0]) {
        applyFix(latest, latest.replacements[0]);
      }
    }
  };

  const fixableCount = issues.filter((i) => i.replacements.length > 0).length;

  return (
    <div
      role="region"
      aria-label="Grammar and spelling checker"
      className="rounded-md border bg-card p-3 shadow-sm space-y-2.5 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <LuSpellCheck className="h-3.5 w-3.5 text-primary shrink-0" />
          <span className="font-semibold">Grammar &amp; Spelling</span>
          {!loading && checkedOnce && (
            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
              {issues.length} {issues.length === 1 ? 'issue' : 'issues'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {engine && (
            <span className="inline-flex items-center gap-1 rounded border bg-muted/40 px-1.5 py-0.5 text-[10px] text-muted-foreground">
              {engine === 'languagetool' ? (
                <>
                  <LuGlobe className="h-2.5 w-2.5" /> LanguageTool
                </>
              ) : (
                <>
                  <LuCpu className="h-2.5 w-2.5" /> Local Rules
                </>
              )}
            </span>
          )}

          {fixableCount > 1 && !loading && (
            <button
              type="button"
              onClick={handleFixAll}
              className="inline-flex h-6 items-center gap-1 rounded border bg-primary px-2 text-[11px] font-medium text-primary-foreground hover:opacity-90"
            >
              <LuCheckCheck className="h-3 w-3" /> Fix All
            </button>
          )}

          <button
            type="button"
            onClick={handleRecheck}
            disabled={loading}
            aria-label="Re-check grammar"
            title="Re-check note grammar & spelling"
            className="inline-flex h-6 items-center gap-1 rounded border bg-background px-2 text-[11px] hover:bg-accent disabled:opacity-50"
          >
            <LuRefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
            <span>Re-check</span>
          </button>

          <button
            type="button"
            onClick={close}
            aria-label="Close grammar checker"
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <LuX className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-2 text-muted-foreground">
          <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />
          <span>Checking spelling, grammar &amp; punctuation…</span>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded border border-destructive/40 bg-destructive/10 px-2.5 py-2 text-[11px] text-destructive"
        >
          {error}
        </div>
      ) : issues.length === 0 ? (
        <div className="flex items-center gap-2 rounded border bg-muted/20 px-2.5 py-2 text-[11px] text-muted-foreground">
          <LuCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
          <span>No spelling, grammar, or punctuation issues found.</span>
        </div>
      ) : (
        <div className="max-h-56 overflow-y-auto space-y-2 pr-0.5">
          {issues.map((issue: GrammarIssue) => (
            <div
              key={issue.id}
              className="rounded border bg-muted/15 p-2 space-y-1.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium uppercase text-primary">
                      {issue.category}
                    </span>
                    <span className="font-mono text-[11px] line-through text-destructive">
                      {issue.originalText}
                    </span>
                  </div>
                  <div className="text-[11px] text-foreground leading-snug">
                    {issue.message}
                  </div>
                  <div className="text-[10px] text-muted-foreground truncate">
                    {issue.contextSnippet}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => dismissIssue(issue.id)}
                  aria-label="Ignore issue"
                  title="Ignore"
                  className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-accent"
                >
                  <LuX className="h-3 w-3" />
                </button>
              </div>

              {issue.replacements.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {issue.replacements.map((rep) => (
                    <button
                      key={rep}
                      type="button"
                      onClick={() => applyFix(issue, rep)}
                      className="inline-flex items-center gap-1 rounded border border-emerald-600/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20"
                    >
                      <LuCheck className="h-2.5 w-2.5" />
                      {rep}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
