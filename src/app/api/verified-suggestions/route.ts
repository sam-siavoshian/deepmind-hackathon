import { NextRequest, NextResponse } from "next/server";
import { readFile, writeFile, mkdir } from "fs/promises";
import { join } from "path";
import type { VerifiedSuggestion } from "@/lib/eval-types";

const DATA_DIR = join(process.cwd(), "data");
const FILE_PATH = join(DATA_DIR, "verified-suggestions.json");

async function ensureDir() {
  try {
    await mkdir(DATA_DIR, { recursive: true });
  } catch {
    // Already exists
  }
}

async function readVerified(): Promise<VerifiedSuggestion[]> {
  try {
    const content = await readFile(FILE_PATH, "utf-8");
    return JSON.parse(content);
  } catch {
    return [];
  }
}

async function writeVerified(data: VerifiedSuggestion[]): Promise<void> {
  await writeFile(FILE_PATH, JSON.stringify(data, null, 2), "utf-8");
}

export async function GET() {
  await ensureDir();
  const data = await readVerified();
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  try {
    const body: VerifiedSuggestion = await req.json();

    if (!body.id || !body.suggestion || !body.verdict) {
      return NextResponse.json(
        { error: "id, suggestion, and verdict are required" },
        { status: 400 }
      );
    }

    await ensureDir();
    const existing = await readVerified();

    // Prevent duplicates by suggestion id
    if (existing.some((v) => v.id === body.id)) {
      return NextResponse.json({ ok: true, duplicate: true });
    }

    existing.push(body);
    await writeVerified(existing);

    return NextResponse.json({ ok: true, count: existing.length });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to save verified suggestion",
      },
      { status: 500 }
    );
  }
}
