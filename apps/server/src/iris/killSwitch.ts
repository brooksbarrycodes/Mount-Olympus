import { kvGet, kvSet } from "../core/db.ts";
import { isKilled } from "../core/guardrails.ts";

const PAUSE_KEY = "iris_paused";

export function isIrisPaused(): boolean {
  return kvGet(PAUSE_KEY) === "on";
}

export function setIrisPaused(on: boolean): void {
  kvSet(PAUSE_KEY, on ? "on" : "off");
}

/** Global kill switch also halts all Iris sends/builds. */
export function irisBlocked(): boolean {
  return isIrisPaused() || isKilled();
}
