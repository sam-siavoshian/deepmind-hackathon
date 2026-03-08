import { CloudClient } from "chromadb";
import type { VerifiedSuggestion } from "./eval-types";

const COLLECTION_NAME = "verified_suggestions";
const EMBED_MODEL = "gemini-embedding-001";
const EMBED_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${EMBED_MODEL}:batchEmbedContents`;

let _client: CloudClient | null = null;

function getClient(): CloudClient {
  if (!_client) {
    const apiKey = process.env.CHROMA_API_KEY;
    const tenant = process.env.CHROMA_TENANT;
    const database = process.env.CHROMA_DATABASE;

    if (!apiKey || !tenant || !database) {
      throw new Error(
        "Missing Chroma env vars: CHROMA_API_KEY, CHROMA_TENANT, CHROMA_DATABASE"
      );
    }

    _client = new CloudClient({ apiKey, tenant, database });
  }
  return _client;
}

async function getCollection() {
  const client = getClient();
  return client.getOrCreateCollection({ name: COLLECTION_NAME });
}

/**
 * Generate embeddings using Google's text-embedding-004 model.
 */
async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!apiKey) {
    throw new Error("GOOGLE_GENERATIVE_AI_API_KEY is required for embeddings");
  }

  const requests = texts.map((text) => ({
    model: `models/${EMBED_MODEL}`,
    content: { parts: [{ text }] },
  }));

  const response = await fetch(`${EMBED_API_URL}?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ requests }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Embedding API error (${response.status}): ${err}`);
  }

  const data = await response.json();
  return data.embeddings.map(
    (e: { values: number[] }) => e.values
  );
}

/**
 * Build a searchable document string from a verified suggestion.
 */
function buildDocument(vs: VerifiedSuggestion): string {
  return [
    `Task: ${vs.task}`,
    `Suggestion: ${vs.suggestion.suggestion}`,
    `How: ${vs.suggestion.how}`,
    `When: ${vs.suggestion.when}`,
    `Category: ${vs.suggestion.category}`,
  ].join("\n");
}

/**
 * Build flat metadata for Chroma (only primitive values allowed).
 */
function buildMetadata(vs: VerifiedSuggestion): Record<string, string | number | boolean> {
  return {
    task: vs.task,
    model: vs.model,
    category: vs.suggestion.category,
    suggestion: vs.suggestion.suggestion,
    how: vs.suggestion.how,
    when: vs.suggestion.when,
    verdict: vs.verdict,
    score: vs.score.total,
    verifiedAt: vs.verifiedAt,
  };
}

/**
 * Upsert verified suggestions into Chroma.
 * Safe to call multiple times — uses suggestion ID as Chroma ID.
 */
export async function syncSuggestions(
  suggestions: VerifiedSuggestion[]
): Promise<{ synced: number }> {
  if (suggestions.length === 0) return { synced: 0 };

  const collection = await getCollection();

  const ids = suggestions.map((s) => s.id);
  const documents = suggestions.map(buildDocument);
  const metadatas = suggestions.map(buildMetadata);
  const embeddings = await generateEmbeddings(documents);

  await collection.upsert({ ids, documents, metadatas, embeddings });

  return { synced: suggestions.length };
}

export interface RetrievedSuggestion {
  id: string;
  task: string;
  suggestion: string;
  how: string;
  when: string;
  category: string;
  score: number;
  distance: number;
}

/**
 * Query Chroma for the most relevant suggestions given a task description.
 */
export async function querySuggestions(
  taskDescription: string,
  nResults: number = 3
): Promise<RetrievedSuggestion[]> {
  const collection = await getCollection();

  const [queryEmbedding] = await generateEmbeddings([taskDescription]);

  const results = await collection.query({
    queryEmbeddings: [queryEmbedding],
    nResults,
    include: ["documents", "metadatas", "distances"],
  });

  if (!results.ids[0] || results.ids[0].length === 0) {
    return [];
  }

  const suggestions: RetrievedSuggestion[] = [];

  for (let i = 0; i < results.ids[0].length; i++) {
    const meta = results.metadatas?.[0]?.[i] as Record<string, unknown> | undefined;
    const distance = (results.distances?.[0]?.[i] as number) ?? 1;

    if (meta) {
      suggestions.push({
        id: results.ids[0][i] as string,
        task: (meta.task as string) || "",
        suggestion: (meta.suggestion as string) || "",
        how: (meta.how as string) || "",
        when: (meta.when as string) || "",
        category: (meta.category as string) || "",
        score: (meta.score as number) || 0,
        distance,
      });
    }
  }

  return suggestions;
}

/**
 * Get the count of documents in the collection.
 */
export async function getCollectionCount(): Promise<number> {
  const collection = await getCollection();
  return collection.count();
}

/**
 * Minimum relevance threshold (0–1). Suggestions below this are filtered out.
 * Relevance = 1 - distance; distance ~0 = very similar, distance ~1+ = unrelated.
 */
const MIN_RELEVANCE = 0.3;

/**
 * Build a prompt injection string from retrieved suggestions.
 * Filters out low-relevance suggestions to avoid adding noise.
 * This gets prepended to the agent's task instruction.
 */
export function buildExperiencePrompt(
  retrieved: RetrievedSuggestion[]
): string {
  // Filter to only high-relevance suggestions
  const relevant = retrieved.filter(
    (r) => Math.max(0, 1 - r.distance) >= MIN_RELEVANCE
  );

  if (relevant.length === 0) return "";

  const lines = relevant.map((r, i) => {
    return [
      `${i + 1}. ${r.suggestion}`,
      `   How: ${r.how}`,
      `   When: ${r.when}`,
    ].join("\n");
  });

  return `LEARNED OPTIMIZATIONS (apply these):
${lines.join("\n")}

`;
}
