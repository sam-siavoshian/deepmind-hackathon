"use client";

import type { AgentRunState } from "@/lib/types";

interface StatusBadgeProps {
  status: AgentRunState["status"];
  success?: boolean;
}

const statusConfig = {
  idle: {
    label: "Ready",
    dotClass: "bg-text-muted",
    textClass: "text-text-muted",
  },
  connecting: {
    label: "Connecting",
    dotClass: "bg-warning",
    textClass: "text-warning",
  },
  running: {
    label: "Running",
    dotClass: "bg-accent",
    textClass: "text-accent",
  },
  completed: {
    label: "Done",
    dotClass: "bg-success",
    textClass: "text-success",
  },
  error: {
    label: "Error",
    dotClass: "bg-error",
    textClass: "text-error",
  },
};

export default function StatusBadge({ status, success }: StatusBadgeProps) {
  const config =
    status === "completed" && success === false
      ? {
          label: "Partial",
          dotClass: "bg-warning",
          textClass: "text-warning",
        }
      : statusConfig[status];

  const isAnimated = status === "connecting" || status === "running";

  return (
    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-border bg-surface">
      <span
        className={`inline-flex h-2 w-2 rounded-full ${config.dotClass} ${
          isAnimated ? "animate-pulse" : ""
        }`}
      />
      <span className={`text-xs font-medium ${config.textClass}`}>
        {config.label}
      </span>
    </div>
  );
}
