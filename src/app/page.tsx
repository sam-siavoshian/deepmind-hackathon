"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useAgentStream } from "@/hooks/useAgentStream";
import { useObserver } from "@/hooks/useObserver";
import StatusBadge from "@/components/StatusBadge";
import TaskInput from "@/components/TaskInput";
import SessionViewer from "@/components/SessionViewer";
import StatsBar from "@/components/StatsBar";
import StepFeed from "@/components/StepFeed";
import SuggestionsPanel from "@/components/SuggestionsPanel";
import { DEFAULT_MAX_STEPS } from "@/lib/constants";

export default function Home() {
  const { state, elapsed, startRun, cancelRun, resetRun } = useAgentStream();
  const {
    observerState,
    startObserver,
    stopObserver,
    resetObserver,
    updateSteps,
  } = useObserver();
  const [maxSteps, setMaxSteps] = useState(DEFAULT_MAX_STEPS);

  // Track the current run's task + model for the observer
  const runInfoRef = useRef<{ task: string; model: string }>({
    task: "",
    model: "",
  });

  const isRunning =
    state.status === "running" || state.status === "connecting";

  // Auto-start observer as soon as we receive the live view URL (don't wait for "running")
  useEffect(() => {
    if (state.liveViewUrl && observerState.status === "idle") {
      const runId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      startObserver(
        runId,
        runInfoRef.current.task,
        runInfoRef.current.model,
        state.liveViewUrl
      );
    }
  }, [state.liveViewUrl, observerState.status, startObserver]);

  // Feed agent steps to observer whenever they change
  useEffect(() => {
    if (observerState.status === "observing" && state.steps.length > 0) {
      updateSteps(state.steps);
    }
  }, [state.steps, observerState.status, updateSteps]);

  // Auto-stop observer when agent completes or errors (with grace period for pending clips)
  useEffect(() => {
    if (
      (state.status === "completed" || state.status === "error") &&
      (observerState.status === "observing" || observerState.status === "starting")
    ) {
      const timer = setTimeout(() => {
        stopObserver();
      }, 8000);
      return () => clearTimeout(timer);
    }
  }, [state.status, observerState.status, stopObserver]);

  function handleSubmit(task: string, model: string, steps: number) {
    setMaxSteps(steps);
    runInfoRef.current = { task, model };
    startRun(task, model, steps);
  }

  function handleReset() {
    resetRun();
    resetObserver();
  }

  return (
    <div className="relative z-10 min-h-screen flex flex-col">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-border bg-background/80 backdrop-blur-sm sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <div className="h-7 w-7 rounded-md bg-accent flex items-center justify-center">
            <span className="text-[10px] font-mono font-bold text-white tracking-tight">RL</span>
          </div>
          <h1 className="text-sm font-semibold text-foreground">
            RL Browser Agent
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/evaluate"
            className="text-xs text-text-secondary hover:text-accent transition-colors px-2.5 py-1.5 rounded-md border border-border hover:border-accent/40 hover:shadow-sm"
          >
            Evaluate
          </Link>
          <Link
            href="/experience"
            className="text-xs text-text-secondary hover:text-accent transition-colors px-2.5 py-1.5 rounded-md border border-border hover:border-accent/40 hover:shadow-sm"
          >
            Trained Agent
          </Link>
          <StatusBadge
            status={state.status}
            success={state.result?.success}
          />
          {(state.status === "completed" || state.status === "error") && (
            <button
              onClick={handleReset}
              className="text-xs text-text-secondary hover:text-foreground transition-colors px-2.5 py-1.5 rounded-md border border-border hover:border-border-bright hover:shadow-sm"
            >
              Reset
            </button>
          )}
        </div>
      </header>

      {/* Improvement 6: Running progress bar */}
      {isRunning && <div className="running-bar" />}

      {/* Main content */}
      <div className="flex-1 flex flex-col p-5 gap-4 overflow-hidden">
        {/* Top: Task Input + Session Viewer */}
        <div className="flex gap-4" style={{ flex: "0 0 auto" }}>
          {/* Left panel: Task Input */}
          <div className="w-[340px] flex-shrink-0 bg-surface rounded-xl p-4 shadow-sm">
            <TaskInput
              onSubmit={handleSubmit}
              isRunning={isRunning}
              onCancel={cancelRun}
            />
          </div>

          {/* Right panel: Session Viewer */}
          <div className="flex-1 card-raised p-4">
            <SessionViewer
              liveViewUrl={state.liveViewUrl}
              pages={state.pages}
              status={state.status}
              sessionId={state.sessionId}
              result={state.result}
              error={state.error}
              stepCount={state.steps.length}
            />
          </div>
        </div>

        {/* Stats Bar */}
        <StatsBar
          status={state.status}
          elapsed={elapsed}
          stepCount={state.steps.length}
          maxSteps={maxSteps}
          timing={state.timing}
          usage={state.usage}
        />

        {/* Result message */}
        {state.result && (
          <div
            className={`card rounded-lg px-4 py-3 text-sm border-l-2 ${
              state.result.success
                ? "border-l-success text-foreground"
                : "border-l-warning text-foreground"
            } animate-slide-in`}
          >
            <span className="font-medium">
              {state.result.success ? "Success" : "Partial"}:
            </span>{" "}
            {state.result.message}
          </div>
        )}

        {/* Error message */}
        {state.error && state.status === "error" && (
          <div className="card rounded-lg px-4 py-3 text-sm border-l-2 border-l-error text-foreground animate-slide-in">
            <span className="font-medium text-error">Error:</span> {state.error}
          </div>
        )}

        {/* Bottom: Step Feed + Observer Suggestions side by side */}
        <div className="flex-1 flex gap-4 min-h-[200px] overflow-hidden">
          {/* Step Feed - 60% */}
          <div className="flex-[3] card p-4 overflow-hidden">
            <StepFeed steps={state.steps} status={state.status} />
          </div>

          {/* Observer Suggestions - 40% */}
          <div className="flex-[2] card p-4 overflow-hidden">
            <SuggestionsPanel observerState={observerState} />
          </div>
        </div>
      </div>
    </div>
  );
}
