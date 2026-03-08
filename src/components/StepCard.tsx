"use client";

import type { AgentStep } from "@/lib/types";
import { formatDuration, formatStepType, stepTypeColor } from "@/lib/format";

interface StepCardProps {
  step: AgentStep;
  isLatest: boolean;
}

export default function StepCard({ step, isLatest }: StepCardProps) {
  const typeLabel = formatStepType(step.type);
  const typeColor = stepTypeColor(step.type);

  return (
    <div
      className={`step-card-enter bg-white border rounded-lg p-3 transition-all shadow-sm ${
        isLatest ? "border-accent/40 shadow-md shadow-accent/5" : "border-border"
      }`}
    >
      <div className="flex items-start gap-3">
        {/* Step number */}
        <div className="flex-shrink-0 flex items-center justify-center h-7 w-7 rounded-md bg-surface-raised border border-border text-xs font-mono font-medium text-text-muted">
          {step.index}
        </div>

        <div className="flex-1 min-w-0">
          {/* Header: type badge + timing */}
          <div className="flex items-center justify-between gap-2 mb-1">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex px-2 py-0.5 rounded text-[11px] font-semibold ${typeColor}`}
              >
                {typeLabel}
              </span>
              {step.taskCompleted && (
                <span className="inline-flex px-1.5 py-0.5 rounded text-[11px] font-medium bg-success/10 text-success">
                  Done
                </span>
              )}
            </div>
            <div className="flex items-center gap-3 text-[11px] font-mono text-text-muted flex-shrink-0">
              <span>{formatDuration(step.stepDurationMs)}</span>
              <span className="text-border-bright">|</span>
              <span>{formatDuration(step.totalElapsedMs)}</span>
            </div>
          </div>

          {/* Action description */}
          {step.action && (
            <p className="text-sm text-text-secondary leading-relaxed truncate">
              {step.action}
            </p>
          )}

          {/* Reasoning (collapsed) */}
          {step.reasoning && (
            <p className="text-xs text-text-muted mt-1 leading-relaxed line-clamp-2">
              {step.reasoning}
            </p>
          )}

          {/* Page URL */}
          {step.pageUrl && (
            <p className="text-[11px] text-text-muted/60 font-mono mt-1 truncate">
              {step.pageUrl}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
