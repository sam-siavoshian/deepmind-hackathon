"use client";

import { useState, useRef, useCallback } from "react";
import type { EvalSuggestionItem, EvalResult, VerifiedSuggestion } from "@/lib/eval-types";
import type { Suggestion } from "@/lib/types";
import { DEFAULT_MAX_STEPS } from "@/lib/constants";

interface EvalQueueState {
  status: "idle" | "running" | "completed" | "cancelled";
  items: EvalSuggestionItem[];
  currentIndex: number;
  verifiedCount: number;
}

const INITIAL_STATE: EvalQueueState = {
  status: "idle",
  items: [],
  currentIndex: -1,
  verifiedCount: 0,
};

export function useEvalQueue() {
  const [queueState, setQueueState] = useState<EvalQueueState>(INITIAL_STATE);
  const cancelledRef = useRef(false);
  // Store the startEval function from useEvalStream to be called externally
  const startEvalFnRef = useRef<
    | ((
        task: string,
        model: string,
        suggestion: Suggestion,
        maxSteps: number,
        onComplete?: (result: EvalResult | null) => void
      ) => Promise<void>)
    | null
  >(null);

  const registerStartEval = useCallback(
    (
      fn: (
        task: string,
        model: string,
        suggestion: Suggestion,
        maxSteps: number,
        onComplete?: (result: EvalResult | null) => void
      ) => Promise<void>
    ) => {
      startEvalFnRef.current = fn;
    },
    []
  );

  const deleteSuggestionFromDisk = useCallback(
    async (runId: string, suggestionId: string) => {
      try {
        await fetch("/api/suggestions", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ runId, suggestionId }),
        });
      } catch {
        console.error("[EvalQueue] Failed to delete suggestion from disk");
      }
    },
    []
  );

  const saveVerifiedSuggestion = useCallback(
    async (item: EvalSuggestionItem, result: EvalResult) => {
      const verified: VerifiedSuggestion = {
        id: item.suggestionId,
        suggestion: item.suggestion,
        task: item.task,
        model: item.model,
        controlMetrics: result.controlMetrics,
        treatmentMetrics: result.treatmentMetrics,
        verdict: result.verdict,
        reasons: result.reasons,
        score: result.score,
        verifiedAt: new Date().toISOString(),
      };

      try {
        await fetch("/api/verified-suggestions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(verified),
        });

        // Auto-sync to ChromaDB so the experience layer stays updated
        fetch("/api/experience/sync", { method: "POST" }).catch(() => {
          console.error("[EvalQueue] Failed to sync to ChromaDB");
        });
      } catch {
        // Non-critical — log but don't fail
        console.error("[EvalQueue] Failed to save verified suggestion");
      }
    },
    []
  );

  const runNext = useCallback(
    async (items: EvalSuggestionItem[], index: number) => {
      if (cancelledRef.current || index >= items.length) {
        setQueueState((prev) => ({
          ...prev,
          status: cancelledRef.current ? "cancelled" : "completed",
        }));
        return;
      }

      const item = items[index];

      setQueueState((prev) => ({
        ...prev,
        currentIndex: index,
        items: prev.items.map((it, i) =>
          i === index ? { ...it, status: "running" as const } : it
        ),
      }));

      if (!startEvalFnRef.current) {
        console.error("[EvalQueue] startEval not registered");
        return;
      }

      await startEvalFnRef.current(
        item.task,
        item.model,
        item.suggestion,
        DEFAULT_MAX_STEPS,
        async (result: EvalResult | null) => {
          const newStatus = result ? "completed" : "error";

          // Save verified suggestion if treatment wins
          if (result?.verdict === "treatment_wins") {
            await saveVerifiedSuggestion(
              { ...item, result },
              result
            );
            setQueueState((prev) => ({
              ...prev,
              verifiedCount: prev.verifiedCount + 1,
            }));
          }

          // Always remove the evaluated suggestion from disk
          await deleteSuggestionFromDisk(item.runId, item.suggestionId);

          setQueueState((prev) => ({
            ...prev,
            items: prev.items.map((it, i) =>
              i === index
                ? { ...it, status: newStatus as "completed" | "error", result: result ?? undefined }
                : it
            ),
          }));

          // Run next after a small delay to let UI update
          setTimeout(() => runNext(items, index + 1), 1000);
        }
      );
    },
    [saveVerifiedSuggestion, deleteSuggestionFromDisk]
  );

  const startAll = useCallback(
    (items: EvalSuggestionItem[]) => {
      cancelledRef.current = false;
      setQueueState({
        status: "running",
        items: items.map((it) => ({ ...it, status: "pending" as const })),
        currentIndex: 0,
        verifiedCount: 0,
      });
      runNext(items, 0);
    },
    [runNext]
  );

  const startSingle = useCallback(
    (item: EvalSuggestionItem) => {
      cancelledRef.current = false;
      setQueueState({
        status: "running",
        items: [{ ...item, status: "pending" as const }],
        currentIndex: 0,
        verifiedCount: 0,
      });
      runNext([item], 0);
    },
    [runNext]
  );

  const stopAll = useCallback(() => {
    cancelledRef.current = true;
    setQueueState((prev) => ({
      ...prev,
      status: "cancelled",
    }));
  }, []);

  const resetQueue = useCallback(() => {
    cancelledRef.current = true;
    setQueueState(INITIAL_STATE);
  }, []);

  return {
    queueState,
    startAll,
    startSingle,
    stopAll,
    resetQueue,
    registerStartEval,
  };
}
