import type { MarketKind, NormalizedMarket } from "../../models/normalizedMarket.ts";

interface PxSelection {
  name?: string;
  display_name?: string;
  price?: number;
  adjusted_price?: number;
  odds?: number;
  quantity?: number;
  stake?: number;
  line_id?: string;
  strike_id?: string;
}

interface PxMarket {
  id?: number;
  name?: string;
  type?: string;
  status?: string;
  selections?: PxSelection[] | PxSelection[][];
  total_quantity?: number;
}

interface PxSportEvent {
  event_id?: number;
  name?: string;
  scheduled?: string;
  tournament_id?: number;
  tournament_name?: string;
  status?: string;
  live?: boolean;
  in_play?: boolean;
  is_live?: boolean;
}

const OPEN_STATUSES = new Set(["active", "open", "listed", ""]);
const LIVE_EVENT_STATUSES = new Set(["live", "in_play", "inplay", "started", "running"]);

/** ProphetX price is American odds; convert to implied probability. */
export function americanToProb(odds: number): number {
  if (odds === 0) return 0;
  if (odds < 0) return -odds / (-odds + 100);
  return 100 / (odds + 100);
}

function isOpenStatus(status: string | undefined): boolean {
  if (!status) return true;
  return OPEN_STATUSES.has(status.toLowerCase());
}

/** Skip inning/quarter/half variants, parlays, and non-binary books. */
function isUnsafeBinaryVariant(market: PxMarket, flatCount: number): boolean {
  if (flatCount !== 2) return true;
  const label = `${market.name ?? ""} ${market.type ?? ""}`.toLowerCase();
  if (/inning|quarter|half|1st|2nd|3rd|4th|5th|period|parlay|combo|alt\s*line/.test(label)) {
    return true;
  }
  return false;
}

export function inferProphetxMarketKind(market: PxMarket): {
  marketKind: MarketKind;
  line?: number;
  outcomeLabel?: string;
  resolutionText: string;
} {
  const type = (market.type ?? "").toLowerCase();
  const name = (market.name ?? "").toLowerCase();
  const text = `${type} ${name}`.trim();

  const totalMatch = text.match(/(?:total|over_under|ou|o\/u)[^\d]*(\d+\.?\d*)/) ?? name.match(/(\d+\.?\d*)/);
  if (type.includes("total") || type.includes("over") || name.includes("total") || name.includes("o/u")) {
    const line = totalMatch ? Number.parseFloat(totalMatch[1]) : undefined;
    if (line != null && Number.isFinite(line)) {
      const label = `total ${line}`;
      return { marketKind: "total", line, outcomeLabel: label, resolutionText: label };
    }
    return { marketKind: "total", resolutionText: name || type || "total" };
  }

  const spreadMatch = text.match(/(?:spread|handicap)[^\d-]*(-?\d+\.?\d*)/) ?? name.match(/(-?\d+\.?\d*)/);
  if (type.includes("spread") || type.includes("handicap") || name.includes("spread")) {
    const line = spreadMatch ? Number.parseFloat(spreadMatch[1]) : undefined;
    if (line != null && Number.isFinite(line)) {
      const label = `spread ${line}`;
      return { marketKind: "spread", line, outcomeLabel: label, resolutionText: label };
    }
    return { marketKind: "spread", resolutionText: name || type || "spread" };
  }

  if (
    type.includes("moneyline") ||
    type.includes("match_winner") ||
    type.includes("ml") ||
    name.includes("moneyline") ||
    name === "moneyline"
  ) {
    return { marketKind: "moneyline", resolutionText: name || type || "moneyline" };
  }

  if (type.includes("prop") || type.includes("player") || type.includes("team_total")) {
    return { marketKind: "prop", resolutionText: name || type || "prop" };
  }

  return { marketKind: "other", resolutionText: name || type || "binary" };
}

export function isProphetxEventLive(event: PxSportEvent): boolean {
  if (event.live === true || event.in_play === true || event.is_live === true) return true;
  const status = (event.status ?? "").toLowerCase();
  if (LIVE_EVENT_STATUSES.has(status)) return true;
  if (event.scheduled) return new Date(event.scheduled).getTime() <= Date.now();
  return false;
}

/** Take the primary (best) price level per side from v2 order-book selections. */
export function flattenPxSelections(selections: PxMarket["selections"]): PxSelection[] {
  if (!selections?.length) return [];
  const first = selections[0];
  if (Array.isArray(first)) {
    return (selections as PxSelection[][])
      .map((side) => (Array.isArray(side) ? side[0] : side))
      .filter((s): s is PxSelection => s != null);
  }
  return selections as PxSelection[];
}

function selectionOdds(sel: PxSelection): number {
  return sel.adjusted_price ?? sel.price ?? sel.odds ?? 0;
}

function buildNormalizedMarket(
  market: PxMarket,
  event: PxSportEvent,
  sport: string,
  flat: PxSelection[],
  kindInfo: ReturnType<typeof inferProphetxMarketKind>,
): NormalizedMarket | null {
  const [yesSel, noSel] = flat;
  const yesOdds = selectionOdds(yesSel);
  const noOdds = selectionOdds(noSel);
  const yesAsk = americanToProb(yesOdds);
  const noAsk = americanToProb(noOdds);
  if (yesAsk <= 0 || noAsk <= 0) return null;

  const marketId = String(market.id ?? yesSel.line_id ?? yesSel.strike_id ?? event.event_id);
  const eventName = event.name ?? market.name ?? marketId;
  const depth = Math.min(
    yesSel.stake ?? yesSel.quantity ?? 0,
    noSel.stake ?? noSel.quantity ?? 0,
    market.total_quantity ?? 0,
  );
  const strikeId = noSel.line_id ?? noSel.strike_id ?? yesSel.line_id ?? yesSel.strike_id;
  const resolutionText =
    kindInfo.marketKind === "moneyline" ? eventName : kindInfo.resolutionText;

  return {
    venue: "prophetx",
    dataSource: "live" as const,
    marketId: `PX-${marketId}`,
    eventId: String(event.event_id ?? marketId),
    eventName,
    sport,
    league: (event.tournament_name ?? sport).toUpperCase(),
    marketType: "binary",
    marketKind: kindInfo.marketKind,
    line: kindInfo.line,
    outcomeLabel: kindInfo.outcomeLabel,
    venueMeta: {
      strikeId,
      yesAmericanOdds: yesOdds,
      noAmericanOdds: noOdds,
    },
    yesAsk,
    yesBid: Math.max(0, yesAsk - 0.01),
    noAsk,
    noBid: Math.max(0, noAsk - 0.01),
    yesAskDepth: depth > 0 ? depth : 0,
    noAskDepth: depth > 0 ? depth : 0,
    startTime: event.scheduled ?? new Date().toISOString(),
    isLive: isProphetxEventLive(event),
    resolutionText,
    overtimeIncluded: /overtime|ot/i.test(`${eventName} ${market.name ?? ""}`),
    fetchedAt: new Date().toISOString(),
  };
}

/** Map any open binary market with exactly two flattened selections. */
export function mapProphetxBinaryMarket(
  market: PxMarket,
  event: PxSportEvent,
  sport: string,
): NormalizedMarket | null {
  if (!isOpenStatus(market.status)) return null;

  const flat = flattenPxSelections(market.selections);
  if (isUnsafeBinaryVariant(market, flat.length)) return null;

  const kindInfo = inferProphetxMarketKind(market);
  return buildNormalizedMarket(market, event, sport, flat, kindInfo);
}

/** Moneyline is a subset of generic binary mapping (kept for tests and explicit call sites). */
export function mapProphetxMoneyline(
  market: PxMarket,
  event: PxSportEvent,
  sport: string,
): NormalizedMarket | null {
  const mapped = mapProphetxBinaryMarket(market, event, sport);
  if (!mapped || mapped.marketKind !== "moneyline") return null;
  return mapped;
}

export function inferSportFromTournament(name: string): string {
  const n = name.toLowerCase();
  if (n.includes("nba") || n.includes("basketball")) return "basketball";
  if (n.includes("mlb") || n.includes("baseball")) return "baseball";
  if (n.includes("nfl") || n.includes("football")) return "football";
  if (n.includes("nhl") || n.includes("hockey")) return "hockey";
  return "other";
}

/** Prefer major US leagues when filtering tournaments from get_tournaments. */
export function isMajorUsSportTournament(name: string): boolean {
  const n = name.toLowerCase();
  return (
    n.includes("mlb") ||
    n.includes("nba") ||
    n.includes("nfl") ||
    n.includes("nhl") ||
    n.includes("major league") ||
    n.includes("national basketball") ||
    n.includes("national football") ||
    n.includes("national hockey")
  );
}
