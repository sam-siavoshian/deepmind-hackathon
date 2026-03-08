export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.round((ms % 60000) / 1000);
  return `${minutes}m ${seconds}s`;
}

export function formatTokenCount(n: number): string {
  if (n < 1000) return String(n);
  if (n < 1000000) return `${(n / 1000).toFixed(1)}k`;
  return `${(n / 1000000).toFixed(2)}M`;
}

export function formatStepType(type: string): string {
  const labels: Record<string, string> = {
    act: "Action",
    extract: "Extract",
    observe: "Observe",
    navigate: "Navigate",
    goto: "Navigate",
    click: "Click",
    type: "Type",
    scroll: "Scroll",
    screenshot: "Screenshot",
    ariaTree: "Scan Page",
    fillForm: "Fill Form",
    keys: "Keyboard",
    navback: "Back",
    think: "Thinking",
    wait: "Wait",
    search: "Search",
    close: "Complete",
  };
  return labels[type] || type.charAt(0).toUpperCase() + type.slice(1);
}

export function stepTypeColor(type: string): string {
  // Interaction: direct browser manipulation
  if (["click", "type", "fillForm", "keys", "scroll"].includes(type)) {
    return "bg-accent/10 text-accent";
  }
  // Navigation: page movement
  if (["navigate", "goto", "navback", "search"].includes(type)) {
    return "bg-foreground/5 text-text-secondary";
  }
  // Perception: information gathering
  if (["observe", "ariaTree", "screenshot", "extract"].includes(type)) {
    return "bg-success/10 text-success";
  }
  // Cognition: internal processing (default fallback)
  return "bg-text-muted/10 text-text-muted";
}
