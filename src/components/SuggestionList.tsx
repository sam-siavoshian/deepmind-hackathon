"use client";

import { useState, useEffect } from "react";
import type { RunSuggestions } from "@/lib/types";
import type { EvalSuggestionItem } from "@/lib/eval-types";

function relativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

interface SuggestionListProps {
  onEvaluateAll: (items: EvalSuggestionItem[]) => void;
  onEvaluateSingle: (item: EvalSuggestionItem) => void;
  isRunning: boolean;
  evaluatedIds?: Set<string>;
}

export default function SuggestionList({
  onEvaluateAll,
  onEvaluateSingle,
  isRunning,
  evaluatedIds = new Set(),
}: SuggestionListProps) {
  const [runs, setRuns] = useState<RunSuggestions[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [collapsedRuns, setCollapsedRuns] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState<Set<string>>(new Set());
  const [confirmingRunDelete, setConfirmingRunDelete] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/suggestions/list");
        if (!res.ok) throw new Error("Failed to load suggestions");
        const data: RunSuggestions[] = await res.json();
        setRuns(data);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load suggestions"
        );
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  function toggleCollapse(runId: string) {
    setCollapsedRuns((prev) => {
      const next = new Set(prev);
      if (next.has(runId)) {
        next.delete(runId);
      } else {
        next.add(runId);
      }
      return next;
    });
  }

  async function deleteSuggestion(runId: string, suggestionId: string) {
    const key = `${runId}:${suggestionId}`;
    setDeleting((prev) => new Set(prev).add(key));
    try {
      const res = await fetch("/api/suggestions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runId, suggestionId }),
      });
      if (!res.ok) throw new Error("Failed to delete");
      const result = await res.json();
      if (result.deleted === "run") {
        // Entire run was removed (last suggestion)
        setRuns((prev) => prev.filter((r) => r.runId !== runId));
      } else {
        // Single suggestion removed
        setRuns((prev) =>
          prev.map((r) =>
            r.runId === runId
              ? { ...r, suggestions: r.suggestions.filter((s) => s.id !== suggestionId) }
              : r
          )
        );
      }
    } catch {
      // Silently fail — user can retry
    } finally {
      setDeleting((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  }

  async function deleteRun(runId: string) {
    setDeleting((prev) => new Set(prev).add(runId));
    try {
      const res = await fetch("/api/suggestions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runId }),
      });
      if (!res.ok) throw new Error("Failed to delete");
      setRuns((prev) => prev.filter((r) => r.runId !== runId));
    } catch {
      // Silently fail — user can retry
    } finally {
      setDeleting((prev) => {
        const next = new Set(prev);
        next.delete(runId);
        return next;
      });
    }
  }

  // Filter out evaluated suggestions from the display
  const filteredRuns = runs
    .map((run) => ({
      ...run,
      suggestions: run.suggestions.filter((s) => !evaluatedIds.has(s.id)),
    }))
    .filter((run) => run.suggestions.length > 0);

  // Flatten all suggestions into EvalSuggestionItems
  function buildItems(targetRuns?: RunSuggestions[]): EvalSuggestionItem[] {
    const source = targetRuns || filteredRuns;
    return source.flatMap((run) =>
      run.suggestions.map((s) => ({
        suggestionId: s.id,
        runId: run.runId,
        task: run.task,
        model: run.model,
        suggestion: s,
        status: "pending" as const,
      }))
    );
  }

  const totalSuggestions = filteredRuns.reduce(
    (sum, r) => sum + r.suggestions.length,
    0
  );

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3">
        <div className="flex gap-1.5">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-2 w-2 rounded-full bg-accent"
              style={{
                animation: "pulse 1.4s ease-in-out infinite",
                animationDelay: `${i * 0.16}s`,
              }}
            />
          ))}
        </div>
        <p className="text-sm text-text-muted">Loading suggestions...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="card rounded-lg px-4 py-3 text-sm border-l-2 border-l-error text-foreground">
        <span className="font-medium text-error">Error:</span> {error}
      </div>
    );
  }

  if (filteredRuns.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-4">
        <div className="h-12 w-12 rounded-lg bg-surface-raised border border-border flex items-center justify-center">
          <svg
            className="h-6 w-6 text-text-muted"
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path d="M10 1a6 6 0 00-3.815 10.631C7.237 12.5 8 13.443 8 14.456v.044a2 2 0 002 2 2 2 0 002-2v-.044c0-1.013.762-1.957 1.815-2.825A6 6 0 0010 1zM8.5 17.5a.5.5 0 01.5-.5h2a.5.5 0 010 1H9a.5.5 0 01-.5-.5z" />
          </svg>
        </div>
        <div className="text-center">
          <p className="text-sm font-medium text-text-secondary">
            No suggestions yet
          </p>
          <p className="text-xs text-text-muted mt-1">
            Run the agent with the observer enabled to generate suggestions
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Header with Evaluate All button */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-accent/10 flex items-center justify-center">
            <svg className="h-4 w-4 text-accent" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M7 2a1 1 0 00-.707 1.707L7 4.414v3.758a1 1 0 01-.293.707l-4 4C.817 14.769 2.156 18 4.828 18h10.343c2.673 0 4.012-3.231 2.122-5.121l-4-4A1 1 0 0113 8.172V4.414l.707-.707A1 1 0 0013 2H7zm2 6.172V4h2v4.172a3 3 0 00.879 2.12l1.027 1.028a4 4 0 00-2.171.102l-.47.156a4 4 0 01-2.53 0l-.563-.187 1.116-1.116A3 3 0 009 8.172z" clipRule="evenodd" />
            </svg>
          </div>
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Suggestions to evaluate
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              {totalSuggestions} suggestion{totalSuggestions !== 1 ? "s" : ""}{" "}
              across {filteredRuns.length} run{filteredRuns.length !== 1 ? "s" : ""}
            </p>
          </div>
        </div>
        <button
          onClick={() => onEvaluateAll(buildItems())}
          disabled={isRunning}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-accent text-white hover:bg-accent-dim transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-md shadow-accent/25"
        >
          <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="currentColor">
            <path d="M4 2a1 1 0 00-1 1v10a1 1 0 001.528.847l8-5a1 1 0 000-1.694l-8-5A1 1 0 004 2z" />
          </svg>
          Evaluate all
        </button>
      </div>

      {/* Suggestion groups by run */}
      {filteredRuns.map((run) => {
        const isCollapsed = collapsedRuns.has(run.runId);
        const speedCount = run.suggestions.filter((s) => s.category === "speed").length;
        const accuracyCount = run.suggestions.length - speedCount;
        return (
          <div key={run.runId} className="card overflow-hidden group/run">
            {/* Run header — clickable to collapse */}
            <div className="flex items-center justify-between p-4">
              <button
                type="button"
                onClick={() => toggleCollapse(run.runId)}
                className="flex items-center gap-3 min-w-0 flex-1 text-left hover:opacity-80 transition-opacity"
              >
                {/* Collapse chevron */}
                <svg
                  className={`h-3.5 w-3.5 text-text-muted flex-shrink-0 transition-transform duration-200 ${
                    isCollapsed ? "-rotate-90" : ""
                  }`}
                  viewBox="0 0 16 16"
                  fill="currentColor"
                >
                  <path
                    fillRule="evenodd"
                    d="M4.22 6.22a.75.75 0 011.06 0L8 8.94l2.72-2.72a.75.75 0 111.06 1.06l-3.25 3.25a.75.75 0 01-1.06 0L4.22 7.28a.75.75 0 010-1.06z"
                    clipRule="evenodd"
                  />
                </svg>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">
                    {run.task}
                  </p>
                  <p className="text-[11px] text-text-muted font-mono mt-0.5">
                    {run.model.split("/").pop()} &middot;{" "}
                    {relativeTime(run.createdAt)}
                  </p>
                </div>
              </button>
              {/* Right side: category badges + delete button */}
              <div className="flex items-center gap-2 flex-shrink-0">
                {speedCount > 0 && (
                  <span className="text-[10px] font-medium text-accent bg-accent/8 px-1.5 py-0.5 rounded-full">
                    {speedCount} speed
                  </span>
                )}
                {accuracyCount > 0 && (
                  <span className="text-[10px] font-medium text-warning bg-warning/8 px-1.5 py-0.5 rounded-full">
                    {accuracyCount} accuracy
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setConfirmingRunDelete(
                    confirmingRunDelete === run.runId ? null : run.runId
                  )}
                  disabled={isRunning || deleting.has(run.runId)}
                  className="p-1 rounded text-transparent group-hover/run:text-text-muted hover:!text-error hover:!bg-error/8 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  title="Delete run"
                >
                  <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="currentColor">
                    <path fillRule="evenodd" d="M5 3.25V4H2.75a.75.75 0 000 1.5h.3l.815 8.15A1.5 1.5 0 005.357 15h5.285a1.5 1.5 0 001.493-1.35l.815-8.15h.3a.75.75 0 000-1.5H11v-.75A2.25 2.25 0 008.75 1h-1.5A2.25 2.25 0 005 3.25zm2.25-.75a.75.75 0 00-.75.75V4h3v-.75a.75.75 0 00-.75-.75h-1.5zM6.05 6a.75.75 0 01.787.713l.275 5.5a.75.75 0 01-1.498.075l-.275-5.5A.75.75 0 016.05 6zm3.9 0a.75.75 0 01.712.787l-.275 5.5a.75.75 0 01-1.498-.075l.275-5.5A.75.75 0 019.95 6z" clipRule="evenodd" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Inline delete confirmation bar */}
            {confirmingRunDelete === run.runId && (
              <div className="flex items-center justify-between px-4 py-2.5 bg-error/5 border-t border-error/15 animate-slide-in">
                <span className="text-xs text-foreground">
                  Delete all {run.suggestions.length} suggestions from this run?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setConfirmingRunDelete(null)}
                    className="text-xs text-text-secondary hover:text-foreground px-2.5 py-1 rounded-md border border-border hover:border-border-bright transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => {
                      setConfirmingRunDelete(null);
                      deleteRun(run.runId);
                    }}
                    className="text-xs font-medium text-white bg-error hover:bg-error/90 px-2.5 py-1 rounded-md transition-colors"
                  >
                    Delete
                  </button>
                </div>
              </div>
            )}

            {/* Suggestions in this run */}
            {!isCollapsed && (
              <div className="px-4 pb-4 pt-3 space-y-2 border-t border-border/50">
                {run.suggestions.map((s) => (
                  <div
                    key={s.id}
                    className="group flex items-start gap-3 bg-surface rounded-lg p-3 hover:bg-surface-raised transition-colors"
                  >
                    {/* Category pill */}
                    <span
                      className={`flex-shrink-0 mt-0.5 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        s.category === "speed"
                          ? "bg-accent/10 text-accent"
                          : "bg-warning/10 text-warning"
                      }`}
                    >
                      {s.category === "speed" ? "Speed" : "Accuracy"}
                    </span>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-foreground leading-snug">
                        {s.suggestion}
                      </p>
                      {s.how && (
                        <div className="flex items-start gap-1.5 mt-1.5">
                          <svg
                            className="h-3 w-3 text-text-muted flex-shrink-0 mt-0.5"
                            viewBox="0 0 16 16"
                            fill="currentColor"
                          >
                            <path d="M1 8.74c0 .983.713 1.825 1.69 1.943.764.092 1.534.164 2.31.214v2.353a.75.75 0 001.28.531l2.34-2.32c.199-.198.474-.312.76-.329a42 42 0 002.93-.227c.976-.118 1.69-.96 1.69-1.943V4.259c0-.982-.714-1.824-1.69-1.942a44 44 0 00-5.62 0C5.714 2.435 5 3.277 5 4.26v4.482H3.69A1.98 1.98 0 001 10.74z" />
                          </svg>
                          <p className="text-xs text-text-secondary leading-relaxed line-clamp-2">
                            {s.how}
                          </p>
                        </div>
                      )}
                      {s.when && (
                        <div className="flex items-start gap-1.5 mt-1">
                          <svg
                            className="h-3 w-3 text-text-muted flex-shrink-0 mt-0.5"
                            viewBox="0 0 16 16"
                            fill="currentColor"
                          >
                            <path
                              fillRule="evenodd"
                              d="M8 15A7 7 0 108 1a7 7 0 000 14zm.75-10.25a.75.75 0 00-1.5 0V8c0 .199.079.39.22.53l2 2a.75.75 0 101.06-1.06L8.75 7.69V4.75z"
                              clipRule="evenodd"
                            />
                          </svg>
                          <p className="text-xs text-text-muted leading-relaxed">
                            {s.when}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Actions — visible on hover */}
                    <div className="flex items-center gap-1 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onEvaluateSingle({
                            suggestionId: s.id,
                            runId: run.runId,
                            task: run.task,
                            model: run.model,
                            suggestion: s,
                            status: "pending",
                          });
                        }}
                        disabled={isRunning}
                        className="px-3 py-1.5 rounded-md text-xs font-medium border border-border text-text-secondary hover:text-accent hover:border-accent/40 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Evaluate
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteSuggestion(run.runId, s.id);
                        }}
                        disabled={isRunning || deleting.has(`${run.runId}:${s.id}`)}
                        className="p-1.5 rounded-md text-text-muted hover:text-error hover:bg-error/8 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        title="Delete suggestion"
                      >
                        <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="currentColor">
                          <path fillRule="evenodd" d="M5 3.25V4H2.75a.75.75 0 000 1.5h.3l.815 8.15A1.5 1.5 0 005.357 15h5.285a1.5 1.5 0 001.493-1.35l.815-8.15h.3a.75.75 0 000-1.5H11v-.75A2.25 2.25 0 008.75 1h-1.5A2.25 2.25 0 005 3.25zm2.25-.75a.75.75 0 00-.75.75V4h3v-.75a.75.75 0 00-.75-.75h-1.5zM6.05 6a.75.75 0 01.787.713l.275 5.5a.75.75 0 01-1.498.075l-.275-5.5A.75.75 0 016.05 6zm3.9 0a.75.75 0 01.712.787l-.275 5.5a.75.75 0 01-1.498-.075l.275-5.5A.75.75 0 019.95 6z" clipRule="evenodd" />
                        </svg>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
