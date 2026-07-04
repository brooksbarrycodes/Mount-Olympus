import { kalshiAuthHeaders, kalshiApiPath } from "./auth.ts";

export interface KalshiEventMeta {
  startTime: string;
  isLive: boolean;
}

let cachedEventMeta = new Map<string, KalshiEventMeta>();
let cacheFetchedAt = 0;
const CACHE_TTL_MS = 60_000;

/** Load event start times keyed by event_ticker (cached per scan minute). */
export async function getKalshiEventMetaMap(): Promise<Map<string, KalshiEventMeta>> {
  if (Date.now() - cacheFetchedAt < CACHE_TTL_MS && cachedEventMeta.size > 0) {
    return cachedEventMeta;
  }

  const map = new Map<string, KalshiEventMeta>();
  try {
    let cursor: string | undefined;
    for (let page = 0; page < 5; page++) {
      const qs = new URLSearchParams({ limit: "200", status: "open" });
      if (cursor) qs.set("cursor", cursor);
      const path = `/events?${qs.toString()}`;
      const res = await fetch(kalshiApiPath(path), { headers: kalshiAuthHeaders("GET", path) });
      if (!res.ok) break;
      const data = (await res.json()) as {
        events?: Array<{
          event_ticker?: string;
          strike_date?: string;
          start_time?: string;
          close_time?: string;
          status?: string;
        }>;
        cursor?: string;
      };
      for (const ev of data.events ?? []) {
        const ticker = ev.event_ticker;
        if (!ticker) continue;
        const startRaw = ev.start_time ?? ev.strike_date ?? ev.close_time;
        if (!startRaw) continue;
        const startMs = new Date(startRaw).getTime();
        const closeMs = ev.close_time ? new Date(ev.close_time).getTime() : Infinity;
        const now = Date.now();
        map.set(ticker, {
          startTime: startRaw,
          isLive: now >= startMs && now < closeMs,
        });
      }
      cursor = data.cursor;
      if (!cursor) break;
    }
  } catch {
    /* fall back to market-level timing */
  }

  cachedEventMeta = map;
  cacheFetchedAt = Date.now();
  return map;
}
