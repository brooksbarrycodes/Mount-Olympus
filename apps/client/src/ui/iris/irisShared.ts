/** Shared bits for the Iris board: the stage rainbow, labels, and tiny formatters. */
import type React from "react";

/** Pipeline stages in funnel order — tinted along the spectrum (Iris's rainbow bridge). */
export const IRIS_STAGES = [
  "discovered",
  "draft_pending",
  "approved",
  "cold_sent",
  "replied",
  "awaiting_brooks",
  "iris_replied",
  "researching",
  "prompting",
  "building",
  "preview_sent",
  "revising",
  "ready_to_close",
  "closed_won",
  "closed_lost",
  "disqualified",
] as const;

/** Red (discovered) → violet (closed_won); lost/disqualified fade to dusk. */
const STAGE_COLORS: Record<string, string> = {
  discovered: "#ff6b6b",
  draft_pending: "#ff8f5e",
  approved: "#ffb347",
  cold_sent: "#f5d55e",
  replied: "#d9e05c",
  awaiting_brooks: "#a8d968",
  iris_replied: "#6bd47f",
  researching: "#5ecfa4",
  prompting: "#5bc8c8",
  building: "#5bb3e8",
  preview_sent: "#5b8fe8",
  revising: "#7b7bf0",
  ready_to_close: "#9b6ff5",
  closed_won: "#b48cff",
  closed_lost: "#6e6683",
  disqualified: "#55506b",
};

const STAGE_LABELS: Record<string, string> = {
  discovered: "Found",
  draft_pending: "Drafted",
  approved: "Approved",
  cold_sent: "Sent",
  replied: "Replied",
  awaiting_brooks: "On you",
  iris_replied: "Iris replied",
  researching: "Research",
  prompting: "Prompting",
  building: "Building",
  preview_sent: "Preview",
  revising: "Revising",
  ready_to_close: "Closing",
  closed_won: "Won",
  closed_lost: "Lost",
  disqualified: "DQ",
};

export function stageColor(stage: string): string {
  return STAGE_COLORS[stage] ?? "#8f89a6";
}

export function stageLabel(stage: string): string {
  return STAGE_LABELS[stage] ?? stage;
}

/** Inline style for a stage-tinted badge/chip (border+text in the stage color). */
export function stageTint(stage: string): React.CSSProperties {
  const c = stageColor(stage);
  return { color: c, borderColor: c, background: `${c}1f` };
}

/** Gmail-ish relative time: 4m, 3h, 2d, else M/D. */
export function timeAgo(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const m = Math.floor(ms / 60_000);
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d`;
  const t = new Date(iso);
  return `${t.getMonth() + 1}/${t.getDate()}`;
}
