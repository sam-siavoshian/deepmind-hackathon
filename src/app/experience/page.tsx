"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useExperienceStream } from "@/hooks/useExperienceStream";
import { SUPPORTED_MODELS, DEFAULT_MAX_STEPS } from "@/lib/constants";
import ExperienceRoom from "@/components/ExperienceRoom";

export default function ExperiencePage() {
  const { state, elapsed, startRun, cancelRun, resetRun } =
    useExperienceStream();

  const [task, setTask] = useState("");
  const [model, setModel] = useState<string>(SUPPORTED_MODELS[0].id);
  const [maxSteps, setMaxSteps] = useState(DEFAULT_MAX_STEPS);
  const [chromaCount, setChromaCount] = useState<number | null>(null);
  const [syncing, setSyncing] = useState(false);

  const isRunning =
    state.status === "running" || state.status === "connecting";

  // Fetch Chroma collection count on mount
  useEffect(() => {
    fetch("/api/experience/sync")
      .then((r) => r.json())
      .then((d) => setChromaCount(d.total ?? 0))
      .catch(() => setChromaCount(null));
  }, []);

  async function handleSync() {
    setSyncing(true);
    try {
      const res = await fetch("/api/experience/sync", { method: "POST" });
      const data = await res.json();
      if (data.total !== undefined) setChromaCount(data.total);
    } catch {
      // ignore
    } finally {
      setSyncing(false);
    }
  }

  function handleRun() {
    if (!task.trim() || isRunning) return;
    startRun(task.trim(), model, maxSteps);
  }

  function handleReset() {
    resetRun();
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
              Trained Agent
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {isRunning && (
            <button
              onClick={cancelRun}
              className="text-xs text-error hover:text-error/80 transition-colors px-2.5 py-1.5 rounded-md border border-error/30 hover:border-error/50"
            >
              Stop
            </button>
          )}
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

      {/* Running progress bar */}
      {isRunning && <div className="running-bar" />}

      {/* Main content */}
      <div className="flex-1 flex flex-col p-5 gap-4 overflow-auto max-w-6xl mx-auto w-full">
        {/* Task input + controls */}
        <div className="card p-4">
          <div className="flex items-start gap-4">
            {/* Task input */}
            <div className="flex-1 min-w-0">
              <label className="text-xs font-medium text-text-secondary mb-1.5 block">
                Task
              </label>
              <textarea
                value={task}
                onChange={(e) => setTask(e.target.value)}
                placeholder="Pick a preset or type your own task..."
                disabled={isRunning}
                rows={2}
                className="w-full px-3 py-2 rounded-lg bg-surface border border-border text-sm text-foreground placeholder:text-text-muted focus:outline-none focus:border-accent/50 focus:ring-1 focus:ring-accent/20 resize-none disabled:opacity-50"
              />
              {/* Preset prompts */}
              {!isRunning && !task && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[
                    "Go to Hacker News and fetch the latest comment for the last post on the first page",
                    "Go to ycombinator.com and find the deadline to apply for the next batch",
                    "Go to google.com and search for 'best programming languages 2026'",
                    "Go to wikipedia.org and find out when the Eiffel Tower was built",
                    "Go to news.ycombinator.com and find the top story title",
                    "Go to github.com/trending and find the most starred repo today",
                  ].map((prompt) => (
                    <button
                      key={prompt}
                      onClick={() => setTask(prompt)}
                      className="text-[11px] text-text-muted hover:text-foreground bg-surface-raised hover:bg-surface border border-border hover:border-border-bright px-2 py-1 rounded-md transition-colors text-left leading-snug"
                    >
                      {prompt.length > 60 ? prompt.slice(0, 57) + "..." : prompt}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Model select */}
            <div className="w-48 flex-shrink-0">
              <label className="text-xs font-medium text-text-secondary mb-1.5 block">
                Model
              </label>
              <select
                value={model}
                onChange={(e) => setModel(e.target.value)}
                disabled={isRunning}
                className="w-full px-3 py-2 rounded-lg bg-surface border border-border text-sm text-foreground focus:outline-none focus:border-accent/50 disabled:opacity-50"
              >
                {SUPPORTED_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>

              <div className="mt-2">
                <label className="text-xs font-medium text-text-secondary mb-1 block">
                  Max steps
                </label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={maxSteps}
                  onChange={(e) => setMaxSteps(Number(e.target.value))}
                  disabled={isRunning}
                  className="w-full px-3 py-1.5 rounded-lg bg-surface border border-border text-sm text-foreground focus:outline-none focus:border-accent/50 disabled:opacity-50"
                />
              </div>
            </div>

            {/* Run button */}
            <div className="flex flex-col gap-2 pt-5">
              <button
                onClick={handleRun}
                disabled={!task.trim() || isRunning}
                className="px-4 py-2 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent-dim transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
              >
                {isRunning ? "Running..." : "Run comparison"}
              </button>
            </div>
          </div>

          {/* Chroma status bar */}
          <div className="flex items-center justify-between mt-3 pt-3 border-t border-border">
            <div className="flex items-center gap-2">
              <div className={`h-2 w-2 rounded-full ${chromaCount !== null && chromaCount > 0 ? "bg-success" : "bg-text-muted"}`} />
              <span className="text-xs text-text-secondary">
                Training data:{" "}
                <span className="font-mono font-medium text-foreground">
                  {chromaCount !== null ? `${chromaCount} verified suggestions` : "checking..."}
                </span>
              </span>
            </div>
            <button
              onClick={handleSync}
              disabled={syncing}
              className="text-xs text-accent hover:text-accent-dim transition-colors px-2 py-1 rounded border border-accent/20 hover:border-accent/40 disabled:opacity-50"
            >
              {syncing ? "Syncing..." : "Sync training data"}
            </button>
          </div>
        </div>

        {/* Experience Room — shown when running or completed */}
        {state.status !== "idle" && (
          <ExperienceRoom state={state} elapsed={elapsed} />
        )}
      </div>
    </div>
  );
}
