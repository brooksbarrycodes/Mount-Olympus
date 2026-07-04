import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bundleCost, computeMaxSize, passesStrategyFilter } from "./pricing/bundleCalculator.ts";
import { config } from "../config.ts";
import { scoreMatch, normalizeEventKey } from "./matching/rules.ts";
import type { NormalizedMarket } from "./models/normalizedMarket.ts";
import { handleLegRisk } from "./execution/legRiskManager.ts";
import { dualBalanceGate } from "./pricing/capitalManager.ts";
import { inferKalshiMarketKind, mapKalshiMarket } from "./venues/kalshi/mapper.ts";
import {
  flattenPxSelections,
  inferProphetxMarketKind,
  mapProphetxBinaryMarket,
  mapProphetxMoneyline,
} from "./venues/prophetx/mapper.ts";

describe("bundleCalculator", () => {
  it("computes 49+49=98 bundle with 2c gross edge", () => {
    assert.equal(bundleCost(0.49, 0.49), 0.98);
    assert.ok(Math.abs(1 - bundleCost(0.49, 0.49) - 0.02) < 1e-9);
  });

  it("caps size by dual balance", () => {
    const size = computeMaxSize(500, 500, 50, 30, 0.49, 0.49);
    assert.ok(size <= Math.floor(30 / 0.49));
  });
});

describe("matching", () => {
  const base = (over: Partial<NormalizedMarket>): NormalizedMarket => ({
    venue: "kalshi",
    dataSource: "live",
    marketId: "A",
    eventId: "E",
    eventName: "NY Mets vs Phillies",
    sport: "baseball",
    league: "MLB",
    marketType: "binary",
    marketKind: "moneyline",
    yesAsk: 0.5,
    yesBid: 0.49,
    noAsk: 0.5,
    noBid: 0.49,
    yesAskDepth: 100,
    noAskDepth: 100,
    startTime: new Date(Date.now() + 3600000).toISOString(),
    isLive: false,
    resolutionText: "Mets win",
    overtimeIncluded: false,
    fetchedAt: new Date().toISOString(),
    ...over,
  });

  it("EXACT_MATCH for same event", () => {
    const k = base({ venue: "kalshi", eventName: "NY Mets to win vs Phillies" });
    const p = base({
      venue: "prophetx",
      marketId: "B",
      eventName: "NY Mets vs Phillies",
    });
    assert.equal(scoreMatch(k, p), "EXACT_MATCH");
  });

  it("blocks overtime mismatch via NOT_MATCH on events", () => {
    const k = base({ overtimeIncluded: true });
    const p = base({ venue: "prophetx", marketId: "B", overtimeIncluded: false });
    assert.equal(scoreMatch(k, p), "NOT_MATCH");
  });

  it("EXACT_MATCH for matched total line", () => {
    const start = new Date(Date.now() + 3600000).toISOString();
    const k = base({
      marketKind: "total",
      line: 45.5,
      outcomeLabel: "total 45.5",
      resolutionText: "total 45.5",
      eventName: "Chiefs vs Bills",
    });
    const p = base({
      venue: "prophetx",
      marketId: "B",
      marketKind: "total",
      line: 45.5,
      outcomeLabel: "total 45.5",
      resolutionText: "total 45.5",
      eventName: "Chiefs vs Bills",
      startTime: start,
    });
    assert.equal(scoreMatch(k, p), "EXACT_MATCH");
  });

  it("NOT_MATCH on total line mismatch", () => {
    const k = base({
      marketKind: "total",
      line: 45.5,
      resolutionText: "total 45.5",
      eventName: "Chiefs vs Bills",
    });
    const p = base({
      venue: "prophetx",
      marketId: "B",
      marketKind: "total",
      line: 47.5,
      resolutionText: "total 47.5",
      eventName: "Chiefs vs Bills",
    });
    assert.equal(scoreMatch(k, p), "NOT_MATCH");
  });

  it("NOT_MATCH when market kinds differ", () => {
    const k = base({ marketKind: "moneyline" });
    const p = base({ venue: "prophetx", marketId: "B", marketKind: "total", line: 45.5 });
    assert.equal(scoreMatch(k, p), "NOT_MATCH");
  });

  it("normalizes event keys", () => {
    assert.ok(normalizeEventKey("NY Mets to win vs Phillies").includes("mets"));
  });
});

describe("strategy filter", () => {
  it("combined allows live-tagged opps when strategy is combined", () => {
    const prev = config.tyche.strategy;
    (config.tyche as { strategy: typeof prev }).strategy = "combined";
    assert.equal(passesStrategyFilter("live"), true);
    assert.equal(passesStrategyFilter("static"), true);
    (config.tyche as { strategy: typeof prev }).strategy = prev;
  });
});

describe("risk", () => {
  it("dual balance gate requires both venues", () => {
    const ok = dualBalanceGate(
      {
        kalshi: { venue: "kalshi", availableUsd: 50, deployedUsd: 0, totalUsd: 50, fetchedAt: "" },
        prophetx: { venue: "prophetx", availableUsd: 30, deployedUsd: 0, totalUsd: 30, fetchedAt: "" },
        freeUsd: 80,
        deployedUsd: 0,
      },
      30,
    );
    assert.equal(ok, true);
    const bad = dualBalanceGate(
      {
        kalshi: { venue: "kalshi", availableUsd: 50, deployedUsd: 0, totalUsd: 50, fetchedAt: "" },
        prophetx: { venue: "prophetx", availableUsd: 20, deployedUsd: 0, totalUsd: 20, fetchedAt: "" },
        freeUsd: 70,
        deployedUsd: 0,
      },
      30,
    );
    assert.equal(bad, false);
  });
});

describe("kalshiMapper", () => {
  it("maps yes_ask_dollars fields from list API", () => {
    const m = mapKalshiMarket({
      ticker: "TEST-TICKER",
      event_ticker: "TEST-EVENT",
      title: "Yankees win",
      category: "MLB",
      yes_ask_dollars: "0.4900",
      no_ask_dollars: "0.5100",
      yes_bid_dollars: "0.4800",
      no_bid_dollars: "0.5000",
      volume_fp: "100.00",
    });
    assert.ok(m);
    assert.equal(m!.yesAsk, 0.49);
    assert.equal(m!.noAsk, 0.51);
    assert.equal(m!.marketId, "TEST-TICKER");
    assert.equal(m!.marketKind, "moneyline");
  });

  it("parses O/U titles", () => {
    const info = inferKalshiMarketKind("Over 45.5 points scored");
    assert.equal(info.marketKind, "total");
    assert.equal(info.line, 45.5);
  });

  it("falls back to legacy cent fields", () => {
    const m = mapKalshiMarket({
      ticker: "LEGACY",
      yes_ask: 49,
      no_ask: 51,
    });
    assert.ok(m);
    assert.equal(m!.yesAsk, 0.49);
    assert.equal(m!.noAsk, 0.51);
  });

  it("rejects zero asks", () => {
    assert.equal(mapKalshiMarket({ ticker: "X", yes_ask_dollars: "0.0000", no_ask_dollars: "0.5100" }), null);
  });

  it("uses event metadata for isLive", () => {
    const start = new Date(Date.now() - 60_000).toISOString();
    const close = new Date(Date.now() + 3_600_000).toISOString();
    const m = mapKalshiMarket(
      {
        ticker: "LIVE-1",
        event_ticker: "EVT",
        title: "Team A wins",
        yes_ask_dollars: "0.50",
        no_ask_dollars: "0.50",
        open_time: start,
        close_time: close,
        status: "open",
      },
      new Map([["EVT", { startTime: start, isLive: true }]]),
    );
    assert.ok(m);
    assert.equal(m!.isLive, true);
    assert.equal(m!.startTime, start);
  });
});

describe("prophetxMapper", () => {
  it("flattens nested selections", () => {
    const flat = flattenPxSelections([
      [{ price: -110, line_id: "a" }],
      [{ price: 100, line_id: "b" }],
    ]);
    assert.equal(flat.length, 2);
  });

  it("maps moneyline with nested selections and odds field", () => {
    const m = mapProphetxMoneyline(
      {
        id: 42,
        type: "moneyline",
        name: "Moneyline",
        status: "active",
        selections: [
          [{ odds: -110, line_id: "yes-strike" }],
          [{ odds: 100, line_id: "no-strike" }],
        ],
      },
      { event_id: 999, name: "Yankees vs Red Sox", tournament_name: "MLB" },
      "baseball",
    );
    assert.ok(m);
    assert.equal(m!.marketId, "PX-42");
    assert.equal(m!.marketKind, "moneyline");
    assert.ok(m!.yesAsk > 0 && m!.noAsk > 0);
  });

  it("maps total markets via generic binary mapper", () => {
    const kind = inferProphetxMarketKind({ type: "total", name: "Total 45.5" });
    assert.equal(kind.marketKind, "total");
    assert.equal(kind.line, 45.5);

    const m = mapProphetxBinaryMarket(
      {
        id: 77,
        type: "total",
        name: "Total 45.5",
        status: "active",
        selections: [
          [{ odds: -110, line_id: "over" }],
          [{ odds: -110, line_id: "under" }],
        ],
      },
      { event_id: 100, name: "Chiefs vs Bills", tournament_name: "NFL", status: "live" },
      "football",
    );
    assert.ok(m);
    assert.equal(m!.marketKind, "total");
    assert.equal(m!.line, 45.5);
    assert.equal(m!.isLive, true);
  });

  it("skips inning variants", () => {
    const m = mapProphetxBinaryMarket(
      {
        id: 1,
        type: "moneyline",
        name: "1st Inning Moneyline",
        status: "active",
        selections: [
          [{ odds: -110 }],
          [{ odds: 100 }],
        ],
      },
      { event_id: 1, name: "A vs B" },
      "baseball",
    );
    assert.equal(m, null);
  });
});

describe("legRiskManager", () => {
  it("marks failed on single-leg fill", () => {
    const legs = [
      {
        venue: "kalshi" as const,
        marketId: "A",
        side: "yes" as const,
        price: 0.49,
        quantity: 10,
        orderId: "1",
        status: "filled" as const,
        filledQty: 10,
        feeUsd: 0.05,
      },
      {
        venue: "prophetx" as const,
        marketId: "B",
        side: "no" as const,
        price: 0.49,
        quantity: 10,
        orderId: "2",
        status: "failed" as const,
        filledQty: 0,
        feeUsd: 0,
      },
    ];
    const out = handleLegRisk(legs, 0.2);
    assert.equal(out.success, false);
    assert.match(out.failureReason ?? "", /leg risk/i);
  });
});
