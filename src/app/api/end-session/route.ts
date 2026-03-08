import { NextRequest } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Forcibly ends one or more Browserbase sessions.
 * Called by the frontend when a user clicks Stop/Cancel.
 */
export async function POST(req: NextRequest) {
  let body: { sessionIds?: string[] };
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const sessionIds = body.sessionIds;
  if (!Array.isArray(sessionIds) || sessionIds.length === 0) {
    return new Response(
      JSON.stringify({ error: "sessionIds array is required" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const apiKey = process.env.BROWSERBASE_API_KEY;
  const projectId = process.env.BROWSERBASE_PROJECT_ID;

  if (!apiKey || !projectId) {
    return new Response(
      JSON.stringify({ error: "Missing Browserbase credentials" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  const results = await Promise.allSettled(
    sessionIds
      .filter((id) => typeof id === "string" && id.length > 0)
      .map(async (sessionId) => {
        // Use the Browserbase API to update the session status
        const res = await fetch(
          `https://api.browserbase.com/v1/sessions/${encodeURIComponent(sessionId)}`,
          {
            method: "POST",
            headers: {
              "x-bb-api-key": apiKey,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              status: "REQUEST_RELEASE",
              projectId,
            }),
          }
        );

        if (!res.ok) {
          const text = await res.text().catch(() => "");
          console.error(
            `[EndSession] Failed to end session ${sessionId}: ${res.status} ${text}`
          );
          throw new Error(`HTTP ${res.status}`);
        }

        console.log(`[EndSession] Successfully ended session ${sessionId}`);
        return sessionId;
      })
  );

  const ended = results
    .filter((r) => r.status === "fulfilled")
    .map((r) => (r as PromiseFulfilledResult<string>).value);
  const failed = results
    .filter((r) => r.status === "rejected")
    .map((_, i) => sessionIds[i]);

  return new Response(
    JSON.stringify({ ended, failed }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );
}
