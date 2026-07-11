import { isVercelRuntime } from "../env.ts";
import { initIrisSchema, seedIrisBusiness } from "./storage/schema.ts";
import { irisBlocked } from "./killSwitch.ts";
import { drainApprovedSends } from "./outreach/approvalQueue.ts";
import { syncInbox } from "./inbox/sync.ts";

const TICK_MS = 5 * 60 * 1000;

let loopTimer: ReturnType<typeof setInterval> | null = null;
let lastTickAt: string | null = null;
let lastSendResult: { sent: number; skipped: string | null } | null = null;

export function getIrisLoopState(): {
  running: boolean;
  lastTickAt: string | null;
  lastSendResult: { sent: number; skipped: string | null } | null;
} {
  return { running: loopTimer != null, lastTickAt, lastSendResult };
}

async function tick(): Promise<void> {
  lastTickAt = new Date().toISOString();
  // Inbox poll runs regardless of pause (reading is safe; only sends are gated).
  await syncInbox().catch((err) => console.warn("Iris inbox sync failed:", err));
  if (irisBlocked()) return;
  lastSendResult = await drainApprovedSends();
}

export function startIrisLoop(): void {
  initIrisSchema();
  seedIrisBusiness();
  if (isVercelRuntime() || loopTimer) return;
  loopTimer = setInterval(() => {
    void tick().catch((err) => console.warn("Iris tick failed:", err));
  }, TICK_MS);
  loopTimer.unref();
}

export function stopIrisLoop(): void {
  if (loopTimer) clearInterval(loopTimer);
  loopTimer = null;
}
