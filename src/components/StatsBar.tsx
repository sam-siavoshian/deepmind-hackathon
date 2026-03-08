"use client";

import type { AgentRunState } from "@/lib/types";
import { formatDuration, formatTokenCount } from "@/lib/format";

interface StatsBarProps {
  status: AgentRunState["status"];
  elapsed: number;
  stepCount: number;
  maxSteps: number;
  timing: AgentRunState["timing"];
  usage: AgentRunState["usage"];
}

function StatPill({
  label,
  value,
  sub,
  icon,
}: {
  label: string;
  value: string;
  sub?: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white border border-border shadow-sm">
      <span className="text-text-muted flex-shrink-0">{icon}</span>
      <div className="flex flex-col min-w-0">
        <span className="text-[10px] font-medium text-text-muted leading-tight truncate">
          {label}
        </span>
        <div className="flex items-baseline gap-1">
          <span className="stat-value text-sm font-semibold text-foreground leading-tight">
            {value}
          </span>
          {sub && (
            <span className="text-[10px] font-mono text-text-muted">{sub}</span>
          )}
        </div>
      </div>
    </div>
  );
}

export default function StatsBar({
  status,
  elapsed,
  stepCount,
  maxSteps,
  timing,
  usage,
}: StatsBarProps) {
  const isRunning = status === "running" || status === "connecting";
  const wallClock = timing?.totalWallClockMs ?? elapsed;

  return (
    <div className="grid grid-cols-6 gap-2">
      <StatPill
        label="Wall clock"
        value={formatDuration(wallClock)}
        sub={isRunning ? "live" : undefined}
        icon={
          <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="currentColor">
            <path fillRule="evenodd" d="M8 15A7 7 0 108 1a7 7 0 000 14zm.75-10.25a.75.75 0 00-1.5 0V8c0 .199.079.39.22.53l2 2a.75.75 0 101.06-1.06L8.75 7.69V4.75z" clipRule="evenodd" />
          </svg>
        }
      />
      <StatPill
        label="Steps"
        value={`${stepCount}`}
        sub={`/ ${maxSteps}`}
        icon={
          <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="currentColor">
            <path d="M2 4.5A.5.5 0 012.5 4h11a.5.5 0 010 1h-11A.5.5 0 012 4.5zm0 3.5a.5.5 0 01.5-.5h7a.5.5 0 010 1h-7A.5.5 0 012 8zm0 3.5a.5.5 0 01.5-.5h9a.5.5 0 010 1h-9a.5.5 0 01-.5-.5z" />
          </svg>
        }
      />
      <StatPill
        label="Input tokens"
        value={usage ? formatTokenCount(usage.inputTokens) : "--"}
        icon={
          <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="currentColor">
            <path fillRule="evenodd" d="M2.75 2a.75.75 0 00-.75.75v10.5c0 .414.336.75.75.75h10.5a.75.75 0 00.75-.75V2.75a.75.75 0 00-.75-.75H2.75zM5 5.5a.5.5 0 01.5-.5h2a.5.5 0 010 1h-2a.5.5 0 01-.5-.5zm0 2.5a.5.5 0 01.5-.5h5a.5.5 0 010 1h-5A.5.5 0 015 8zm0 2.5a.5.5 0 01.5-.5h3a.5.5 0 010 1h-3a.5.5 0 01-.5-.5z" clipRule="evenodd" />
          </svg>
        }
      />
      <StatPill
        label="Output tokens"
        value={usage ? formatTokenCount(usage.outputTokens) : "--"}
        icon={
          <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="currentColor">
            <path fillRule="evenodd" d="M2.75 2a.75.75 0 00-.75.75v10.5c0 .414.336.75.75.75h10.5a.75.75 0 00.75-.75V2.75a.75.75 0 00-.75-.75H2.75zM5 5.5a.5.5 0 01.5-.5h5a.5.5 0 010 1h-5a.5.5 0 01-.5-.5zm0 2.5a.5.5 0 01.5-.5h2a.5.5 0 010 1h-2A.5.5 0 015 8zm0 2.5a.5.5 0 01.5-.5h4a.5.5 0 010 1h-4a.5.5 0 01-.5-.5z" clipRule="evenodd" />
          </svg>
        }
      />
      <StatPill
        label="Inference"
        value={
          timing?.inferenceTimeMs
            ? formatDuration(timing.inferenceTimeMs)
            : "--"
        }
        icon={
          <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="currentColor">
            <path d="M8 1a.75.75 0 01.75.75v1.5a.75.75 0 01-1.5 0v-1.5A.75.75 0 018 1zm0 10a3 3 0 100-6 3 3 0 000 6zm5.657-8.157a.75.75 0 010 1.06l-1.061 1.06a.75.75 0 11-1.06-1.06l1.06-1.06a.75.75 0 011.06 0zM15 8a.75.75 0 01-.75.75h-1.5a.75.75 0 010-1.5h1.5A.75.75 0 0115 8zm-2.343 5.657a.75.75 0 01-1.06 0l-1.06-1.06a.75.75 0 111.06-1.061l1.06 1.06a.75.75 0 010 1.06zM8 13a.75.75 0 01.75.75v1.5a.75.75 0 01-1.5 0v-1.5A.75.75 0 018 13zm-5.657-2.343a.75.75 0 010-1.06l1.06-1.061a.75.75 0 111.06 1.06l-1.06 1.06a.75.75 0 01-1.06 0zM3.25 8a.75.75 0 01-.75.75h-1.5a.75.75 0 010-1.5h1.5A.75.75 0 013.25 8zm.903-5.157a.75.75 0 011.06 0l1.06 1.06a.75.75 0 01-1.06 1.06l-1.06-1.06a.75.75 0 010-1.06z" />
          </svg>
        }
      />
      <StatPill
        label="Reasoning"
        value={usage ? formatTokenCount(usage.reasoningTokens) : "--"}
        sub="tkn"
        icon={
          <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="currentColor">
            <path d="M8 1C4.136 1 1 3.91 1 7.5S4.136 14 8 14c.69 0 1.36-.09 2-.26V15a.5.5 0 00.82.385l2.615-2.18A6.453 6.453 0 0015 7.5C15 3.91 11.864 1 8 1z" />
          </svg>
        }
      />
    </div>
  );
}
