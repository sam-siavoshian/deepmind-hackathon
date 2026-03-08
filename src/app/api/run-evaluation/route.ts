import { NextRequest } from "next/server";
import { Stagehand } from "@browserbasehq/stagehand";
import { sanitizeTask, clampMaxSteps } from "@/lib/sanitize";
import type { Suggestion } from "@/lib/types";
import type { LivePage } from "@/lib/types";
import type {
  EvalSSEEvent,
  EvalVariant,
  AgentMetrics,
  EvalResult,
  EvalScore,
} from "@/lib/eval-types";

export const dynamic = "force-dynamic";
export const maxDuration = 600; // 10 min — two agents running

function buildTreatmentInstruction(task: string, suggestion: Suggestion): string {
  return `When performing the following task, apply this optimization:

OPTIMIZATION: ${suggestion.suggestion}
HOW: ${suggestion.how}
WHEN: ${suggestion.when}

TASK: ${task}`;
}

function computeScore(
  control: AgentMetrics,
  treatment: AgentMetrics
): EvalScore {
  const breakdown = { successBonus: 0, speedDelta: 0, stepDelta: 0, tokenDelta: 0 };

  // Success bonus: +50 if treatment succeeds and control fails, -50 if reverse
  if (treatment.success && !control.success) breakdown.successBonus = 50;
  else if (control.success && !treatment.success) breakdown.successBonus = -50;

  // Speed delta: scaled -25 to +25 based on % improvement
  if (control.wallClockMs > 0 && treatment.wallClockMs > 0) {
    const pctFaster =
      ((control.wallClockMs - treatment.wallClockMs) / control.wallClockMs) * 100;
    breakdown.speedDelta = Math.max(-25, Math.min(25, Math.round(pctFaster / 2)));
  }

  // Step delta: scaled -15 to +15
  if (control.steps > 0 && treatment.steps > 0) {
    const pctFewer =
      ((control.steps - treatment.steps) / control.steps) * 100;
    breakdown.stepDelta = Math.max(-15, Math.min(15, Math.round(pctFewer / 3)));
  }

  // Token delta: scaled -10 to +10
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

function computeVerdict(
  controlMetrics: AgentMetrics,
  treatmentMetrics: AgentMetrics
): { verdict: EvalResult["verdict"]; reasons: string[]; score: EvalScore } {
  const reasons: string[] = [];
  const score = computeScore(controlMetrics, treatmentMetrics);

  // Priority 1: Task success
  if (treatmentMetrics.success && !controlMetrics.success) {
    reasons.push("Treatment succeeded, control failed");
    return { verdict: "treatment_wins", reasons, score };
  }
  if (controlMetrics.success && !treatmentMetrics.success) {
    reasons.push("Control succeeded, treatment failed");
    return { verdict: "control_wins", reasons, score };
  }
  if (!controlMetrics.success && !treatmentMetrics.success) {
    reasons.push("Both agents failed");
    return { verdict: "inconclusive", reasons, score };
  }

  // Both succeeded — Priority 2: Wall clock time
  const timeDiff = controlMetrics.wallClockMs - treatmentMetrics.wallClockMs;
  const timeMargin = controlMetrics.wallClockMs * 0.05; // 5% margin

  if (Math.abs(timeDiff) > timeMargin) {
    if (timeDiff > 0) {
      const pct = Math.round(
        (timeDiff / controlMetrics.wallClockMs) * 100
      );
      reasons.push(`Treatment was ${pct}% faster`);
      return { verdict: "treatment_wins", reasons, score };
    } else {
      const pct = Math.round(
        (Math.abs(timeDiff) / treatmentMetrics.wallClockMs) * 100
      );
      reasons.push(`Control was ${pct}% faster`);
      return { verdict: "control_wins", reasons, score };
    }
  }

  // Priority 3: Fewer steps
  reasons.push("Wall clock times were within 5% margin");
  if (treatmentMetrics.steps < controlMetrics.steps) {
    reasons.push(
      `Treatment used ${controlMetrics.steps - treatmentMetrics.steps} fewer steps`
    );
    return { verdict: "treatment_wins", reasons, score };
  }
  if (controlMetrics.steps < treatmentMetrics.steps) {
    reasons.push(
      `Control used ${treatmentMetrics.steps - controlMetrics.steps} fewer steps`
    );
    return { verdict: "control_wins", reasons, score };
  }

  reasons.push("Both had same steps and similar timing");
  return { verdict: "inconclusive", reasons, score };
}

export async function POST(req: NextRequest) {
  let body: {
    task?: string;
    model?: string;
    suggestion?: Suggestion;
    maxSteps?: number;
  };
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

  if (!body.suggestion) {
    return new Response(
      JSON.stringify({ error: "suggestion is required" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const maxSteps = clampMaxSteps(body.maxSteps);
  const sanitizedTask = taskResult.sanitized;
  const suggestion = body.suggestion;
  const treatmentInstruction = buildTreatmentInstruction(
    sanitizedTask,
    suggestion
  );

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();

      function sendEvent(event: EvalSSEEvent) {
        try {
          const data = `data: ${JSON.stringify(event)}\n\n`;
          controller.enqueue(encoder.encode(data));
        } catch {
          // Controller may be closed
        }
      }

      let controlStagehand: Stagehand | null = null;
      let treatmentStagehand: Stagehand | null = null;
      let tabPollInterval: ReturnType<typeof setInterval> | null = null;

      try {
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
          console.log(`[Eval] Initializing ${label} session...`);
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
          console.log(`[Eval] ${label} session started: ${sid}`);
          const debug = sid ? await fetchDebugPages(sid) : { liveViewUrl: "", pages: [] };
          console.log(`[Eval] ${label} liveViewUrl: ${debug.liveViewUrl ? "OK" : "EMPTY"}, tabs: ${debug.pages.length}`);
          return { stagehand: sh, sessionId: sid, ...debug };
        }

        // Initialize both in parallel
        const [controlInit, treatmentInit] = await Promise.all([
          initSession("control"),
          initSession("treatment"),
        ]);

        controlStagehand = controlInit.stagehand;
        treatmentStagehand = treatmentInit.stagehand;

        console.log("[Eval] Both sessions ready, sending eval_session_created");

        // Track page counts for tab polling
        let controlPageCount = controlInit.pages.length;
        let treatmentPageCount = treatmentInit.pages.length;

        // Send session info for both
        sendEvent({
          type: "eval_session_created",
          control: {
            sessionId: controlInit.sessionId,
            liveViewUrl: controlInit.liveViewUrl,
            pages: controlInit.pages,
          },
          treatment: {
            sessionId: treatmentInit.sessionId,
            liveViewUrl: treatmentInit.liveViewUrl,
            pages: treatmentInit.pages,
          },
          timestamp: Date.now(),
        });

        // Poll for new tabs every 3 seconds
        tabPollInterval = setInterval(async () => {
          if (controlInit.sessionId) {
            const debug = await fetchDebugPages(controlInit.sessionId);
            if (debug.pages.length !== controlPageCount) {
              controlPageCount = debug.pages.length;
              sendEvent({
                type: "eval_tabs_updated",
                variant: "control",
                pages: debug.pages,
                timestamp: Date.now(),
              });
            }
          }
          if (treatmentInit.sessionId) {
            const debug = await fetchDebugPages(treatmentInit.sessionId);
            if (debug.pages.length !== treatmentPageCount) {
              treatmentPageCount = debug.pages.length;
              sendEvent({
                type: "eval_tabs_updated",
                variant: "treatment",
                pages: debug.pages,
                timestamp: Date.now(),
              });
            }
          }
        }, 3000);

        console.log("[Eval] Creating agents and starting execution...");

        // Run both agents in parallel
        const controlAgent = controlStagehand.agent({
          model: {
            modelName: "openai/gpt-4.1-2025-04-14",
            apiKey: process.env.OPENAI_API_KEY,
          },
          stream: true,
        });
        const treatmentAgent = treatmentStagehand.agent({
          model: {
            modelName: "openai/gpt-4.1-2025-04-14",
            apiKey: process.env.OPENAI_API_KEY,
          },
          stream: true,
        });

        const wallClockStart = Date.now();

        // Track step counts per variant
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

        console.log("[Eval] Executing both agents...");
        // Execute both agents in parallel
        const [controlStream, treatmentStream] = await Promise.all([
          controlAgent.execute({
            instruction: sanitizedTask,
            maxSteps,
            callbacks: makeCallbacks("control"),
          }),
          treatmentAgent.execute({
            instruction: treatmentInstruction,
            maxSteps,
            callbacks: makeCallbacks("treatment"),
          }),
        ]);

        // Consume both text streams in parallel
        const consumeStream = async (
          streamResult: typeof controlStream,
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
          consumeStream(controlStream, "control"),
          consumeStream(treatmentStream, "treatment"),
        ]);

        console.log("[Eval] Both agents completed, computing verdict...");
        // Compute verdict
        const { verdict, reasons, score } = computeVerdict(
          controlMetrics,
          treatmentMetrics
        );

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
        console.error("[Eval] Fatal error:", error);
        sendEvent({
          type: "eval_agent_error",
          variant: "control",
          error: error instanceof Error ? error.message : String(error),
          timestamp: Date.now(),
        });
      } finally {
        if (tabPollInterval) clearInterval(tabPollInterval);
        for (const sh of [controlStagehand, treatmentStagehand]) {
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
