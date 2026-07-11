import { config } from "../../config.ts";
import { gmailReady } from "../gmail/client.ts";
import { isIrisPaused } from "../killSwitch.ts";
import { loadExamples } from "../outreach/draftColdEmail.ts";
import { listLeads, listOpenEscalations, stageCounts } from "../storage/repositories.ts";

export interface IrisPipelineSummary {
  paused: boolean;
  gmailConnected: boolean;
  examplesLoaded: boolean;
  dailySendCap: number;
  funnel: Record<string, number>;
  repliesWaitingOnBrooks: number;
  strongIntentLeads: number;
  openEscalations: number;
}

/** Compact snapshot for Zeus / the board — "how's Iris doing?". */
export function getIrisPipelineSummary(): IrisPipelineSummary {
  const funnel = stageCounts();
  return {
    paused: isIrisPaused(),
    gmailConnected: gmailReady(),
    examplesLoaded: loadExamples() != null,
    dailySendCap: config.iris.dailySendCap,
    funnel,
    repliesWaitingOnBrooks: funnel.awaiting_brooks ?? 0,
    strongIntentLeads: listLeads({ limit: 500 }).filter((l) => l.intentTier === "strong").length,
    openEscalations: listOpenEscalations().length,
  };
}
