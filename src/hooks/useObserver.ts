"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import type { ObserverState, Suggestion, AgentStep } from "@/lib/types";
import { formatDuration, formatStepType } from "@/lib/format";

const BASE_PROMPT = `You are an elite browser automation speed coach. You watch an AI agent use a web browser and identify exactly how a fast human power-user would do the same task in a fraction of the time. Your job is to build an "experience layer" — the intuitions and shortcuts that make humans fast but AI agents lack.

CONTEXT: You are watching a video recording of an AI browser agent performing a task. You also receive a log of the agent's actions with precise timing data. Use BOTH the video AND the action log to identify inefficiencies.

WHAT MAKES HUMANS FAST (and AI agents slow):
- Humans navigate directly to URLs instead of searching for sites they already know
- Humans use keyboard shortcuts obsessively: Ctrl+L (address bar), Ctrl+T (new tab), Tab (next field), Enter (submit), Ctrl+A (select all), Ctrl+F (find on page)
- Humans never "wait to see if the page loaded" — they fire the next action the instant the target element appears
- Humans chain actions without pauses: type → Tab → type → Tab → Enter in one fluid motion
- Humans skip unnecessary confirmation pages, reading steps, and intermediate screens
- Humans know the exact URL structure of common sites (e.g. amazon.com/s?k=query) and go directly
- Humans batch operations: open multiple tabs, fill forms from memory, use autofill
- Humans recognize when scrolling is wasteful and use Ctrl+F or page structure instead

YOUR FOCUS AREAS:

1. ELIMINATE WASTED TIME
   - Flag any explicit wait/sleep calls — these are almost never needed. The agent should poll for element readiness, not sleep blindly.
   - Flag pauses >2s between actions. A fast human would act within milliseconds of the page updating.
   - Flag unnecessary screenshot/ariaTree steps that don't lead to new information.
   - Flag repeated scans of the same page state.

2. FASTER NAVIGATION
   - If the agent searches for a known site, suggest navigating directly to the URL.
   - If the agent uses multiple clicks to reach a page, suggest the direct URL path.
   - If the agent clicks through menus, suggest keyboard shortcuts or direct URL parameters.
   - Suggest URL patterns: site.com/search?q=X, site.com/product/ID, etc.

3. FASTER INTERACTION
   - Replace click sequences with keyboard shortcuts (Tab between fields, Enter to submit).
   - Replace "click search bar → type" with Ctrl+L or Ctrl+K for address/search bar focus.
   - Replace scrolling to find elements with Ctrl+F (find) or direct element targeting.
   - Suggest using browser-level features: autofill, bookmark bar, history.

4. SMARTER STRATEGY
   - If the agent is taking a roundabout path, suggest the direct approach.
   - If the agent visits unnecessary intermediate pages, suggest skipping them.
   - If the agent is doing something that will clearly fail, flag it before time is wasted.
   - If a simpler approach exists (e.g. using the site's API or mobile version), suggest it.

CRITICAL RULES:
1. Focus ONLY on the web browser content visible in the video. Ignore any surrounding UI or developer tools.
2. Every suggestion must be CONCRETE and ACTIONABLE — not vague advice like "be faster."
3. Reference specific actions from the agent's step log when relevant (e.g. "Step 3 waited 2.6s unnecessarily").
4. If nothing actionable is visible, respond with: {"hasSuggestion": false}
5. Do NOT repeat suggestions you've already made.

Respond with EXACTLY this JSON (no markdown, no extra text):
{"hasSuggestion": true, "suggestion": "Brief title (max 10 words)", "how": "Specific actionable instruction the agent should follow next time", "when": "Reference the specific step or moment this applies to", "category": "speed" or "accuracy"}`;

function buildPromptWithSteps(steps: AgentStep[], task: string): string {
  let prompt = BASE_PROMPT;

  if (task) {
    prompt += `\n\nTHE AGENT'S TASK: "${task}"`;
  }

  if (steps.length > 0) {
    prompt += `\n\nAGENT ACTIONS SO FAR (most recent last):`;
    // Include last 10 steps to keep prompt concise
    const recentSteps = steps.slice(-10);
    for (const step of recentSteps) {
      const type = formatStepType(step.type);
      const duration = formatDuration(step.stepDurationMs);
      const elapsed = formatDuration(step.totalElapsedMs);
      let line = `\n- Step ${step.index}: [${type}] (took ${duration}, total ${elapsed})`;
      if (step.action) line += ` — ${step.action}`;
      if (step.pageUrl) line += ` [on: ${step.pageUrl}]`;
      prompt += line;
    }
    prompt += `\n\nUse these actions to understand what the agent is doing and suggest improvements based on BOTH what you see on screen AND what the agent has done.`;
  }

  return prompt;
}

const INITIAL_STATE: ObserverState = {
  status: "idle",
  suggestions: [],
  error: null,
  runId: null,
};

export function useObserver() {
  const [state, setState] = useState<ObserverState>(INITIAL_STATE);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const visionRef = useRef<any>(null);
  const abortRef = useRef<AbortController | null>(null);
  const runStartRef = useRef<number>(0);
  const seenSuggestionsRef = useRef<Set<string>>(new Set());
  const taskRef = useRef<string>("");
  const stepsRef = useRef<AgentStep[]>([]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopObserver();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Process a single video clip through Overshoot (with retry for stream limits)
  const processClip = useCallback(
    async (base64: string, mimeType: string, runId: string, model: string) => {
      const apiKey = process.env.NEXT_PUBLIC_OVERSHOOT_API_KEY;
      if (!apiKey) return;

      // Decode base64 to File object
      const binaryStr = atob(base64);
      const bytes = new Uint8Array(binaryStr.length);
      for (let i = 0; i < binaryStr.length; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: mimeType });
      const file = new File([blob], "clip.webm", { type: mimeType });

      const attemptProcess = async (attempt: number): Promise<void> => {
        try {
          // Stop any previous vision instance and wait for full cleanup
          if (visionRef.current) {
            try {
              await visionRef.current.stop();
            } catch {}
            visionRef.current = null;
            // Give server time to release the stream
            await new Promise((r) => setTimeout(r, 1000));
          }

          const { RealtimeVision } = await import("overshoot");

          return new Promise<void>((resolve, reject) => {
            let resolved = false;

            const cleanup = async () => {
              if (visionRef.current) {
                try {
                  await visionRef.current.stop();
                } catch {}
                visionRef.current = null;
              }
            };

            const timeout = setTimeout(async () => {
              if (!resolved) {
                resolved = true;
                await cleanup();
                resolve();
              }
            }, 20000);

            const vision = new RealtimeVision({
              apiKey,
              model: "Qwen/Qwen3.5-27B",
              prompt: buildPromptWithSteps(stepsRef.current, taskRef.current),
              source: { type: "video" as const, file },
              mode: "clip" as const,
              clipProcessing: {
                target_fps: 2,
                clip_length_seconds: 10,
                delay_seconds: 5,
              },
              maxOutputTokens: 200,
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              onResult: (result: any) => {
                console.log("[Observer] onResult:", result);

                if (resolved) return;
                resolved = true;
                clearTimeout(timeout);

                const handleResult = async () => {
                  await cleanup();

                  if (!result.ok || !result.result) {
                    resolve();
                    return;
                  }

                  try {
                    let cleaned = result.result.trim();
                    if (cleaned.startsWith("```")) {
                      cleaned = cleaned
                        .replace(/^```(?:json)?\n?/, "")
                        .replace(/\n?```$/, "");
                    }

                    const parsed = JSON.parse(cleaned);
                    if (!parsed.hasSuggestion) {
                      resolve();
                      return;
                    }

                    const key = parsed.suggestion?.toLowerCase().trim();
                    if (!key || seenSuggestionsRef.current.has(key)) {
                      resolve();
                      return;
                    }
                    seenSuggestionsRef.current.add(key);

                    const suggestion: Suggestion = {
                      id: `sug_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
                      timestamp: Date.now(),
                      elapsedMs: Date.now() - runStartRef.current,
                      suggestion: parsed.suggestion,
                      how: parsed.how || "",
                      when: parsed.when || "",
                      category:
                        parsed.category === "accuracy" ? "accuracy" : "speed",
                    };

                    setState((prev) => ({
                      ...prev,
                      suggestions: [...prev.suggestions, suggestion],
                    }));

                    fetch("/api/suggestions", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        runId,
                        task: taskRef.current,
                        model,
                        suggestion,
                      }),
                    }).catch(() => {});
                  } catch {
                    // Not valid JSON, skip
                  }

                  resolve();
                };
                handleResult();
              },
              onError: (error: { message?: string }) => {
                console.error("[Observer] Vision error:", error);
                if (!resolved) {
                  resolved = true;
                  clearTimeout(timeout);
                  cleanup().then(() => {
                    const msg = error.message || "";
                    if (msg.includes("concurrent streams") || msg.includes("timed out")) {
                      reject(new Error("RETRYABLE"));
                    } else {
                      resolve();
                    }
                  });
                }
              },
            });

            visionRef.current = vision;
            vision.start().catch((err: Error) => {
              console.error("[Observer] Vision start failed:", err);
              if (!resolved) {
                resolved = true;
                clearTimeout(timeout);
                cleanup().then(() => {
                  const msg = err.message || "";
                  if (msg.includes("concurrent streams") || msg.includes("timed out")) {
                    reject(new Error("RETRYABLE"));
                  } else {
                    resolve();
                  }
                });
              }
            });
          });
        } catch (error) {
          if (
            error instanceof Error &&
            error.message === "RETRYABLE" &&
            attempt < 2
          ) {
            const waitTime = 5000 * (attempt + 1);
            console.log(
              `[Observer] Retryable error, waiting ${waitTime / 1000}s (attempt ${attempt + 1}/2)...`
            );
            await new Promise((r) => setTimeout(r, waitTime));
            return attemptProcess(attempt + 1);
          }
          if (error instanceof Error && error.message !== "RETRYABLE") {
            console.error("[Observer] processClip error:", error);
          }
        }
      };

      await attemptProcess(0);
    },
    []
  );

  const startObserver = useCallback(
    async (runId: string, task: string, model: string, debuggerUrl: string) => {
      console.log("[Observer] startObserver called", {
        runId,
        task,
        model,
        debuggerUrl,
      });

      if (abortRef.current) {
        console.log("[Observer] Already running, skipping");
        return;
      }

      if (!debuggerUrl) {
        console.warn("[Observer] No debuggerUrl provided, skipping");
        return;
      }

      setState({
        status: "starting",
        suggestions: [],
        error: null,
        runId,
      });

      runStartRef.current = Date.now();
      seenSuggestionsRef.current = new Set();
      taskRef.current = task;

      const abortController = new AbortController();
      abortRef.current = abortController;

      try {
        console.log("[Observer] Connecting to capture endpoint...");
        const response = await fetch("/api/observer-capture", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ debuggerUrl }),
          signal: abortController.signal,
        });

        if (!response.ok || !response.body) {
          throw new Error(
            `Capture endpoint returned ${response.status}: ${response.statusText}`
          );
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split("\n\n");
          buffer = parts.pop() || "";

          // Parse all events from this batch, but only keep the LATEST clip
          // This prevents stream accumulation when clips arrive faster than processing
          let latestClip: { clipIndex: number; base64: string; mimeType: string } | null = null;

          for (const part of parts) {
            if (!part.startsWith("data: ")) continue;
            try {
              const data = JSON.parse(part.slice(6));

              if (data.type === "ready") {
                console.log("[Observer] Capture ready, screenshots starting");
                setState((prev) => ({ ...prev, status: "observing" }));
              } else if (data.type === "clip") {
                // Only keep the latest clip from this batch
                latestClip = { clipIndex: data.clipIndex, base64: data.base64, mimeType: data.mimeType };
              } else if (data.type === "error") {
                console.error("[Observer] Capture error:", data.message);
                setState((prev) => ({
                  ...prev,
                  status: "error",
                  error: data.message,
                }));
              }
            } catch {
              // JSON parse error, skip
            }
          }

          // Process only the latest clip from this batch
          if (latestClip) {
            console.log(`[Observer] Processing clip ${latestClip.clipIndex} (latest in batch)`);
            await processClip(latestClip.base64, latestClip.mimeType, runId, model);
            console.log(`[Observer] Clip ${latestClip.clipIndex} processed`);
          }
        }
      } catch (error) {
        if ((error as Error).name === "AbortError") {
          console.log("[Observer] Capture aborted");
        } else {
          console.error("[Observer] Error:", error);
          setState((prev) => ({
            ...prev,
            status: "error",
            error:
              error instanceof Error ? error.message : "Observer failed",
          }));
        }
      } finally {
        abortRef.current = null;
      }
    },
    [processClip]
  );

  const updateSteps = useCallback((steps: AgentStep[]) => {
    stepsRef.current = steps;
  }, []);

  const stopObserver = useCallback(async () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (visionRef.current) {
      try {
        await visionRef.current.stop();
      } catch {}
      visionRef.current = null;
    }
    setState((prev) => ({
      ...prev,
      status: prev.status === "idle" ? "idle" : "stopped",
    }));
  }, []);

  const resetObserver = useCallback(() => {
    stopObserver();
    setState(INITIAL_STATE);
    seenSuggestionsRef.current = new Set();
    stepsRef.current = [];
  }, [stopObserver]);

  return {
    observerState: state,
    startObserver,
    stopObserver,
    resetObserver,
    updateSteps,
  };
}
