"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import type { AgentRunState, SSEEvent, AgentStep } from "@/lib/types";
import { parseSSEStream } from "@/lib/sse-client";

const INITIAL_STATE: AgentRunState = {
  status: "idle",
  sessionId: null,
  liveViewUrl: null,
  pages: [],
  steps: [],
  currentStepIndex: 0,
  error: null,
  result: null,
  timing: null,
  usage: null,
  startedAt: null,
};

function endSessions(sessionIds: string[]) {
  const valid = sessionIds.filter((id) => id.length > 0);
  if (valid.length === 0) return;
  fetch("/api/end-session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionIds: valid }),
  }).catch(() => {});
}

export function useAgentStream() {
  const [state, setState] = useState<AgentRunState>(INITIAL_STATE);
  const [elapsed, setElapsed] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sessionIdRef = useRef<string | null>(null);

  // Keep session ID ref in sync with state
  useEffect(() => {
    if (state.sessionId) sessionIdRef.current = state.sessionId;
  }, [state.sessionId]);

  // Live wall clock timer
  useEffect(() => {
    if (state.status === "running" && state.startedAt) {
      timerRef.current = setInterval(() => {
        setElapsed(Date.now() - state.startedAt!);
      }, 100);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [state.status, state.startedAt]);

  const startRun = useCallback(
    async (task: string, model: string, maxSteps?: number) => {
      // Abort any existing run
      if (abortRef.current) abortRef.current.abort();

      const controller = new AbortController();
      abortRef.current = controller;

      setState({
        ...INITIAL_STATE,
        status: "connecting",
        startedAt: Date.now(),
      });
      setElapsed(0);

      try {
        const response = await fetch("/api/run-agent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ task, model, maxSteps }),
          signal: controller.signal,
        });

        if (!response.ok) {
          const err = await response.json().catch(() => ({
            error: "Request failed",
          }));
          setState((prev) => ({
            ...prev,
            status: "error",
            error: err.error || `HTTP ${response.status}`,
          }));
          return;
        }

        await parseSSEStream(
          response,
          (event: SSEEvent) => {
            setState((prev) => handleEvent(prev, event));
          },
          controller.signal
        );
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setState((prev) => ({
          ...prev,
          status: "error",
          error: err instanceof Error ? err.message : String(err),
        }));
      }
    },
    []
  );

  const cancelRun = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (sessionIdRef.current) {
      endSessions([sessionIdRef.current]);
      sessionIdRef.current = null;
    }
    setState((prev) => ({
      ...prev,
      status: prev.status === "idle" ? "idle" : "error",
      error:
        prev.status === "idle" ? null : "Cancelled by user",
    }));
  }, []);

  const resetRun = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (sessionIdRef.current) {
      endSessions([sessionIdRef.current]);
      sessionIdRef.current = null;
    }
    setState(INITIAL_STATE);
    setElapsed(0);
  }, []);

  return { state, elapsed, startRun, cancelRun, resetRun };
}

function handleEvent(
  prev: AgentRunState,
  event: SSEEvent
): AgentRunState {
  switch (event.type) {
    case "session_created":
      return {
        ...prev,
        sessionId: event.sessionId,
        liveViewUrl: event.liveViewUrl,
        pages: event.pages || [],
      };

    case "tabs_updated":
      return {
        ...prev,
        pages: event.pages || [],
      };

    case "agent_started":
      return {
        ...prev,
        status: "running",
      };

    case "step_progress": {
      const step: AgentStep = {
        index: event.stepIndex,
        type: event.action.type,
        reasoning: event.action.reasoning,
        action: event.action.action,
        pageUrl: event.action.pageUrl,
        taskCompleted: event.action.taskCompleted,
        stepDurationMs: event.timing.stepDurationMs,
        totalElapsedMs: event.timing.totalElapsedMs,
        timestamp: event.timestamp,
      };
      return {
        ...prev,
        steps: [...prev.steps, step],
        currentStepIndex: event.stepIndex,
      };
    }

    case "agent_completed":
      return {
        ...prev,
        status: "completed",
        result: {
          success: event.success,
          message: event.message,
        },
        timing: {
          totalWallClockMs: event.timing.totalWallClockMs,
          inferenceTimeMs: event.timing.inferenceTimeMs,
        },
        usage: {
          inputTokens: event.usage.inputTokens,
          outputTokens: event.usage.outputTokens,
          reasoningTokens: event.usage.reasoningTokens,
          cachedInputTokens: event.usage.cachedInputTokens,
        },
      };

    case "agent_error":
      return {
        ...prev,
        status: "error",
        error: event.error,
      };

    default:
      return prev;
  }
}
