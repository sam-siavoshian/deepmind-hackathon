"use client";

import type { EvalRunState } from "@/lib/eval-types";
import { formatDuration, formatTokenCount } from "@/lib/format";
import SessionViewer from "./SessionViewer";
import StepFeed from "./StepFeed";

interface EvalRoomProps {
  evalState: EvalRunState;
  elapsed: number;
  suggestionText: string;
}

function CompactStats({
  wallClock,
  stepCount,
  tokens,
  isRunning,
}: {
  wallClock: number;
  stepCount: number;
  tokens: { input: number; output: number } | null;
  isRunning: boolean;
}) {
  return (
    <div className="grid grid-cols-3 gap-1.5">
      <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-md bg-surface">
        <svg
          className="h-3 w-3 text-text-muted flex-shrink-0"
          viewBox="0 0 16 16"
          fill="currentColor"
        >
          <path
            fillRule="evenodd"
            d="M8 15A7 7 0 108 1a7 7 0 000 14zm.75-10.25a.75.75 0 00-1.5 0V8c0 .199.079.39.22.53l2 2a.75.75 0 101.06-1.06L8.75 7.69V4.75z"
            clipRule="evenodd"
          />
        </svg>
        <div className="min-w-0">
          <span className="text-[10px] text-text-muted block leading-tight">
            Time
          </span>
          <span className="stat-value text-xs font-semibold text-foreground leading-tight">
            {formatDuration(wallClock)}
          </span>
          {isRunning && (
            <span className="text-[9px] text-text-muted ml-1">live</span>
          )}
        </div>
      </div>
      <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-md bg-surface">
        <svg
          className="h-3 w-3 text-text-muted flex-shrink-0"
          viewBox="0 0 16 16"
          fill="currentColor"
        >
          <path d="M2 4.5A.5.5 0 012.5 4h11a.5.5 0 010 1h-11A.5.5 0 012 4.5zm0 3.5a.5.5 0 01.5-.5h7a.5.5 0 010 1h-7A.5.5 0 012 8zm0 3.5a.5.5 0 01.5-.5h9a.5.5 0 010 1h-9a.5.5 0 01-.5-.5z" />
        </svg>
        <div className="min-w-0">
          <span className="text-[10px] text-text-muted block leading-tight">
            Steps
          </span>
          <span className="stat-value text-xs font-semibold text-foreground leading-tight">
            {stepCount}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-md bg-surface">
        <svg
          className="h-3 w-3 text-text-muted flex-shrink-0"
          viewBox="0 0 16 16"
          fill="currentColor"
        >
          <path
            fillRule="evenodd"
            d="M2.75 2a.75.75 0 00-.75.75v10.5c0 .414.336.75.75.75h10.5a.75.75 0 00.75-.75V2.75a.75.75 0 00-.75-.75H2.75zM5 5.5a.5.5 0 01.5-.5h2a.5.5 0 010 1h-2a.5.5 0 01-.5-.5zm0 2.5a.5.5 0 01.5-.5h5a.5.5 0 010 1h-5A.5.5 0 015 8zm0 2.5a.5.5 0 01.5-.5h3a.5.5 0 010 1h-3a.5.5 0 01-.5-.5z"
            clipRule="evenodd"
          />
        </svg>
        <div className="min-w-0">
          <span className="text-[10px] text-text-muted block leading-tight">
            Tokens
          </span>
          <span className="stat-value text-xs font-semibold text-foreground leading-tight">
            {tokens
              ? formatTokenCount(tokens.input + tokens.output)
              : "--"}
          </span>
        </div>
      </div>
    </div>
  );
}

function ScoreBadge({ score }: { score: number }) {
  const color =
    score > 0
      ? "text-success bg-success/10"
      : score < 0
        ? "text-error bg-error/10"
        : "text-text-muted bg-surface-raised";
  const sign = score > 0 ? "+" : "";

  return (
    <span
      className={`inline-flex items-center px-2 py-1 rounded-md text-sm font-mono font-bold ${color}`}
    >
      {sign}{score}
    </span>
  );
}

function ScoreBreakdown({
  breakdown,
}: {
  breakdown: { successBonus: number; speedDelta: number; stepDelta: number; tokenDelta: number };
}) {
  const items = [
    { label: "Success", value: breakdown.successBonus, max: 50 },
    { label: "Speed", value: breakdown.speedDelta, max: 25 },
    { label: "Steps", value: breakdown.stepDelta, max: 15 },
    { label: "Tokens", value: breakdown.tokenDelta, max: 10 },
  ];

  return (
    <div className="flex gap-3 mt-2">
      {items.map((item) => {
        const color =
          item.value > 0
            ? "text-success"
            : item.value < 0
              ? "text-error"
              : "text-text-muted";
        const sign = item.value > 0 ? "+" : "";
        return (
          <div key={item.label} className="flex items-center gap-1">
            <span className="text-[10px] text-text-muted">{item.label}</span>
            <span className={`text-[11px] font-mono font-semibold ${color}`}>
              {sign}{item.value}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function VerdictBanner({
  evalState,
}: {
  evalState: EvalRunState;
}) {
  if (!evalState.result) return null;

  const { verdict, reasons, score } = evalState.result;

  const config = {
    treatment_wins: {
      bg: "bg-success/8 border-success/30",
      icon: "text-success",
      label: "Suggestion improved performance",
      iconPath:
        "M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z",
    },
    control_wins: {
      bg: "bg-error/8 border-error/30",
      icon: "text-error",
      label: "Baseline performed better",
      iconPath:
        "M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z",
    },
    inconclusive: {
      bg: "bg-surface-raised border-border",
      icon: "text-text-muted",
      label: "Inconclusive",
      iconPath:
        "M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-8-3a1 1 0 00-.867.5 1 1 0 11-1.731-1A3 3 0 0113 8a3.001 3.001 0 01-2 2.83V11a1 1 0 11-2 0v-1a1 1 0 011-1 1 1 0 100-2zm0 8a1 1 0 100-2 1 1 0 000 2z",
    },
  };

  const c = config[verdict];

  return (
    <div
      className={`rounded-lg border p-4 ${c.bg} animate-slide-in`}
    >
      <div className="flex items-center gap-3">
        <svg
          className={`h-5 w-5 ${c.icon} flex-shrink-0`}
          viewBox="0 0 20 20"
          fill="currentColor"
        >
          <path fillRule="evenodd" d={c.iconPath} clipRule="evenodd" />
        </svg>
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold text-foreground">{c.label}</p>
            <ScoreBadge score={score.total} />
          </div>
          <p className="text-xs text-text-secondary mt-0.5">
            {reasons.join(". ")}
          </p>
          <ScoreBreakdown breakdown={score.breakdown} />
        </div>
      </div>
    </div>
  );
}

export default function EvalRoom({
  evalState,
  elapsed,
  suggestionText,
}: EvalRoomProps) {
  const { control, treatment, status } = evalState;
  const isRunning = status === "running" || status === "connecting";

  const controlWallClock =
    control.metrics?.wallClockMs ?? (control.status === "running" ? elapsed : 0);
  const treatmentWallClock =
    treatment.metrics?.wallClockMs ??
    (treatment.status === "running" ? elapsed : 0);

  // Map variant status to AgentRunState status for reused components
  const mapStatus = (
    variantStatus: string,
    parentStatus: string
  ): "idle" | "connecting" | "running" | "completed" | "error" => {
    if (parentStatus === "connecting") return "connecting";
    if (variantStatus === "running") return "running";
    if (variantStatus === "completed") return "completed";
    if (variantStatus === "error") return "error";
    return "idle";
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Suggestion being tested — compact inline banner */}
      <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-accent/5 border border-accent/15">
        <svg className="h-3.5 w-3.5 text-accent flex-shrink-0" viewBox="0 0 16 16" fill="currentColor">
          <path d="M8 1a5 5 0 00-3.177 8.871c.572.46.977 1.016.977 1.629v.5a1.5 1.5 0 001.5 1.5h1.4a1.5 1.5 0 001.5-1.5v-.5c0-.613.405-1.17.977-1.629A5 5 0 008 1zM7 13.5a.5.5 0 01.5-.5h1a.5.5 0 010 1h-1a.5.5 0 01-.5-.5z" />
        </svg>
        <span className="text-xs text-foreground leading-snug truncate">
          {suggestionText}
        </span>
      </div>

      {/* Side-by-side panels with VS divider */}
      <div className="relative grid grid-cols-2 gap-4">
        {/* VS badge — centered on the gap */}
        <div className="absolute left-1/2 top-6 -translate-x-1/2 z-10">
          <span className="text-[10px] font-bold text-text-muted bg-surface-raised border border-border px-2 py-0.5 rounded-full uppercase tracking-wider">
            vs
          </span>
        </div>

        {/* Baseline */}
        <div className="card-raised p-3 flex flex-col gap-2 opacity-90">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-text-secondary bg-surface-raised px-2 py-0.5 rounded-full uppercase tracking-wider">
              <svg className="h-2.5 w-2.5" viewBox="0 0 16 16" fill="currentColor">
                <path d="M8 1a7 7 0 100 14A7 7 0 008 1zm0 1.5a5.5 5.5 0 110 11 5.5 5.5 0 010-11z" />
              </svg>
              Baseline
            </span>
          </div>
          <div className="rounded-lg overflow-hidden min-h-[180px] relative">
            <SessionViewer
              liveViewUrl={control.liveViewUrl}
              pages={control.pages}
              status={mapStatus(control.status, status)}
              sessionId={control.sessionId}
            />
          </div>
          <CompactStats
            wallClock={controlWallClock}
            stepCount={control.steps.length}
            tokens={
              control.metrics
                ? {
                    input: control.metrics.inputTokens,
                    output: control.metrics.outputTokens,
                  }
                : null
            }
            isRunning={control.status === "running"}
          />
          <div className="max-h-[180px] overflow-hidden">
            <StepFeed
              steps={control.steps}
              status={mapStatus(control.status, status)}
            />
          </div>
        </div>

        {/* With Suggestion — accent left border */}
        <div className="card-raised p-3 flex flex-col gap-2 border-l-2 border-l-accent">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-accent bg-accent/8 px-2 py-0.5 rounded-full uppercase tracking-wider">
              <svg className="h-2.5 w-2.5" viewBox="0 0 16 16" fill="currentColor">
                <path d="M5.56 1.14a.75.75 0 01.62.53L8.05 8H12a.75.75 0 01.59 1.22l-5.5 7a.75.75 0 01-1.38-.58L7.58 9H3.75a.75.75 0 01-.59-1.22l5.5-7a.75.75 0 01-.1-.64z" />
              </svg>
              With Suggestion
            </span>
          </div>
          <div className="rounded-lg overflow-hidden min-h-[180px] relative">
            <SessionViewer
              liveViewUrl={treatment.liveViewUrl}
              pages={treatment.pages}
              status={mapStatus(treatment.status, status)}
              sessionId={treatment.sessionId}
            />
          </div>
          <CompactStats
            wallClock={treatmentWallClock}
            stepCount={treatment.steps.length}
            tokens={
              treatment.metrics
                ? {
                    input: treatment.metrics.inputTokens,
                    output: treatment.metrics.outputTokens,
                  }
                : null
            }
            isRunning={treatment.status === "running"}
          />
          <div className="max-h-[180px] overflow-hidden">
            <StepFeed
              steps={treatment.steps}
              status={mapStatus(treatment.status, status)}
            />
          </div>
        </div>
      </div>

      {/* Verdict banner */}
      <VerdictBanner evalState={evalState} />
    </div>
  );
}
