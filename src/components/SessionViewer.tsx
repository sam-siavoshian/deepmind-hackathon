"use client";

import { useState, useEffect } from "react";
import type { AgentRunState, LivePage } from "@/lib/types";

interface SessionViewerProps {
  liveViewUrl: string | null;
  pages?: LivePage[];
  status: AgentRunState["status"];
  sessionId: string | null;
  result?: { success: boolean; message: string } | null;
  error?: string | null;
  stepCount?: number;
}

export default function SessionViewer({
  liveViewUrl,
  pages,
  status,
  sessionId,
  result,
  error,
  stepCount,
}: SessionViewerProps) {
  const [activeTab, setActiveTab] = useState(0);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const pageList = pages || [];

  // Auto-switch to newest tab when a new tab appears
  useEffect(() => {
    if (pageList.length > 1) {
      setActiveTab(pageList.length - 1);
    } else if (pageList.length > 0 && activeTab >= pageList.length) {
      setActiveTab(pageList.length - 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageList.length]);

  // Reset iframe loaded state when active tab or URL changes
  useEffect(() => {
    setIframeLoaded(false);
  }, [activeTab, liveViewUrl]);

  const showPlaceholder = !liveViewUrl || status === "idle";
  const showEnded = status === "completed" || status === "error";
  const hasTabs = pageList.length > 1;

  // Get the active iframe URL
  const activeUrl =
    hasTabs && pageList[activeTab]
      ? pageList[activeTab].debuggerFullscreenUrl
      : liveViewUrl;

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-text-secondary">
            Live session
          </span>
          {status === "running" && (
            <span className="flex items-center gap-1 text-[10px] font-medium text-accent bg-accent/8 px-1.5 py-0.5 rounded">
              <span className="h-1.5 w-1.5 rounded-full bg-accent animate-pulse" />
              Live
            </span>
          )}
          {hasTabs && (
            <span className="text-[10px] font-mono text-text-muted">
              {pageList.length} tabs
            </span>
          )}
        </div>
        {sessionId && (
          <a
            href={`https://www.browserbase.com/sessions/${sessionId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-xs text-text-muted hover:text-accent transition-colors"
          >
            Open in Browserbase
            <svg
              className="h-3 w-3"
              viewBox="0 0 20 20"
              fill="currentColor"
            >
              <path
                fillRule="evenodd"
                d="M4.25 5.5a.75.75 0 00-.75.75v8.5c0 .414.336.75.75.75h8.5a.75.75 0 00.75-.75v-4a.75.75 0 011.5 0v4A2.25 2.25 0 0112.75 17h-8.5A2.25 2.25 0 012 14.75v-8.5A2.25 2.25 0 014.25 4h5a.75.75 0 010 1.5h-5z"
                clipRule="evenodd"
              />
              <path
                fillRule="evenodd"
                d="M6.194 12.753a.75.75 0 001.06.053L16.5 4.44v2.81a.75.75 0 001.5 0v-4.5a.75.75 0 00-.75-.75h-4.5a.75.75 0 000 1.5h2.553l-9.056 8.194a.75.75 0 00-.053 1.06z"
                clipRule="evenodd"
              />
            </svg>
          </a>
        )}
      </div>

      {/* Tab bar — only show when multiple tabs exist */}
      {hasTabs && !showPlaceholder && !showEnded && (
        <div className="flex items-center gap-1 mb-2 overflow-x-auto pb-1">
          {pageList.map((_, index) => (
            <button
              key={index}
              onClick={() => setActiveTab(index)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-all whitespace-nowrap ${
                activeTab === index
                  ? "bg-accent/10 text-accent border border-accent/20"
                  : "text-text-muted hover:text-text-secondary hover:bg-surface-raised border border-transparent"
              }`}
            >
              <svg className="h-3 w-3 flex-shrink-0" viewBox="0 0 16 16" fill="currentColor">
                <path d="M0 2a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2h5a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V2zm2 0v10h12V4H9a2 2 0 0 1-2-2H2z" />
              </svg>
              Tab {index + 1}
            </button>
          ))}
        </div>
      )}

      <div className="relative flex-1 rounded-lg overflow-hidden session-viewer-frame min-h-[340px]">
        {showEnded ? (
          /* Session ended overlay */
          <div className="absolute inset-0 session-dot-grid flex flex-col items-center justify-center">
            <div className="flex flex-col items-center gap-5 max-w-[320px] text-center">
              {/* Status icon */}
              <div
                className={`h-14 w-14 rounded-full flex items-center justify-center ${
                  status === "completed" && result?.success
                    ? "bg-success/10"
                    : status === "error"
                      ? "bg-error/10"
                      : "bg-warning/10"
                }`}
              >
                {status === "completed" && result?.success ? (
                  <svg className="h-7 w-7 text-success" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                  </svg>
                ) : status === "error" ? (
                  <svg className="h-7 w-7 text-error" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                  </svg>
                ) : (
                  <svg className="h-7 w-7 text-warning" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                )}
              </div>

              {/* Status text */}
              <div className="space-y-1.5">
                <p className="text-sm font-semibold text-foreground">
                  {status === "completed" && result?.success
                    ? "Session complete"
                    : status === "error"
                      ? "Session failed"
                      : "Session ended"}
                </p>
                {result?.message && (
                  <p className="text-xs text-text-secondary leading-relaxed line-clamp-3">
                    {result.message}
                  </p>
                )}
                {status === "error" && error && !result && (
                  <p className="text-xs text-error/80 leading-relaxed line-clamp-3">
                    {error}
                  </p>
                )}
              </div>

              {/* Stats row */}
              {stepCount !== undefined && stepCount > 0 && (
                <div className="flex items-center gap-3 text-[11px] text-text-muted">
                  <span className="flex items-center gap-1">
                    <svg className="h-3 w-3" viewBox="0 0 16 16" fill="currentColor">
                      <path d="M2 4.5A.5.5 0 012.5 4h11a.5.5 0 010 1h-11A.5.5 0 012 4.5zm0 3.5a.5.5 0 01.5-.5h7a.5.5 0 010 1h-7A.5.5 0 012 8zm0 3.5a.5.5 0 01.5-.5h9a.5.5 0 010 1h-9a.5.5 0 01-.5-.5z" />
                    </svg>
                    {stepCount} {stepCount === 1 ? "step" : "steps"}
                  </span>
                </div>
              )}

              {/* Replay link */}
              {sessionId && (
                <a
                  href={`https://www.browserbase.com/sessions/${sessionId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:text-accent-dim transition-colors px-3 py-1.5 rounded-md border border-accent/20 hover:border-accent/40 hover:bg-accent/5"
                >
                  View session replay
                  <svg className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M4.25 5.5a.75.75 0 00-.75.75v8.5c0 .414.336.75.75.75h8.5a.75.75 0 00.75-.75v-4a.75.75 0 011.5 0v4A2.25 2.25 0 0112.75 17h-8.5A2.25 2.25 0 012 14.75v-8.5A2.25 2.25 0 014.25 4h5a.75.75 0 010 1.5h-5z" clipRule="evenodd" />
                    <path fillRule="evenodd" d="M6.194 12.753a.75.75 0 001.06.053L16.5 4.44v2.81a.75.75 0 001.5 0v-4.5a.75.75 0 00-.75-.75h-4.5a.75.75 0 000 1.5h2.553l-9.056 8.194a.75.75 0 00-.053 1.06z" clipRule="evenodd" />
                  </svg>
                </a>
              )}
            </div>
          </div>
        ) : showPlaceholder ? (
          /* Rich empty state with dot grid */
          <div className="absolute inset-0 session-dot-grid flex flex-col items-center justify-center">
            <div className="flex flex-col items-center gap-4 max-w-[280px] text-center">
              {/* Browser window illustration */}
              <div className="relative">
                <div className="w-20 h-14 rounded-lg border-2 border-border-bright bg-white shadow-sm overflow-hidden">
                  <div className="h-3 bg-surface-raised border-b border-border flex items-center gap-1 px-1.5">
                    <div className="h-1 w-1 rounded-full bg-border-bright" />
                    <div className="h-1 w-1 rounded-full bg-border-bright" />
                    <div className="h-1 w-1 rounded-full bg-border-bright" />
                  </div>
                  <div className="p-1.5 space-y-1">
                    <div className="h-1 w-12 rounded-full bg-surface-raised" />
                    <div className="h-1 w-8 rounded-full bg-surface-raised" />
                    <div className="h-1 w-10 rounded-full bg-surface-raised" />
                  </div>
                </div>
                {status === "connecting" && (
                  <div className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-warning border-2 border-white animate-pulse" />
                )}
              </div>

              <div className="space-y-1">
                <p className="text-sm font-medium text-text-secondary">
                  {status === "connecting"
                    ? "Starting browser session..."
                    : "Browser preview"}
                </p>
                <p className="text-xs text-text-muted leading-relaxed">
                  {status === "connecting"
                    ? "Connecting to Browserbase..."
                    : "Enter a task and hit Run to watch the agent work in real time."}
                </p>
              </div>

              {status === "connecting" && (
                <div className="flex gap-1.5">
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className="h-1.5 w-1.5 rounded-full bg-accent"
                      style={{
                        animation: "pulse 1.4s ease-in-out infinite",
                        animationDelay: `${i * 0.16}s`,
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
            {!iframeLoaded && (
              <div className="absolute inset-0 session-dot-grid flex items-center justify-center">
                <div className="flex gap-1.5">
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className="h-1.5 w-1.5 rounded-full bg-accent"
                      style={{
                        animation: "pulse 1.4s ease-in-out infinite",
                        animationDelay: `${i * 0.16}s`,
                      }}
                    />
                  ))}
                </div>
              </div>
            )}
            <iframe
              src={activeUrl || liveViewUrl!}
              className="absolute inset-0 w-full h-full"
              style={{ pointerEvents: "none" }}
              sandbox="allow-same-origin allow-scripts allow-forms"
              loading="eager"
              onLoad={() => setIframeLoaded(true)}
              title={`Browserbase Session - Tab ${activeTab + 1}`}
            />
          </>
        )}
      </div>
    </div>
  );
}
