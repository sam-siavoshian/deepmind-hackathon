export interface LivePage {
  debuggerFullscreenUrl: string;
  debuggerUrl: string;
}

export interface SessionCreatedEvent {
  type: "session_created";
  sessionId: string;
  liveViewUrl: string;
  pages: LivePage[];
  timestamp: number;
}

export interface TabsUpdatedEvent {
  type: "tabs_updated";
  pages: LivePage[];
  timestamp: number;
}

export interface AgentStartedEvent {
  type: "agent_started";
  timestamp: number;
}

export interface StepProgressEvent {
  type: "step_progress";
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

export interface ChunkEvent {
  type: "chunk";
  text: string;
  timestamp: number;
}

export interface AgentCompletedEvent {
  type: "agent_completed";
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

export interface AgentErrorEvent {
  type: "agent_error";
  error: string;
  stepIndex?: number;
  timestamp: number;
}

export type SSEEvent =
  | SessionCreatedEvent
  | AgentStartedEvent
  | StepProgressEvent
  | ChunkEvent
  | AgentCompletedEvent
  | AgentErrorEvent
  | TabsUpdatedEvent;

export interface RunAgentRequest {
  task: string;
  model: string;
  maxSteps?: number;
}

export interface AgentStep {
  index: number;
  type: string;
  reasoning?: string;
  action?: string;
  pageUrl?: string;
  taskCompleted?: boolean;
  stepDurationMs: number;
  totalElapsedMs: number;
  timestamp: number;
}

export interface AgentRunState {
  status: "idle" | "connecting" | "running" | "completed" | "error";
  sessionId: string | null;
  liveViewUrl: string | null;
  pages: LivePage[];
  steps: AgentStep[];
  currentStepIndex: number;
  error: string | null;
  result: {
    success: boolean;
    message: string;
  } | null;
  timing: {
    totalWallClockMs: number;
    inferenceTimeMs: number;
  } | null;
  usage: {
    inputTokens: number;
    outputTokens: number;
    reasoningTokens: number;
    cachedInputTokens: number;
  } | null;
  startedAt: number | null;
}

// --- Observer / Suggestion Types ---

export interface Suggestion {
  id: string;
  timestamp: number;
  elapsedMs: number;
  suggestion: string;
  how: string;
  when: string;
  category: "speed" | "accuracy";
}

export interface RunSuggestions {
  runId: string;
  task: string;
  model: string;
  suggestions: Suggestion[];
  createdAt: string;
}

export interface ObserverState {
  status: "idle" | "starting" | "observing" | "stopped" | "error";
  suggestions: Suggestion[];
  error: string | null;
  runId: string | null;
}
