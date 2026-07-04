import type { NormalizedMarket } from "../models/normalizedMarket.ts";

const LINE_TOLERANCE = 0.01;

/** Block pairs with resolution rule mismatches (overtime, void, advance vs win). */
export function resolutionBlocks(k: NormalizedMarket, p: NormalizedMarket): string[] {
  const blocks: string[] = [];
  if (/advance|qualify/i.test(k.resolutionText) !== /advance|qualify/i.test(p.resolutionText)) {
    blocks.push("advance vs win rule mismatch");
  }
  if (/void|cancel/i.test(k.resolutionText) !== /void|cancel/i.test(p.resolutionText)) {
    blocks.push("void rule mismatch");
  }
  if (k.marketKind === "total" || k.marketKind === "spread") {
    if (!linesMatch(k, p)) blocks.push("line mismatch");
    if (k.overtimeIncluded !== p.overtimeIncluded) blocks.push("overtime rule mismatch for line market");
  }
  return blocks;
}

export function marketKindsAlign(a: NormalizedMarket, b: NormalizedMarket): boolean {
  if (a.marketKind === "other" || b.marketKind === "other") return false;
  return a.marketKind === b.marketKind;
}

export function linesMatch(a: NormalizedMarket, b: NormalizedMarket): boolean {
  if (a.line == null || b.line == null) return false;
  return Math.abs(a.line - b.line) <= LINE_TOLERANCE;
}

export function resolutionTextsMatch(a: NormalizedMarket, b: NormalizedMarket): boolean {
  const resA = a.resolutionText.toLowerCase().replace(/\s+/g, " ").trim();
  const resB = b.resolutionText.toLowerCase().replace(/\s+/g, " ").trim();
  return resA === resB || resA.includes(resB) || resB.includes(resA);
}
