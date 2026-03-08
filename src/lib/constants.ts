export const SUPPORTED_MODELS = [
  {
    id: "google/gemini-3.1-flash-lite-preview",
    label: "Gemini 3.1 Flash Lite",
    default: true,
  },
  {
    id: "google/gemini-3.1-pro-preview",
    label: "Gemini 3.1 Pro",
    default: false,
  },
  {
    id: "google/gemini-2.5-flash",
    label: "Gemini 2.5 Flash",
    default: false,
  },
  {
    id: "google/gemini-3-flash-preview",
    label: "Gemini 3 Flash",
    default: false,
  },
  {
    id: "google/gemini-3-pro-preview",
    label: "Gemini 3 Pro",
    default: false,
  },
] as const;

export const DEFAULT_MODEL = "google/gemini-3.1-flash-lite-preview";
export const DEFAULT_MAX_STEPS = 30;
export const MAX_TASK_LENGTH = 1000;
export const MIN_TASK_LENGTH = 3;
export const MAX_STEPS_LIMIT = 50;
export const MIN_STEPS_LIMIT = 1;
