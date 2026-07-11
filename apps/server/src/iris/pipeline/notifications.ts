import { createMission } from "../../missions/store.ts";
import { insertNotification } from "../storage/repositories.ts";

/** Notification catalog — doc Appendix A. High/critical types also land on the
 *  Missions HUD, the channel Brooks already watches. */
export type IrisNotificationType =
  | "new_reply"
  | "brooks_nudge_day_1"
  | "brooks_nudge_day_2"
  | "brooks_nudge_day_3"
  | "iris_auto_replied"
  | "soft_interest"
  | "strong_intent"
  | "preview_ready"
  | "preview_sent"
  | "build_failed"
  | "cost_cap_warning"
  | "iris_paused";

const HIGH_PRIORITY: Set<IrisNotificationType> = new Set([
  "new_reply",
  "iris_auto_replied",
  "strong_intent",
  "preview_ready",
  "build_failed",
  "cost_cap_warning",
]);

export function emitIrisNotification(
  type: IrisNotificationType,
  leadId: number | null,
  payload: Record<string, unknown> = {},
): void {
  insertNotification(type, leadId, payload);
  if (HIGH_PRIORITY.has(type)) {
    const business = payload.businessName ? ` — ${String(payload.businessName)}` : "";
    createMission({
      title: `Iris: ${type.replace(/_/g, " ")}${business}`,
      description: payload.summary ? String(payload.summary) : "See the Iris Command Board.",
      createdBy: "iris",
      priority: type === "strong_intent" ? 2 : 1,
    });
  }
}
