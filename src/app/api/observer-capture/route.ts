import { NextRequest } from "next/server";
import { chromium, type Browser } from "playwright";
import { execFile as execFileCb } from "child_process";
import { promisify } from "util";
import {
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
  existsSync,
} from "fs";
import { join } from "path";
import { tmpdir } from "os";

const execFile = promisify(execFileCb);

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const FPS = 2;
const FRAME_INTERVAL_MS = 1000 / FPS; // 500ms
const CLIP_DURATION_S = 10;
const FRAMES_PER_CLIP = FPS * CLIP_DURATION_S; // 20

export async function POST(req: NextRequest) {
  let body: { debuggerUrl?: string };
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const debuggerUrl = body.debuggerUrl;
  if (!debuggerUrl || typeof debuggerUrl !== "string") {
    return new Response(
      JSON.stringify({ error: "debuggerUrl is required" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const sessionId = `obs_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const baseDir = join(tmpdir(), `observer-${sessionId}`);
  mkdirSync(baseDir, { recursive: true });

  const encoder = new TextEncoder();
  let browser: Browser | null = null;
  let stopped = false;

  req.signal.addEventListener("abort", () => {
    stopped = true;
  });

  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: object) => {
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(data)}\n\n`)
          );
        } catch {
          // Controller may be closed
        }
      };

      try {
        console.log("[Observer Capture] Launching browser for:", debuggerUrl);
        browser = await chromium.launch({ headless: true });
        const page = await browser.newPage({
          viewport: { width: 1280, height: 720 },
        });

        await page.goto(debuggerUrl, {
          waitUntil: "domcontentloaded",
          timeout: 30000,
        });

        // Brief wait for DevTools to establish WebSocket and start rendering
        await page.waitForTimeout(500);
        console.log("[Observer Capture] Page loaded, starting capture");

        send({ type: "ready" });

        let clipIndex = 0;

        while (!stopped) {
          const batchDir = join(baseDir, `batch_${clipIndex}`);
          mkdirSync(batchDir, { recursive: true });

          // Capture FRAMES_PER_CLIP screenshots at FPS rate
          let capturedFrames = 0;
          for (let f = 0; f < FRAMES_PER_CLIP && !stopped; f++) {
            try {
              const screenshot = await page.screenshot({
                type: "jpeg",
                quality: 70,
              });
              writeFileSync(
                join(batchDir, `frame_${String(f).padStart(4, "0")}.jpg`),
                screenshot
              );
              capturedFrames++;
            } catch (e) {
              console.warn("[Observer Capture] Screenshot failed:", e);
            }

            // Wait for next frame (skip delay on last frame)
            if (!stopped && f < FRAMES_PER_CLIP - 1) {
              await new Promise((r) => setTimeout(r, FRAME_INTERVAL_MS));
            }
          }

          if (stopped || capturedFrames === 0) break;

          // Create video clip with ffmpeg
          const clipPath = join(baseDir, `clip_${clipIndex}.webm`);
          try {
            await execFile(
              "ffmpeg",
              [
                "-framerate",
                String(FPS),
                "-i",
                join(batchDir, "frame_%04d.jpg"),
                "-frames:v",
                String(capturedFrames),
                "-c:v",
                "libvpx",
                "-pix_fmt",
                "yuv420p",
                "-b:v",
                "500k",
                "-f",
                "webm",
                "-y",
                clipPath,
              ],
              { timeout: 15000 }
            );

            const clipData = readFileSync(clipPath);
            console.log(
              `[Observer Capture] Clip ${clipIndex} created: ${clipData.length} bytes`
            );

            send({
              type: "clip",
              clipIndex,
              base64: clipData.toString("base64"),
              mimeType: "video/webm",
            });
          } catch (e) {
            console.error("[Observer Capture] ffmpeg error:", e);
          }

          // Cleanup batch dir and clip file
          try {
            rmSync(batchDir, { recursive: true, force: true });
            if (existsSync(clipPath)) rmSync(clipPath);
          } catch {}

          clipIndex++;
        }
      } catch (error) {
        console.error("[Observer Capture] Fatal error:", error);
        send({
          type: "error",
          message:
            error instanceof Error ? error.message : "Observer capture failed",
        });
      } finally {
        console.log("[Observer Capture] Cleaning up");
        if (browser) {
          try {
            await browser.close();
          } catch {}
        }
        try {
          if (existsSync(baseDir))
            rmSync(baseDir, { recursive: true, force: true });
        } catch {}
        try {
          controller.close();
        } catch {}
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
