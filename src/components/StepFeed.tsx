"use client";

import { useEffect, useRef } from "react";
import type { AgentStep, AgentRunState } from "@/lib/types";
import StepCard from "./StepCard";

interface StepFeedProps {
  steps: AgentStep[];
  status: AgentRunState["status"];
}

export default function StepFeed({ steps, status }: StepFeedProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [steps.length]);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium text-text-secondary">
          Agent steps
        </span>
        {steps.length > 0 && (
          <span className="text-xs font-mono text-text-muted">
            {steps.length} step{steps.length !== 1 ? "s" : ""}
          </span>
        )}
      </div>

      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto space-y-1.5 pr-1 min-h-0"
      >
        {steps.length === 0 ? (
          /* Improvement 5: Better empty state */
          <div className="flex flex-col items-center justify-center h-full gap-3 py-8">
            {status === "running" || status === "connecting" ? (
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
                  Waiting for agent actions...
                </p>
              </>
            ) : (
              <>
                {/* Step illustration */}
                <div className="flex flex-col gap-1.5 w-48">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="flex items-center gap-2" style={{ opacity: 1 - i * 0.25 }}>
                      <div className="h-5 w-5 rounded bg-surface-raised border border-border flex items-center justify-center text-[9px] font-mono text-text-muted">
                        {i}
                      </div>
                      <div className="flex-1 h-2.5 rounded-full bg-surface-raised" />
                    </div>
                  ))}
                </div>
                <p className="text-xs text-text-muted text-center mt-1">
                  Each action the agent takes will be logged here
                </p>
              </>
            )}
          </div>
        ) : (
          steps.map((step) => (
            <StepCard
              key={step.index}
              step={step}
              isLatest={step.index === steps[steps.length - 1].index}
            />
          ))
        )}

        {/* Running indicator at bottom */}
        {status === "running" && steps.length > 0 && (
          <div className="flex items-center gap-2 py-2 px-3">
            <div className="flex gap-1">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-1 w-1 rounded-full bg-accent"
                  style={{
                    animation: "pulse 1.4s ease-in-out infinite",
                    animationDelay: `${i * 0.16}s`,
                  }}
                />
              ))}
            </div>
            <span className="text-xs text-text-muted">
              Agent is working...
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
