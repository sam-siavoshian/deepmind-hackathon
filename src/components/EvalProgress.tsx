"use client";

import type { EvalSuggestionItem } from "@/lib/eval-types";

interface EvalProgressProps {
  items: EvalSuggestionItem[];
  currentIndex: number;
  verifiedCount: number;
  status: "idle" | "running" | "completed" | "cancelled";
}

const verdictConfig = {
  treatment_wins: {
    label: "Verified",
    bg: "bg-success/10 text-success",
  },
  control_wins: {
    label: "Rejected",
    bg: "bg-error/10 text-error",
  },
  inconclusive: {
    label: "Inconclusive",
    bg: "bg-surface-raised text-text-muted",
  },
};

export default function EvalProgress({
  items,
  currentIndex,
  verifiedCount,
  status,
}: EvalProgressProps) {
  const completed = items.filter(
    (it) => it.status === "completed" || it.status === "error"
  ).length;
  const total = items.length;
  const progress = total > 0 ? (completed / total) * 100 : 0;

  return (
    <div className="card p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-text-secondary">
            Evaluation progress
          </span>
          {status === "running" && (
            <span className="flex items-center gap-1 text-[10px] font-medium text-accent bg-accent/8 px-1.5 py-0.5 rounded">
              <span className="h-1.5 w-1.5 rounded-full bg-accent animate-pulse" />
              Running
            </span>
          )}
          {status === "completed" && (
            <span className="text-[10px] font-medium text-success bg-success/8 px-1.5 py-0.5 rounded">
              Complete
            </span>
          )}
          {status === "cancelled" && (
            <span className="text-[10px] font-medium text-warning bg-warning/8 px-1.5 py-0.5 rounded">
              Cancelled
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 text-xs font-mono text-text-muted">
          <span>
            {completed} / {total}
          </span>
          {verifiedCount > 0 && (
            <span className="text-success font-semibold">
              {verifiedCount} verified
            </span>
          )}
        </div>
      </div>

      {/* Progress bar */}
      <div className="w-full h-1.5 rounded-full bg-surface-raised overflow-hidden mb-3">
        <div
          className="h-full rounded-full bg-accent transition-all duration-500 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Result list */}
      {completed > 0 && (
        <div className="space-y-1">
          {items
            .filter((it) => it.status === "completed" || it.status === "error")
            .map((item) => (
              <div
                key={item.suggestionId}
                className="flex items-center justify-between py-1.5 px-2 rounded-md bg-surface"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`flex-shrink-0 text-[9px] font-semibold px-1.5 py-0.5 rounded-full ${
                      item.suggestion.category === "speed"
                        ? "bg-accent/10 text-accent"
                        : "bg-warning/10 text-warning"
                    }`}
                  >
                    {item.suggestion.category === "speed" ? "Speed" : "Accuracy"}
                  </span>
                  <span className="text-xs text-foreground truncate">
                    {item.suggestion.suggestion}
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  {item.status === "error" ? (
                    <span className="text-[10px] font-medium bg-error/10 text-error px-1.5 py-0.5 rounded">
                      Error
                    </span>
                  ) : item.result ? (
                    <>
                      <span
                        className={`text-[11px] font-mono font-bold px-1.5 py-0.5 rounded ${
                          item.result.score.total > 0
                            ? "text-success bg-success/10"
                            : item.result.score.total < 0
                              ? "text-error bg-error/10"
                              : "text-text-muted bg-surface-raised"
                        }`}
                      >
                        {item.result.score.total > 0 ? "+" : ""}
                        {item.result.score.total}
                      </span>
                      <span
                        className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
                          verdictConfig[item.result.verdict].bg
                        }`}
                      >
                        {verdictConfig[item.result.verdict].label}
                      </span>
                    </>
                  ) : null}
                </div>
              </div>
            ))}
        </div>
      )}

      {/* Current item indicator */}
      {status === "running" && currentIndex >= 0 && currentIndex < total && (
        <div className="mt-2 text-xs text-text-muted">
          Evaluating:{" "}
          <span className="text-foreground font-medium">
            {items[currentIndex]?.suggestion.suggestion}
          </span>
        </div>
      )}
    </div>
  );
}
