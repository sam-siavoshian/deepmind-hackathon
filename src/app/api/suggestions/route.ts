import { NextRequest, NextResponse } from "next/server";
import { readFile, writeFile, mkdir, unlink } from "fs/promises";
import { join } from "path";
import type { RunSuggestions, Suggestion } from "@/lib/types";

const DATA_DIR = join(process.cwd(), "data", "suggestions");

async function ensureDir() {
  try {
    await mkdir(DATA_DIR, { recursive: true });
  } catch {
    // Already exists
  }
}

function filePath(runId: string): string {
  // Sanitize runId to prevent path traversal
  const safe = runId.replace(/[^a-zA-Z0-9_-]/g, "");
  return join(DATA_DIR, `${safe}.json`);
}

// POST: Append a suggestion to a run's JSON file
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      runId,
      task,
      model,
      suggestion,
    }: {
      runId: string;
      task: string;
      model: string;
      suggestion: Suggestion;
    } = body;

    if (!runId || !suggestion) {
      return NextResponse.json(
        { error: "runId and suggestion are required" },
        { status: 400 }
      );
    }

    await ensureDir();
    const fp = filePath(runId);

    let data: RunSuggestions;
    try {
      const existing = await readFile(fp, "utf-8");
      data = JSON.parse(existing);
    } catch {
      // File doesn't exist yet, create new
      data = {
        runId,
        task: task || "",
        model: model || "",
        suggestions: [],
        createdAt: new Date().toISOString(),
      };
    }

    data.suggestions.push(suggestion);
    await writeFile(fp, JSON.stringify(data, null, 2), "utf-8");

    return NextResponse.json({ ok: true, count: data.suggestions.length });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to save suggestion",
      },
      { status: 500 }
    );
  }
}

// GET: Retrieve suggestions for a run
export async function GET(req: NextRequest) {
  const runId = req.nextUrl.searchParams.get("runId");
  if (!runId) {
    return NextResponse.json(
      { error: "runId query param required" },
      { status: 400 }
    );
  }

  await ensureDir();
  const fp = filePath(runId);

  try {
    const content = await readFile(fp, "utf-8");
    return NextResponse.json(JSON.parse(content));
  } catch {
    return NextResponse.json(
      { runId, task: "", model: "", suggestions: [], createdAt: "" },
      { status: 200 }
    );
  }
}

// DELETE: Remove a single suggestion or an entire run
export async function DELETE(req: NextRequest) {
  try {
    const { runId, suggestionId } = await req.json();

    if (!runId || typeof runId !== "string") {
      return NextResponse.json(
        { error: "runId is required" },
        { status: 400 }
      );
    }

    await ensureDir();
    const fp = filePath(runId);

    // If no suggestionId, delete the entire run file
    if (!suggestionId) {
      try {
        await unlink(fp);
      } catch {
        // File doesn't exist — that's fine
      }
      return NextResponse.json({ ok: true, deleted: "run" });
    }

    // Otherwise remove a single suggestion from the run
    let data: RunSuggestions;
    try {
      const content = await readFile(fp, "utf-8");
      data = JSON.parse(content);
    } catch {
      return NextResponse.json(
        { error: "Run not found" },
        { status: 404 }
      );
    }

    const before = data.suggestions.length;
    data.suggestions = data.suggestions.filter((s) => s.id !== suggestionId);

    if (data.suggestions.length === before) {
      return NextResponse.json(
        { error: "Suggestion not found" },
        { status: 404 }
      );
    }

    // If no suggestions left, delete the file entirely
    if (data.suggestions.length === 0) {
      try {
        await unlink(fp);
      } catch {
        // Already gone
      }
      return NextResponse.json({ ok: true, deleted: "run" });
    }

    await writeFile(fp, JSON.stringify(data, null, 2), "utf-8");
    return NextResponse.json({
      ok: true,
      deleted: "suggestion",
      remaining: data.suggestions.length,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to delete suggestion",
      },
      { status: 500 }
    );
  }
}
