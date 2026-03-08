import { NextRequest } from "next/server";
import { Stagehand } from "@browserbasehq/stagehand";
import { sanitizeTask, clampMaxSteps } from "@/lib/sanitize";
import type { SSEEvent } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: NextRequest) {
  let body: { task?: string; model?: string; maxSteps?: number };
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
  const sanitizedTask = taskResult.sanitized;

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();

      function sendEvent(event: SSEEvent) {
        try {
          const data = `data: ${JSON.stringify(event)}\n\n`;
          controller.enqueue(encoder.encode(data));
        } catch {
          // Controller may be closed
        }
      }

      let stagehand: Stagehand | null = null;
      let tabPollInterval: ReturnType<typeof setInterval> | null = null;

      try {
        stagehand = new Stagehand({
          env: "BROWSERBASE",
          apiKey: process.env.BROWSERBASE_API_KEY,
          projectId: process.env.BROWSERBASE_PROJECT_ID,
          experimental: true,
          model: {
            modelName: "openai/gpt-4.1-2025-04-14",
            apiKey: process.env.OPENAI_API_KEY,
          },
        });
        await stagehand.init();

        const sessionId = stagehand.browserbaseSessionID;

        // Fetch live view URLs from Browserbase API (including all tabs)
        let liveViewUrl = "";
        let pages: Array<{ debuggerFullscreenUrl: string; debuggerUrl: string }> = [];
        const bbApiKey = process.env.BROWSERBASE_API_KEY!;

        async function fetchDebugPages() {
          if (!sessionId) return;
          try {
            const debugRes = await fetch(
              `https://api.browserbase.com/v1/sessions/${sessionId}/debug`,
              { headers: { "x-bb-api-key": bbApiKey } }
            );
            if (debugRes.ok) {
              const debugData = await debugRes.json();
              liveViewUrl = debugData.debuggerFullscreenUrl || liveViewUrl;
              if (Array.isArray(debugData.pages)) {
                pages = debugData.pages.map(
                  (p: { debuggerFullscreenUrl?: string; debuggerUrl?: string }) => ({
                    debuggerFullscreenUrl: p.debuggerFullscreenUrl || "",
                    debuggerUrl: p.debuggerUrl || "",
                  })
                );
              }
            }
          } catch {
            // Non-critical
          }
        }

        await fetchDebugPages();

        sendEvent({
          type: "session_created",
          sessionId: sessionId || "",
          liveViewUrl,
          pages,
          timestamp: Date.now(),
        });

        // Poll for new tabs every 3 seconds
        let lastPageCount = pages.length;
        tabPollInterval = setInterval(async () => {
          await fetchDebugPages();
          if (pages.length !== lastPageCount) {
            lastPageCount = pages.length;
            sendEvent({
              type: "tabs_updated" as const,
              pages,
              timestamp: Date.now(),
            });
          }
        }, 3000);

        const agent = stagehand.agent({
          model: {
            modelName: "openai/gpt-4.1-2025-04-14",
            apiKey: process.env.OPENAI_API_KEY,
          },
          stream: true,
        });

        const wallClockStart = Date.now();
        let stepCount = 0;
        let lastStepTime = wallClockStart;

        sendEvent({
          type: "agent_started",
          timestamp: Date.now(),
        });

        const streamResult = await agent.execute({
          instruction: sanitizedTask,
          maxSteps,
          callbacks: {
            onStepFinish: async (event: Record<string, unknown>) => {
              stepCount++;
              const now = Date.now();
              const stepDuration = now - lastStepTime;
              lastStepTime = now;

              // Extract tool info from step event
              let stepType = "unknown";
              let actionDesc: string | undefined;
              let reasoning: string | undefined;
              let pageUrl: string | undefined;
              let taskCompleted = false;

              const toolCalls = event.toolCalls as
                | Array<{
                    toolName?: string;
                    args?: Record<string, unknown>;
                  }>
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
                taskCompleted = !!(
                  args.taskCompleted || args.taskComplete
                );
              }

              sendEvent({
                type: "step_progress",
                stepIndex: stepCount,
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
            onError: ({
              error,
            }: {
              error: unknown;
            }) => {
              sendEvent({
                type: "agent_error",
                error:
                  error instanceof Error
                    ? error.message
                    : String(error),
                stepIndex: stepCount,
                timestamp: Date.now(),
              });
            },
          },
        });

        // Consume the text stream (required for agent to progress)
        for await (const _delta of streamResult.textStream) {
          // Stream consumed but we don't need to forward every text chunk
        }

        const finalResult = await streamResult.result;
        const wallClockEnd = Date.now();

        sendEvent({
          type: "agent_completed",
          success: finalResult.success ?? false,
          message: finalResult.message || "Task finished",
          totalActions: finalResult.actions?.length ?? stepCount,
          timing: {
            totalWallClockMs: wallClockEnd - wallClockStart,
            inferenceTimeMs:
              finalResult.usage?.inference_time_ms ?? 0,
          },
          usage: {
            inputTokens: finalResult.usage?.input_tokens ?? 0,
            outputTokens: finalResult.usage?.output_tokens ?? 0,
            reasoningTokens:
              finalResult.usage?.reasoning_tokens ?? 0,
            cachedInputTokens:
              finalResult.usage?.cached_input_tokens ?? 0,
          },
          timestamp: Date.now(),
        });
      } catch (error) {
        sendEvent({
          type: "agent_error",
          error:
            error instanceof Error
              ? error.message
              : String(error),
          timestamp: Date.now(),
        });
      } finally {
        if (tabPollInterval) clearInterval(tabPollInterval);
        if (stagehand) {
          try {
            await stagehand.close();
          } catch {
            // Ignore cleanup errors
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
