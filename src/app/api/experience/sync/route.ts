import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { join } from "path";
import { syncSuggestions, getCollectionCount } from "@/lib/chroma";
import type { VerifiedSuggestion } from "@/lib/eval-types";

const FILE_PATH = join(process.cwd(), "data", "verified-suggestions.json");

async function readVerified(): Promise<VerifiedSuggestion[]> {
  try {
    const content = await readFile(FILE_PATH, "utf-8");
    return JSON.parse(content);
  } catch {
    return [];
  }
}

/**
 * POST /api/experience/sync
 * Reads verified suggestions from disk and upserts them into ChromaDB.
 */
export async function POST() {
  try {
    const suggestions = await readVerified();

    if (suggestions.length === 0) {
      return NextResponse.json({
        synced: 0,
        total: 0,
        message: "No verified suggestions to sync",
      });
    }

    const { synced } = await syncSuggestions(suggestions);
    const total = await getCollectionCount();

    return NextResponse.json({
      synced,
      total,
      message: `Synced ${synced} suggestions to ChromaDB`,
    });
  } catch (error) {
    console.error("[Experience Sync] Error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to sync suggestions",
      },
      { status: 500 }
    );
  }
}

/**
 * GET /api/experience/sync
 * Returns the current count of suggestions in ChromaDB.
 */
export async function GET() {
  try {
    const total = await getCollectionCount();
    return NextResponse.json({ total });
  } catch (error) {
    console.error("[Experience Sync] Error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to get collection count",
      },
      { status: 500 }
    );
  }
}
