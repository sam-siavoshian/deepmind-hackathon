"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import { useEvalStream } from "@/hooks/useEvalStream";
import { useEvalQueue } from "@/hooks/useEvalQueue";
import type { EvalSuggestionItem } from "@/lib/eval-types";
import SuggestionList from "@/components/SuggestionList";
import EvalRoom from "@/components/EvalRoom";
import EvalProgress from "@/components/EvalProgress";

export default function EvaluatePage() {
  const { state: evalState, elapsed, startEval, cancelEval, resetEval } =
    useEvalStream();
  const {
    queueState,
    startAll,
    startSingle,
    stopAll,
    resetQueue,
    registerStartEval,
  } = useEvalQueue();

  // Register the startEval function from the stream hook into the queue
  useEffect(() => {
    registerStartEval(startEval);
  }, [registerStartEval, startEval]);

  const isRunning =
    queueState.status === "running" ||
    evalState.status === "connecting" ||
    evalState.status === "running";

  const currentItem =
    queueState.currentIndex >= 0 && queueState.currentIndex < queueState.items.length
      ? queueState.items[queueState.currentIndex]
      : null;

  // Build set of evaluated suggestion IDs to remove from the list
  const evaluatedIds = useMemo(() => {
    const ids = new Set<string>();
    for (const item of queueState.items) {
      if (item.status === "completed" || item.status === "error") {
        ids.add(item.suggestionId);
      }
    }
    return ids;
  }, [queueState.items]);

  function handleEvaluateAll(items: EvalSuggestionItem[]) {
    resetEval();
    startAll(items);
  }

  function handleEvaluateSingle(item: EvalSuggestionItem) {
    resetEval();
    startSingle(item);
  }

  function handleStop() {
    cancelEval();
    stopAll();
  }

  function handleReset() {
    resetEval();
    resetQueue();
  }

  return (
    <div className="relative z-10 min-h-screen flex flex-col">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-border bg-background/80 backdrop-blur-sm sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <Link href="/">
            <div className="h-7 w-7 rounded-md bg-accent flex items-center justify-center hover:bg-accent-dim transition-colors">
              <span className="text-[10px] font-mono font-bold text-white tracking-tight">
                RL
              </span>
            </div>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="text-sm text-text-muted hover:text-foreground transition-colors"
            >
              Agent
            </Link>
            <span className="text-text-muted">/</span>
            <h1 className="text-sm font-semibold text-foreground">
              Evaluate
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/experience"
            className="text-xs text-text-secondary hover:text-accent transition-colors px-2.5 py-1.5 rounded-md border border-border hover:border-accent/40 hover:shadow-sm"
          >
            Trained Agent
          </Link>
          {isRunning && (
            <button
              onClick={handleStop}
              className="text-xs text-error hover:text-error/80 transition-colors px-2.5 py-1.5 rounded-md border border-error/30 hover:border-error/50"
            >
              Stop
            </button>
          )}
          {(queueState.status === "completed" ||
            queueState.status === "cancelled") && (
            <button
              onClick={handleReset}
              className="text-xs text-text-secondary hover:text-foreground transition-colors px-2.5 py-1.5 rounded-md border border-border hover:border-border-bright hover:shadow-sm"
            >
              Reset
            </button>
          )}
        </div>
      </header>

      {/* Running progress bar */}
      {isRunning && <div className="running-bar" />}

      {/* Main content */}
      <div className="flex-1 flex flex-col p-5 gap-4 overflow-auto max-w-5xl mx-auto w-full">
        {/* Progress bar (shown during/after evaluation) */}
        {queueState.status !== "idle" && (
          <EvalProgress
            items={queueState.items}
            currentIndex={queueState.currentIndex}
            verifiedCount={queueState.verifiedCount}
            status={queueState.status}
          />
        )}

        {/* Eval Room (shown when an evaluation is active) */}
        {currentItem && evalState.status !== "idle" && (
          <EvalRoom
            evalState={evalState}
            elapsed={elapsed}
            suggestionText={currentItem.suggestion.suggestion}
          />
        )}

        {/* Suggestion list (always shown, disabled during runs) */}
        <SuggestionList
          onEvaluateAll={handleEvaluateAll}
          onEvaluateSingle={handleEvaluateSingle}
          isRunning={isRunning}
          evaluatedIds={evaluatedIds}
        />
      </div>
    </div>
  );
}
