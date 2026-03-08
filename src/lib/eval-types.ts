import type { Suggestion, LivePage } from "./types";

// --- Agent Metrics ---

export interface AgentMetrics {
  success: boolean;
  message: string;
  wallClockMs: number;
  steps: number;
  inputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
}

// --- Evaluation Result ---

export interface EvalScore {
  total: number; // -100 to +100, positive = treatment better
  breakdown: {
    successBonus: number; // +50 if treatment succeeds and control fails, -50 if reverse
    speedDelta: number; // -25 to +25 based on % time improvement
    stepDelta: number; // -15 to +15 based on % step reduction
    tokenDelta: number; // -10 to +10 based on % token savings
  };
}

export interface EvalResult {
  controlMetrics: AgentMetrics;
  treatmentMetrics: AgentMetrics;
  verdict: "treatment_wins" | "control_wins" | "inconclusive";
  reasons: string[];
  score: EvalScore;
}

// --- Suggestion Item for Evaluation Queue ---

export interface EvalSuggestionItem {
  suggestionId: string;
  runId: string;
  task: string;
  model: string;
  suggestion: Suggestion;
  status: "pending" | "running" | "completed" | "error";
  result?: EvalResult;
}

// --- SSE Event Types ---

export type EvalVariant = "control" | "treatment";

export interface EvalSessionCreatedEvent {
  type: "eval_session_created";
  control: { sessionId: string; liveViewUrl: string; pages: LivePage[] };
  treatment: { sessionId: string; liveViewUrl: string; pages: LivePage[] };
  timestamp: number;
}

export interface EvalTabsUpdatedEvent {
  type: "eval_tabs_updated";
  variant: EvalVariant;
  pages: LivePage[];
  timestamp: number;
}

export interface EvalStepProgressEvent {
  type: "eval_step_progress";
  variant: EvalVariant;
  stepIndex: number;
  action: {
    type: string;
    reasoning?: string;
    action?: string;
    pageUrl?: string;
    taskCompleted?: boolean;
  };
  timing: {
    stepDurationMs: number;
    totalElapsedMs: number;
  };
  timestamp: number;
}

export interface EvalAgentCompletedEvent {
  type: "eval_agent_completed";
  variant: EvalVariant;
  success: boolean;
  message: string;
  totalActions: number;
  timing: {
    totalWallClockMs: number;
    inferenceTimeMs: number;
  };
  usage: {
    inputTokens: number;
    outputTokens: number;
    reasoningTokens: number;
    cachedInputTokens: number;
  };
  timestamp: number;
}

export interface EvalAgentErrorEvent {
  type: "eval_agent_error";
  variant: EvalVariant;
  error: string;
  stepIndex?: number;
  timestamp: number;
}

export interface EvalResultEvent {
  type: "eval_result";
  result: EvalResult;
  timestamp: number;
}

export type EvalSSEEvent =
  | EvalSessionCreatedEvent
  | EvalTabsUpdatedEvent
  | EvalStepProgressEvent
  | EvalAgentCompletedEvent
  | EvalAgentErrorEvent
  | EvalResultEvent;

// --- Evaluation Run State (client-side) ---

export interface VariantState {
  sessionId: string | null;
  liveViewUrl: string | null;
  pages: LivePage[];
  steps: import("./types").AgentStep[];
  status: "idle" | "running" | "completed" | "error";
  metrics: AgentMetrics | null;
  error: string | null;
}

export interface EvalRunState {
  status: "idle" | "connecting" | "running" | "completed" | "error";
  control: VariantState;
  treatment: VariantState;
  result: EvalResult | null;
  error: string | null;
  startedAt: number | null;
}

// --- Experience / Trained Agent Types ---

export interface RetrievedSuggestionInfo {
  id: string;
  task: string;
  suggestion: string;
  how: string;
  when: string;
  category: string;
  score: number;
  distance: number;
}

export interface ExperienceSuggestionsEvent {
  type: "experience_suggestions";
  suggestions: RetrievedSuggestionInfo[];
  timestamp: number;
}

export type ExperienceSSEEvent = EvalSSEEvent | ExperienceSuggestionsEvent;

export interface ExperienceRunState extends EvalRunState {
  retrievedSuggestions: RetrievedSuggestionInfo[];
}

// --- Verified Suggestion ---

export interface VerifiedSuggestion {
  id: string;
  suggestion: Suggestion;
  task: string;
  model: string;
  controlMetrics: AgentMetrics;
  treatmentMetrics: AgentMetrics;
  verdict: string;
  reasons: string[];
  score: EvalScore;
  verifiedAt: string;
}
