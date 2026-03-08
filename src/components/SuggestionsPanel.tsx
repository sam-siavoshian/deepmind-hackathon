"use client";

import { useEffect, useRef } from "react";
import type { ObserverState } from "@/lib/types";
import { formatDuration } from "@/lib/format";

interface SuggestionsPanelProps {
  observerState: ObserverState;
}

export default function SuggestionsPanel({
  observerState,
}: SuggestionsPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { status, suggestions, error } = observerState;

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [suggestions.length]);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-text-secondary">
            Observer notes
          </span>
          <ObserverStatusDot status={status} />
        </div>
        {suggestions.length > 0 && (
          <span className="text-xs font-mono text-text-muted">
            {suggestions.length} suggestion
            {suggestions.length !== 1 ? "s" : ""}
          </span>
        )}
      </div>

      {error && (
        <div className="rounded-lg px-3 py-2 text-xs border-l-2 border-l-error bg-surface-raised text-foreground mb-2">
          {error}
        </div>
      )}

      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto space-y-1.5 pr-1 min-h-0"
      >
        {suggestions.length === 0 ? (
          /* Improvement 5: Better empty state */
          <div className="flex flex-col items-center justify-center h-full gap-3 py-8">
            {status === "observing" ? (
              <>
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
                <p className="text-sm text-text-muted">
                  Watching for improvements...
                </p>
              </>
            ) : status === "starting" ? (
              <>
                <div className="flex gap-1.5">
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className="h-2 w-2 rounded-full bg-warning"
                      style={{
                        animation: "pulse 1.4s ease-in-out infinite",
                        animationDelay: `${i * 0.16}s`,
                      }}
                    />
                  ))}
                </div>
                <p className="text-sm text-text-muted">
                  Starting screen share...
                </p>
              </>
            ) : (
              <>
                {/* Lightbulb icon */}
                <div className="h-10 w-10 rounded-lg bg-surface-raised border border-border flex items-center justify-center">
                  <svg className="h-5 w-5 text-text-muted" viewBox="0 0 20 20" fill="currentColor">
                    <path d="M10 1a6 6 0 00-3.815 10.631C7.237 12.5 8 13.443 8 14.456v.044a2 2 0 002 2 2 2 0 002-2v-.044c0-1.013.762-1.957 1.815-2.825A6 6 0 0010 1zM8.5 17.5a.5.5 0 01.5-.5h2a.5.5 0 010 1H9a.5.5 0 01-.5-.5z" />
                  </svg>
                </div>
                <div className="text-center">
                  <p className="text-xs text-text-muted">
                    AI observer will suggest speed and accuracy improvements during runs
                  </p>
                </div>
              </>
            )}
          </div>
        ) : (
          suggestions.map((s) => (
            <div
              key={s.id}
              className="step-card-enter bg-white border border-border rounded-lg p-3 shadow-sm"
            >
              <div className="flex items-start gap-2">
                <div
                  className={`flex-shrink-0 mt-0.5 h-5 w-5 rounded flex items-center justify-center text-[10px] font-bold ${
                    s.category === "speed"
                      ? "bg-accent/10 text-accent"
                      : "bg-warning/10 text-warning"
                  }`}
                >
                  {s.category === "speed" ? "S" : "A"}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <span
                      className={`text-[11px] font-semibold ${
                        s.category === "speed"
                          ? "text-accent"
                          : "text-warning"
                      }`}
                    >
                      {s.category}
                    </span>
                    <span className="text-[10px] font-mono text-text-muted flex-shrink-0">
                      @ {formatDuration(s.elapsedMs)}
                    </span>
                  </div>
                  <p className="text-sm text-foreground leading-snug">
                    {s.suggestion}
                  </p>
                  {s.how && (
                    <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                      <span className="text-text-muted font-medium">How: </span>
                      {s.how}
                    </p>
                  )}
                  {s.when && (
                    <p className="text-xs text-text-muted mt-0.5 leading-relaxed">
                      <span className="font-medium">When: </span>
                      {s.when}
                    </p>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function ObserverStatusDot({
  status,
}: {
  status: ObserverState["status"];
}) {
  const config = {
    idle: { color: "bg-text-muted", animate: false },
    starting: { color: "bg-warning", animate: true },
    observing: { color: "bg-accent", animate: true },
    stopped: { color: "bg-text-muted", animate: false },
    error: { color: "bg-error", animate: false },
  };

  const c = config[status];

  return (
    <span
      className={`inline-flex h-2 w-2 rounded-full ${c.color} ${
        c.animate ? "animate-pulse" : ""
      }`}
    />
  );
}
