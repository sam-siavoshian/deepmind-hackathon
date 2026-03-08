import { NextRequest } from "next/server";
import { Stagehand } from "@browserbasehq/stagehand";
import { sanitizeTask, clampMaxSteps } from "@/lib/sanitize";
import { querySuggestions, buildExperiencePrompt } from "@/lib/chroma";
import type { RetrievedSuggestion } from "@/lib/chroma";
import type { LivePage } from "@/lib/types";
import type {
  EvalSSEEvent,
  EvalVariant,
  AgentMetrics,
  EvalScore,
} from "@/lib/eval-types";

export const dynamic = "force-dynamic";
export const maxDuration = 600;

function computeScore(
  control: AgentMetrics,
  treatment: AgentMetrics
): EvalScore {
  const breakdown = { successBonus: 0, speedDelta: 0, stepDelta: 0, tokenDelta: 0 };

  if (treatment.success && !control.success) breakdown.successBonus = 50;
  else if (control.success && !treatment.success) breakdown.successBonus = -50;

  if (control.wallClockMs > 0 && treatment.wallClockMs > 0) {
    const pctFaster =
      ((control.wallClockMs - treatment.wallClockMs) / control.wallClockMs) * 100;
    breakdown.speedDelta = Math.max(-25, Math.min(25, Math.round(pctFaster / 2)));
  }

  if (control.steps > 0 && treatment.steps > 0) {
    const pctFewer =
      ((control.steps - treatment.steps) / control.steps) * 100;
    breakdown.stepDelta = Math.max(-15, Math.min(15, Math.round(pctFewer / 3)));
  }

  const controlTokens = control.inputTokens + control.outputTokens;
  const treatmentTokens = treatment.inputTokens + treatment.outputTokens;
  if (controlTokens > 0 && treatmentTokens > 0) {
    const pctSaved =
      ((controlTokens - treatmentTokens) / controlTokens) * 100;
    breakdown.tokenDelta = Math.max(-10, Math.min(10, Math.round(pctSaved / 5)));
  }

  const total = Math.max(
    -100,
    Math.min(
      100,
      breakdown.successBonus +
        breakdown.speedDelta +
        breakdown.stepDelta +
        breakdown.tokenDelta
    )
  );

  return { total, breakdown };
}

export async function POST(req: NextRequest) {
  let body: { task?: string; model?: string; maxSteps?: number; nResults?: number };
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const taskResult = sanitizeTask(body.task ?? "");
  if (!taskResult.valid) {
    return new Response(JSON.stringify({ error: taskResult.error }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const maxSteps = clampMaxSteps(body.maxSteps);
  const nResults = Math.min(Math.max(Number(body.nResults) || 3, 1), 10);
  const sanitizedTask = taskResult.sanitized;

  // Query ChromaDB for relevant suggestions BEFORE starting agents
  let retrieved: RetrievedSuggestion[] = [];
  let experiencePrompt = "";
  try {
    retrieved = await querySuggestions(sanitizedTask, nResults);
    experiencePrompt = buildExperiencePrompt(retrieved);
    console.log(
      `[Trained] Retrieved ${retrieved.length} suggestions from ChromaDB`
    );
  } catch (error) {
    console.error("[Trained] Failed to query ChromaDB:", error);
    // Continue without suggestions — trained agent runs like baseline
  }

  const trainedInstruction = experiencePrompt
    ? `${experiencePrompt}TASK: ${sanitizedTask}`
    : sanitizedTask;

  console.log(
    `[Trained] Baseline instruction (${sanitizedTask.length} chars): "${sanitizedTask.slice(0, 80)}..."`
  );
  console.log(
    `[Trained] Trained instruction (${trainedInstruction.length} chars): "${trainedInstruction.slice(0, 200)}..."`
  );
  console.log(
    `[Trained] Experience prompt injected: ${experiencePrompt.length > 0 ? "YES" : "NO (no relevant suggestions found)"}`
  );

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();

      function sendEvent(event: EvalSSEEvent | { type: "experience_suggestions"; suggestions: RetrievedSuggestion[]; timestamp: number }) {
        try {
          const data = `data: ${JSON.stringify(event)}\n\n`;
          controller.enqueue(encoder.encode(data));
        } catch {
          // Controller may be closed
        }
      }

      let baselineStagehand: Stagehand | null = null;
      let trainedStagehand: Stagehand | null = null;
      let tabPollInterval: ReturnType<typeof setInterval> | null = null;

      try {
        // Send the retrieved suggestions first so the UI can display them
        sendEvent({
          type: "experience_suggestions",
          suggestions: retrieved,
          timestamp: Date.now(),
        });

        const bbApiKey = process.env.BROWSERBASE_API_KEY!;

        async function fetchDebugPages(sessionId: string): Promise<{
          liveViewUrl: string;
          pages: LivePage[];
        }> {
          try {
            const res = await fetch(
              `https://api.browserbase.com/v1/sessions/${sessionId}/debug`,
              { headers: { "x-bb-api-key": bbApiKey } }
            );
            if (res.ok) {
              const d = await res.json();
              const pages: LivePage[] = Array.isArray(d.pages)
                ? d.pages.map((p: { debuggerFullscreenUrl?: string; debuggerUrl?: string }) => ({
                    debuggerFullscreenUrl: p.debuggerFullscreenUrl || "",
                    debuggerUrl: p.debuggerUrl || "",
                  }))
                : [];
              return { liveViewUrl: d.debuggerFullscreenUrl || "", pages };
            }
          } catch { /* non-critical */ }
          return { liveViewUrl: "", pages: [] };
        }

        async function initSession(label: string): Promise<{
          stagehand: Stagehand;
          sessionId: string;
          liveViewUrl: string;
          pages: LivePage[];
        }> {
          console.log(`[Trained] Initializing ${label} session...`);
          const sh = new Stagehand({
            env: "BROWSERBASE",
            apiKey: process.env.BROWSERBASE_API_KEY,
            projectId: process.env.BROWSERBASE_PROJECT_ID,
            experimental: true,
            model: {
              modelName: "openai/gpt-4.1-2025-04-14",
              apiKey: process.env.OPENAI_API_KEY,
            },
          });
          await sh.init();
          const sid = sh.browserbaseSessionID || "";
          const debug = sid ? await fetchDebugPages(sid) : { liveViewUrl: "", pages: [] };
          console.log(`[Trained] ${label} session started: ${sid}, tabs: ${debug.pages.length}`);
          return { stagehand: sh, sessionId: sid, ...debug };
        }

        const [baselineInit, trainedInit] = await Promise.all([
          initSession("baseline"),
          initSession("trained"),
        ]);

        baselineStagehand = baselineInit.stagehand;
        trainedStagehand = trainedInit.stagehand;

        // Track page counts for tab polling
        let baselinePageCount = baselineInit.pages.length;
        let trainedPageCount = trainedInit.pages.length;

        sendEvent({
          type: "eval_session_created",
          control: {
            sessionId: baselineInit.sessionId,
            liveViewUrl: baselineInit.liveViewUrl,
            pages: baselineInit.pages,
          },
          treatment: {
            sessionId: trainedInit.sessionId,
            liveViewUrl: trainedInit.liveViewUrl,
            pages: trainedInit.pages,
          },
          timestamp: Date.now(),
        });

        // Poll for new tabs every 3 seconds
        tabPollInterval = setInterval(async () => {
          if (baselineInit.sessionId) {
            const debug = await fetchDebugPages(baselineInit.sessionId);
            if (debug.pages.length !== baselinePageCount) {
              baselinePageCount = debug.pages.length;
              sendEvent({
                type: "eval_tabs_updated",
                variant: "control",
                pages: debug.pages,
                timestamp: Date.now(),
              });
            }
          }
          if (trainedInit.sessionId) {
            const debug = await fetchDebugPages(trainedInit.sessionId);
            if (debug.pages.length !== trainedPageCount) {
              trainedPageCount = debug.pages.length;
              sendEvent({
                type: "eval_tabs_updated",
                variant: "treatment",
                pages: debug.pages,
                timestamp: Date.now(),
              });
            }
          }
        }, 3000);

        const baselineAgent = baselineStagehand.agent({
          model: {
            modelName: "openai/gpt-4.1-2025-04-14",
            apiKey: process.env.OPENAI_API_KEY,
          },
          stream: true,
        });
        const trainedAgent = trainedStagehand.agent({
          model: {
            modelName: "openai/gpt-4.1-2025-04-14",
            apiKey: process.env.OPENAI_API_KEY,
          },
          stream: true,
        });

        const wallClockStart = Date.now();

        let controlStepCount = 0;
        let controlLastStepTime = wallClockStart;
        let treatmentStepCount = 0;
        let treatmentLastStepTime = wallClockStart;

        const makeCallbacks = (variant: EvalVariant) => ({
          onStepFinish: async (event: Record<string, unknown>) => {
            const isControl = variant === "control";
            const currentStep = isControl
              ? ++controlStepCount
              : ++treatmentStepCount;
            const now = Date.now();
            const lastTime = isControl
              ? controlLastStepTime
              : treatmentLastStepTime;
            const stepDuration = now - lastTime;

            if (isControl) controlLastStepTime = now;
            else treatmentLastStepTime = now;

            let stepType = "unknown";
            let actionDesc: string | undefined;
            let reasoning: string | undefined;
            let pageUrl: string | undefined;
            let taskCompleted = false;

            const toolCalls = event.toolCalls as
              | Array<{ toolName?: string; args?: Record<string, unknown> }>
              | undefined;

            if (toolCalls && toolCalls.length > 0) {
              const tc = toolCalls[0];
              stepType = tc.toolName || "unknown";
              const args = tc.args || {};
              actionDesc =
                (args.action as string) ||
                (args.instruction as string) ||
                (args.text as string) ||
                undefined;
              reasoning = args.reasoning as string | undefined;
              pageUrl = args.url as string | undefined;
              taskCompleted = !!(args.taskCompleted || args.taskComplete);
            }

            sendEvent({
              type: "eval_step_progress",
              variant,
              stepIndex: currentStep,
              action: {
                type: stepType,
                reasoning,
                action: actionDesc,
                pageUrl,
                taskCompleted,
              },
              timing: {
                stepDurationMs: stepDuration,
                totalElapsedMs: now - wallClockStart,
              },
              timestamp: now,
            });
          },
          onError: ({ error }: { error: unknown }) => {
            sendEvent({
              type: "eval_agent_error",
              variant,
              error: error instanceof Error ? error.message : String(error),
              stepIndex:
                variant === "control" ? controlStepCount : treatmentStepCount,
              timestamp: Date.now(),
            });
          },
        });

        // Pad the baseline instruction so both agents process similar token counts.
        // This ensures any performance difference is due to suggestion quality, not prompt length.
        const baselinePadding = `You are a browser automation agent. Your role is to interact with web pages to accomplish the user's goal. Complete the following task as quickly and accurately as possible.

GENERAL GUIDELINES:
- Use direct navigation when you know the URL. Type URLs into the address bar rather than searching for them.
- Avoid unnecessary steps. Do not click on elements that are not relevant to the task.
- Do not revisit pages you have already seen unless you need to retrieve new information from them.
- If you encounter an obstacle such as a popup, cookie banner, or CAPTCHA, try to dismiss it or work around it.
- If an action fails, try an alternative approach rather than retrying the same action repeatedly.
- Focus on efficiency and correctness. Minimize the number of steps to reach the goal.
- When looking for specific information on a page, scan the visible content carefully before scrolling.
- If the page has a search feature, consider using it to find information faster.
- Read page content thoroughly before deciding on the next action.
- Verify that your final answer or action actually satisfies the original task requirement.
- When filling out forms, complete all required fields before submitting. Double-check your input for typos.
- If a page takes a long time to load, wait for it to fully render before interacting with elements.
- Prefer clicking visible text links over navigating via JavaScript or hidden elements.
- When extracting data, ensure you capture the exact text as shown on the page without paraphrasing.

TASK: `;
        const baselineInstruction = `${baselinePadding}${sanitizedTask}`;

        console.log(
          `[Trained] Final baseline instruction (${baselineInstruction.length} chars)`
        );
        console.log(
          `[Trained] Final trained instruction (${trainedInstruction.length} chars)`
        );

        const [baselineStream, trainedStream] = await Promise.all([
          baselineAgent.execute({
            instruction: baselineInstruction,
            maxSteps,
            callbacks: makeCallbacks("control"),
          }),
          trainedAgent.execute({
            instruction: trainedInstruction,
            maxSteps,
            callbacks: makeCallbacks("treatment"),
          }),
        ]);

        const consumeStream = async (
          streamResult: typeof baselineStream,
          variant: EvalVariant
        ): Promise<AgentMetrics> => {
          for await (const _delta of streamResult.textStream) {
            // Required for agent progress
          }
          const finalResult = await streamResult.result;
          const wallClockEnd = Date.now();

          const metrics: AgentMetrics = {
            success: finalResult.success ?? false,
            message: finalResult.message || "Task finished",
            wallClockMs: wallClockEnd - wallClockStart,
            steps:
              finalResult.actions?.length ??
              (variant === "control" ? controlStepCount : treatmentStepCount),
            inputTokens: finalResult.usage?.input_tokens ?? 0,
            outputTokens: finalResult.usage?.output_tokens ?? 0,
            reasoningTokens: finalResult.usage?.reasoning_tokens ?? 0,
          };

          sendEvent({
            type: "eval_agent_completed",
            variant,
            success: metrics.success,
            message: metrics.message,
            totalActions: metrics.steps,
            timing: {
              totalWallClockMs: metrics.wallClockMs,
              inferenceTimeMs: finalResult.usage?.inference_time_ms ?? 0,
            },
            usage: {
              inputTokens: metrics.inputTokens,
              outputTokens: metrics.outputTokens,
              reasoningTokens: metrics.reasoningTokens,
              cachedInputTokens: finalResult.usage?.cached_input_tokens ?? 0,
            },
            timestamp: Date.now(),
          });

          return metrics;
        };

        const [controlMetrics, treatmentMetrics] = await Promise.all([
          consumeStream(baselineStream, "control"),
          consumeStream(trainedStream, "treatment"),
        ]);

        const score = computeScore(controlMetrics, treatmentMetrics);

        const reasons: string[] = [];
        if (treatmentMetrics.success && !controlMetrics.success) {
          reasons.push("Trained agent succeeded, baseline failed");
        } else if (controlMetrics.success && !treatmentMetrics.success) {
          reasons.push("Baseline succeeded, trained agent failed");
        } else if (!controlMetrics.success && !treatmentMetrics.success) {
          reasons.push("Both agents failed");
        } else {
          const timeDiff = controlMetrics.wallClockMs - treatmentMetrics.wallClockMs;
          const margin = controlMetrics.wallClockMs * 0.05;
          if (Math.abs(timeDiff) > margin) {
            if (timeDiff > 0) {
              const pct = Math.round((timeDiff / controlMetrics.wallClockMs) * 100);
              reasons.push(`Trained agent was ${pct}% faster`);
            } else {
              const pct = Math.round(
                (Math.abs(timeDiff) / treatmentMetrics.wallClockMs) * 100
              );
              reasons.push(`Baseline was ${pct}% faster`);
            }
          } else {
            reasons.push("Similar wall clock times");
          }
        }

        let verdict: "treatment_wins" | "control_wins" | "inconclusive";
        if (score.total > 0) verdict = "treatment_wins";
        else if (score.total < 0) verdict = "control_wins";
        else verdict = "inconclusive";

        sendEvent({
          type: "eval_result",
          result: {
            controlMetrics,
            treatmentMetrics,
            verdict,
            reasons,
            score,
          },
          timestamp: Date.now(),
        });
      } catch (error) {
        console.error("[Trained] Fatal error:", error);
        sendEvent({
          type: "eval_agent_error",
          variant: "control",
          error: error instanceof Error ? error.message : String(error),
          timestamp: Date.now(),
        });
      } finally {
        if (tabPollInterval) clearInterval(tabPollInterval);
        for (const sh of [baselineStagehand, trainedStagehand]) {
          if (sh) {
            try {
              await sh.close();
            } catch {
              // Ignore cleanup errors
            }
          }
        }
        try {
          controller.close();
        } catch {
          // Already closed
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
