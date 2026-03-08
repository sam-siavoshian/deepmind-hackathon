import { NextRequest, NextResponse } from "next/server";
import { querySuggestions } from "@/lib/chroma";

/**
 * POST /api/experience/query
 * Query ChromaDB for relevant suggestions given a task description.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const task = body.task;
    const nResults = Math.min(Math.max(Number(body.nResults) || 3, 1), 10);

    if (!task || typeof task !== "string" || task.trim().length < 3) {
      return NextResponse.json(
        { error: "task is required (min 3 characters)" },
        { status: 400 }
      );
    }

    const suggestions = await querySuggestions(task.trim(), nResults);

    return NextResponse.json({ suggestions, count: suggestions.length });
  } catch (error) {
    console.error("[Experience Query] Error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to query suggestions",
      },
      { status: 500 }
    );
  }
}
