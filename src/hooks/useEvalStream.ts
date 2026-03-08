"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { parseSSEStream } from "@/lib/sse-client";
import type { AgentStep, Suggestion } from "@/lib/types";
import type {
  EvalRunState,
  VariantState,
  EvalSSEEvent,
  EvalResult,
} from "@/lib/eval-types";

const INITIAL_VARIANT: VariantState = {
  sessionId: null,
  liveViewUrl: null,
  pages: [],
  steps: [],
  status: "idle",
  metrics: null,
  error: null,
};

const INITIAL_STATE: EvalRunState = {
  status: "idle",
  control: { ...INITIAL_VARIANT },
  treatment: { ...INITIAL_VARIANT },
  result: null,
  error: null,
  startedAt: null,
};

function handleEvent(prev: EvalRunState, event: EvalSSEEvent): EvalRunState {
  switch (event.type) {
    case "eval_session_created":
      return {
        ...prev,
        status: "running",
        control: {
          ...prev.control,
          sessionId: event.control.sessionId,
          liveViewUrl: event.control.liveViewUrl,
          pages: event.control.pages || [],
          status: "running",
        },
        treatment: {
          ...prev.treatment,
          sessionId: event.treatment.sessionId,
          liveViewUrl: event.treatment.liveViewUrl,
          pages: event.treatment.pages || [],
          status: "running",
        },
      };

    case "eval_tabs_updated": {
      const variant = event.variant;
      return {
        ...prev,
        [variant]: {
          ...prev[variant],
          pages: event.pages || [],
        },
      };
    }

    case "eval_step_progress": {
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
      const variant = event.variant;
      return {
        ...prev,
        [variant]: {
          ...prev[variant],
          steps: [...prev[variant].steps, step],
        },
      };
    }

    case "eval_agent_completed": {
      const variant = event.variant;
      return {
        ...prev,
        [variant]: {
          ...prev[variant],
          status: "completed" as const,
          metrics: {
            success: event.success,
            message: event.message,
            wallClockMs: event.timing.totalWallClockMs,
            steps: event.totalActions,
            inputTokens: event.usage.inputTokens,
            outputTokens: event.usage.outputTokens,
            reasoningTokens: event.usage.reasoningTokens,
          },
        },
      };
    }

    case "eval_agent_error": {
      const variant = event.variant;
      return {
        ...prev,
        [variant]: {
          ...prev[variant],
          status: "error" as const,
          error: event.error,
        },
      };
    }

    case "eval_result":
      return {
        ...prev,
        status: "completed",
        result: event.result,
      };

    default:
      return prev;
  }
}

function endSessions(sessionIds: string[]) {
  const valid = sessionIds.filter((id) => id.length > 0);
  if (valid.length === 0) return;
  fetch("/api/end-session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionIds: valid }),
  }).catch(() => {});
}

export function useEvalStream() {
  const [state, setState] = useState<EvalRunState>(INITIAL_STATE);
  const [elapsed, setElapsed] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const onCompleteRef = useRef<((result: EvalResult | null) => void) | null>(
    null
  );
  const sessionIdsRef = useRef<string[]>([]);

  // Keep session IDs ref in sync with state
  useEffect(() => {
    const ids: string[] = [];
    if (state.control.sessionId) ids.push(state.control.sessionId);
    if (state.treatment.sessionId) ids.push(state.treatment.sessionId);
    if (ids.length > 0) sessionIdsRef.current = ids;
  }, [state.control.sessionId, state.treatment.sessionId]);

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

  // Fire onComplete callback when evaluation finishes
  useEffect(() => {
    if (
      (state.status === "completed" || state.status === "error") &&
      onCompleteRef.current
    ) {
      onCompleteRef.current(state.result);
      onCompleteRef.current = null;
    }
  }, [state.status, state.result]);

  const startEval = useCallback(
    async (
      task: string,
      model: string,
      suggestion: Suggestion,
      maxSteps: number,
      onComplete?: (result: EvalResult | null) => void
    ) => {
      if (abortRef.current) abortRef.current.abort();

      const controller = new AbortController();
      abortRef.current = controller;

      if (onComplete) {
        onCompleteRef.current = onComplete;
      }

      setState({
        ...INITIAL_STATE,
        status: "connecting",
        startedAt: Date.now(),
      });
      setElapsed(0);

      try {
        const response = await fetch("/api/run-evaluation", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ task, model, suggestion, maxSteps }),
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

        await parseSSEStream<EvalSSEEvent>(
          response,
          (event) => {
            console.log("[EvalStream] Event received:", event.type, event);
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

  const cancelEval = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (sessionIdsRef.current.length > 0) {
      endSessions(sessionIdsRef.current);
      sessionIdsRef.current = [];
    }
    onCompleteRef.current = null;
    setState((prev) => ({
      ...prev,
      status: prev.status === "idle" ? "idle" : "error",
      error: prev.status === "idle" ? null : "Cancelled by user",
    }));
  }, []);

  const resetEval = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (sessionIdsRef.current.length > 0) {
      endSessions(sessionIdsRef.current);
      sessionIdsRef.current = [];
    }
    onCompleteRef.current = null;
    setState(INITIAL_STATE);
    setElapsed(0);
  }, []);

  return { state, elapsed, startEval, cancelEval, resetEval };
}
