export type VenueId = "kalshi" | "prophetx";
export type BookDataSource = "live" | "mock" | "error";
export type MarketKind = "moneyline" | "total" | "spread" | "prop" | "other";

export interface OrderBookLevel {
  price: number;
  size: number;
}

export interface VenueMeta {
  /** Kalshi market ticker */
  ticker?: string;
  /** ProphetX strike / line id for order placement */
  strikeId?: string;
  /** ProphetX American odds for the selected side */
  americanOdds?: number;
  yesAmericanOdds?: number;
  noAmericanOdds?: number;
}

export interface NormalizedMarket {
  venue: VenueId;
  marketId: string;
  dataSource: BookDataSource;
  venueMeta?: VenueMeta;
  eventId: string;
  eventName: string;
  sport: string;
  league: string;
  marketType: "binary";
  marketKind: MarketKind;
  /** Spread/total line when applicable (e.g. 45.5, -3.5). */
  line?: number;
  /** Normalized proposition label for matching (e.g. "total 45.5"). */
  outcomeLabel?: string;
  yesAsk: number;
  yesBid: number;
  noAsk: number;
  noBid: number;
  yesAskDepth: number;
  noAskDepth: number;
  startTime: string;
  isLive: boolean;
  resolutionText: string;
  overtimeIncluded: boolean;
  fetchedAt: string;
}

export function isMockMarket(m: NormalizedMarket): boolean {
  return m.dataSource === "mock" || m.marketId.startsWith("MOCK-") || m.marketId.startsWith("PX-MOCK");
}

export function isBinaryMarket(m: NormalizedMarket): boolean {
  return m.marketType === "binary";
}
