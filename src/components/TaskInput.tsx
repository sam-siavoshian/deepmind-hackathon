"use client";

import { useState, useEffect, useCallback } from "react";
import ModelSelector from "./ModelSelector";
import { DEFAULT_MODEL, DEFAULT_MAX_STEPS, MAX_TASK_LENGTH } from "@/lib/constants";

interface TaskInputProps {
  onSubmit: (task: string, model: string, maxSteps: number) => void;
  isRunning: boolean;
  onCancel: () => void;
}

export default function TaskInput({
  onSubmit,
  isRunning,
  onCancel,
}: TaskInputProps) {
  const [task, setTask] = useState("");
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [maxSteps, setMaxSteps] = useState(DEFAULT_MAX_STEPS);

  const canSubmit = task.trim().length >= 3 && !isRunning;

  const handleSubmit = useCallback(
    (e?: React.FormEvent) => {
      e?.preventDefault();
      if (!canSubmit) return;
      onSubmit(task.trim(), model, maxSteps);
    },
    [canSubmit, task, model, maxSteps, onSubmit]
  );

  // Keyboard shortcut: Cmd+Enter to run
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        if (canSubmit) {
          handleSubmit();
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [canSubmit, handleSubmit]);

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="space-y-1">
        <label className="block text-xs font-medium text-text-secondary">
          Task description
        </label>
        <textarea
          value={task}
          onChange={(e) => setTask(e.target.value)}
          placeholder="e.g. Go to Hacker News and fetch the latest comment for the last post on the first page"
          disabled={isRunning}
          maxLength={MAX_TASK_LENGTH}
          className="input-inset w-full h-28 rounded-lg border border-border-bright bg-white px-3 py-2.5 text-sm text-foreground placeholder:text-text-muted/40 resize-none transition-all focus:outline-none focus:border-accent disabled:opacity-40 disabled:cursor-not-allowed hover:border-accent/30"
        />
        {task.length > 0 && (
          <div className="flex justify-end">
            <span className="text-[10px] text-text-muted/60">
              {task.length}/{MAX_TASK_LENGTH}
            </span>
          </div>
        )}
      </div>

      {/* Model + Max steps inline */}
      <div className="flex gap-3">
        <div className="flex-1">
          <ModelSelector value={model} onChange={setModel} disabled={isRunning} />
        </div>
        <div className="w-20 space-y-1">
          <label className="block text-xs font-medium text-text-secondary">
            Steps
          </label>
          <input
            type="number"
            value={maxSteps}
            onChange={(e) =>
              setMaxSteps(
                Math.min(50, Math.max(1, parseInt(e.target.value) || 1))
              )
            }
            min={1}
            max={50}
            disabled={isRunning}
            className="input-inset w-full rounded-lg border border-border-bright bg-white px-2.5 py-2 text-sm text-foreground font-mono transition-all focus:outline-none focus:border-accent disabled:opacity-40 disabled:cursor-not-allowed hover:border-accent/30"
          />
        </div>
      </div>

      <div className="pt-1">
        {isRunning ? (
          <button
            type="button"
            onClick={onCancel}
            className="w-full rounded-lg border border-error/30 px-4 py-2.5 text-sm font-medium text-error transition-colors hover:bg-error/5 active:scale-[0.98]"
          >
            Cancel Run
          </button>
        ) : (
          <button
            type="submit"
            disabled={!canSubmit}
            className="w-full rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-accent/25 transition-all hover:bg-accent-dim hover:shadow-lg hover:shadow-accent/30 active:scale-[0.98] active:shadow-sm disabled:opacity-30 disabled:cursor-not-allowed disabled:shadow-none"
          >
            <span className="flex items-center justify-center gap-2">
              <svg
                className="h-4 w-4"
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <path
                  fillRule="evenodd"
                  d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z"
                  clipRule="evenodd"
                />
              </svg>
              Run Agent
              <kbd className="kbd">&#8984;&#9166;</kbd>
            </span>
          </button>
        )}
      </div>
    </form>
  );
}
