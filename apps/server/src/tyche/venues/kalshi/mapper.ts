import type { MarketKind, NormalizedMarket } from "../../models/normalizedMarket.ts";
import type { KalshiEventMeta } from "./events.ts";

interface KalshiMarketRow {
  ticker?: string;
  event_ticker?: string;
  title?: string;
  yes_ask?: number;
  yes_bid?: number;
  no_ask?: number;
  no_bid?: number;
  yes_ask_dollars?: string;
  yes_bid_dollars?: string;
  no_ask_dollars?: string;
  no_bid_dollars?: string;
  open_time?: string;
  close_time?: string;
  expected_expiration_time?: string;
  status?: string;
  category?: string;
  subtitle?: string;
  volume?: number;
  open_interest?: number;
  volume_fp?: string;
  open_interest_fp?: string;
}

export interface KalshiKindInfo {
  marketKind: MarketKind;
  line?: number;
  outcomeLabel?: string;
  resolutionText: string;
}

export function inferKalshiMarketKind(title: string, subtitle?: string): KalshiKindInfo {
  const text = `${title} ${subtitle ?? ""}`.trim();
  const lower = text.toLowerCase();

  const totalMatch =
    lower.match(/(?:over|under|o\/u|total)\s*(?:of\s*)?(\d+\.?\d*)/) ??
    lower.match(/(\d+\.?\d*)\s*(?:\+?\/-|-\s*)\s*(?:points?|pts|goals?|runs?)/);
  if (totalMatch) {
    const line = Number.parseFloat(totalMatch[1]);
    if (Number.isFinite(line)) {
      const label = `total ${line}`;
      return { marketKind: "total", line, outcomeLabel: label, resolutionText: label };
    }
  }

  const spreadMatch =
    lower.match(/(?:spread|wins by|win by)\s*(-?\d+\.?\d*)/) ??
    lower.match(/(-?\d+\.?\d*)\s*(?:point|pt)\s*spread/);
  if (spreadMatch) {
    const line = Number.parseFloat(spreadMatch[1]);
    if (Number.isFinite(line)) {
      const label = `spread ${line}`;
      return { marketKind: "spread", line, outcomeLabel: label, resolutionText: label };
    }
  }

  if (/\b(to win|will win|moneyline|ml\b|wins?\b)/.test(lower) && !/over|under|spread|total/.test(lower)) {
    return { marketKind: "moneyline", resolutionText: text };
  }

  if (/\b(yes|no|score|hit|record|make|get)\b/.test(lower)) {
    return { marketKind: "prop", resolutionText: text };
  }

  return { marketKind: "other", resolutionText: text };
}

function resolveTiming(
  row: KalshiMarketRow,
  eventMeta?: KalshiEventMeta,
): { startTime: string; isLive: boolean } {
  const closeRaw = row.close_time ?? row.expected_expiration_time;
  const closeMs = closeRaw ? new Date(closeRaw).getTime() : Infinity;
  const openMs = row.open_time ? new Date(row.open_time).getTime() : NaN;
  const now = Date.now();

  if (eventMeta) {
    return {
      startTime: eventMeta.startTime,
      isLive: eventMeta.isLive && now < closeMs,
    };
  }

  const startTime = row.open_time ?? closeRaw ?? new Date().toISOString();
  const startMs = Number.isFinite(openMs) ? openMs : new Date(startTime).getTime();
  const statusOpen = !row.status || row.status.toLowerCase() === "open" || row.status.toLowerCase() === "active";
  const isLive = statusOpen && now >= startMs && now < closeMs;

  return { startTime, isLive };
}

export function mapKalshiMarket(
  row: KalshiMarketRow,
  eventMetaByTicker?: Map<string, KalshiEventMeta>,
): NormalizedMarket | null {
  const marketId = row.ticker ?? "";
  if (!marketId) return null;
  const yesAsk = priceToProb(row.yes_ask_dollars, row.yes_ask);
  const noAsk = priceToProb(row.no_ask_dollars, row.no_ask);
  if (yesAsk <= 0 || noAsk <= 0) return null;

  const title = row.title ?? row.subtitle ?? marketId;
  const kindInfo = inferKalshiMarketKind(title, row.subtitle);
  const sport = inferSport(row.category ?? title);
  const eventMeta = row.event_ticker ? eventMetaByTicker?.get(row.event_ticker) : undefined;
  const { startTime, isLive } = resolveTiming(row, eventMeta);
  const depth = parseDepth(row);

  const yesBid = priceToProb(row.yes_bid_dollars, row.yes_bid) || yesAsk - 0.01;
  const noBid = priceToProb(row.no_bid_dollars, row.no_bid) || noAsk - 0.01;

  return {
    venue: "kalshi",
    dataSource: "live" as const,
    marketId,
    eventId: row.event_ticker ?? marketId,
    eventName: title,
    sport,
    league: sport.toUpperCase(),
    marketType: "binary",
    marketKind: kindInfo.marketKind,
    line: kindInfo.line,
    outcomeLabel: kindInfo.outcomeLabel,
    venueMeta: { ticker: marketId },
    yesAsk,
    yesBid,
    noAsk,
    noBid,
    yesAskDepth: depth > 0 ? depth : 0,
    noAskDepth: depth > 0 ? depth : 0,
    startTime,
    isLive,
    resolutionText: kindInfo.resolutionText,
    overtimeIncluded: /overtime|ot/i.test(title),
    fetchedAt: new Date().toISOString(),
  };
}

function priceToProb(dollars: string | undefined, cents: number | undefined): number {
  if (dollars != null && dollars !== "") {
    const n = Number.parseFloat(dollars);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return centsToProb(cents);
}

function centsToProb(v: number | undefined): number {
  if (v == null || !Number.isFinite(v)) return 0;
  if (v > 1) return v / 100;
  return v;
}

function parseDepth(row: KalshiMarketRow): number {
  if (row.volume_fp) {
    const n = Number.parseFloat(row.volume_fp);
    if (Number.isFinite(n) && n > 0) return n;
  }
  if (row.open_interest_fp) {
    const n = Number.parseFloat(row.open_interest_fp);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return row.volume ?? row.open_interest ?? 0;
}

function inferSport(category: string): string {
  const c = category.toLowerCase();
  if (c.includes("nba") || c.includes("basketball")) return "basketball";
  if (c.includes("mlb") || c.includes("baseball")) return "baseball";
  if (c.includes("nfl") || c.includes("football")) return "football";
  if (c.includes("nhl") || c.includes("hockey")) return "hockey";
  return "other";
}

export function filterBinary(markets: NormalizedMarket[]): NormalizedMarket[] {
  return markets.filter((m) => m.marketType === "binary");
}
