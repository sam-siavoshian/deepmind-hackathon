import { NextResponse } from "next/server";
import { readdir, readFile, mkdir } from "fs/promises";
import { join } from "path";
import type { RunSuggestions } from "@/lib/types";

const DATA_DIR = join(process.cwd(), "data", "suggestions");

async function ensureDir() {
  try {
    await mkdir(DATA_DIR, { recursive: true });
  } catch {
    // Already exists
  }
}

export async function GET() {
  await ensureDir();

  try {
    const files = await readdir(DATA_DIR);
    const jsonFiles = files.filter((f) => f.endsWith(".json"));

    const results: RunSuggestions[] = [];

    for (const file of jsonFiles) {
      try {
        const content = await readFile(join(DATA_DIR, file), "utf-8");
        const data: RunSuggestions = JSON.parse(content);
        if (data.suggestions && data.suggestions.length > 0) {
          results.push(data);
        }
      } catch {
        // Skip malformed files
      }
    }

    // Sort by creation date, newest first
    results.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    // Deduplicate suggestions across all runs by normalized suggestion text.
    // Keep the first occurrence (from the newest run since sorted newest-first).
    const seenTexts = new Set<string>();
    for (const run of results) {
      run.suggestions = run.suggestions.filter((s) => {
        const key = s.suggestion.trim().toLowerCase();
        if (seenTexts.has(key)) return false;
        seenTexts.add(key);
        return true;
      });
    }

    // Remove runs that became empty after dedup
    const deduped = results.filter((r) => r.suggestions.length > 0);

    return NextResponse.json(deduped);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to list suggestions",
      },
      { status: 500 }
    );
  }
}
