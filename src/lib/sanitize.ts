import {
  SUPPORTED_MODELS,
  MAX_TASK_LENGTH,
  MIN_TASK_LENGTH,
  MAX_STEPS_LIMIT,
  MIN_STEPS_LIMIT,
  DEFAULT_MAX_STEPS,
} from "./constants";

export function sanitizeTask(raw: string): {
  valid: boolean;
  sanitized: string;
  error?: string;
} {
  if (!raw || typeof raw !== "string") {
    return { valid: false, sanitized: "", error: "Task is required" };
  }

  // Strip HTML tags
  const stripped = raw.replace(/<[^>]*>/g, "").trim();

  if (stripped.length < MIN_TASK_LENGTH) {
    return {
      valid: false,
      sanitized: stripped,
      error: `Task must be at least ${MIN_TASK_LENGTH} characters`,
    };
  }

  if (stripped.length > MAX_TASK_LENGTH) {
    return {
      valid: false,
      sanitized: stripped,
      error: `Task must be at most ${MAX_TASK_LENGTH} characters`,
    };
  }

  return { valid: true, sanitized: stripped };
}

export function validateModel(model: string): boolean {
  return SUPPORTED_MODELS.some((m) => m.id === model);
}

export function clampMaxSteps(steps: unknown): number {
  const n = Number(steps);
  if (isNaN(n)) return DEFAULT_MAX_STEPS;
  return Math.min(MAX_STEPS_LIMIT, Math.max(MIN_STEPS_LIMIT, Math.round(n)));
}
