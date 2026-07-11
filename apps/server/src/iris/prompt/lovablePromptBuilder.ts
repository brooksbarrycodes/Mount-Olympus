import type { BusinessResearchPack } from "../research/types.ts";
import type { BrandBrief } from "./brandInference.ts";

/**
 * Assemble the bespoke Lovable mega-prompt (doc §9, 8 sections) from the
 * research pack + brand brief. Only facts from the pack appear here — the
 * fact-check pass below rejects anything that isn't grounded.
 */
export function buildLovablePrompt(pack: BusinessResearchPack, brief: BrandBrief): string {
  const id = pack.identity;
  const menu = pack.menu.items.length
    ? pack.menu.items.map((m) => `- ${m.name}${m.price ? ` (${m.price})` : ""}${m.description ? ` — ${m.description}` : ""}`).join("\n")
    : "(No menu items were found — do NOT invent dishes. Use a 'Menu coming soon' or omit the menu section.)";
  const reviews = pack.reviews.length
    ? pack.reviews.map((r) => `- "${r.text}" — ${r.author ?? "guest"} (${r.source})`).join("\n")
    : "(No reviews found — omit the testimonials section rather than fabricating.)";
  const photos = pack.photos.length
    ? pack.photos.map((p, i) => `${i + 1}. ${p.url} (${p.source})`).join("\n")
    : "(No photos found — use a clean text-forward design; do NOT use generic stock food imagery.)";

  return [
    `# Website build brief — ${id.name}`,
    "",
    "## 1. Project overview",
    `Build a mobile-first marketing website for ${id.name}, a single-location restaurant${id.neighborhood ? ` in ${id.neighborhood}` : ""}. Goal: a warm, credible web presence they currently lack.`,
    "",
    "## 2. Brand brief",
    `Vibe: ${brief.vibeKeywords.join(", ")}.`,
    `Palette: primary ${brief.colorPalette.primary}, secondary ${brief.colorPalette.secondary}, accent ${brief.colorPalette.accent}. ${brief.colorPalette.rationale}`,
    `Typography: ${brief.typographyStyle}.`,
    `Voice/tone: ${brief.voiceTone}.`,
    `Layout concept: ${brief.layoutConcept}.`,
    `Differentiation: ${brief.competitorDifferentiation}`,
    "",
    "## 3. Factual content (verbatim — do not alter)",
    `Name: ${id.name}`,
    id.address ? `Address: ${id.address}` : "Address: (not provided)",
    id.phone ? `Phone: ${id.phone}` : "Phone: (not provided)",
    pack.hours.length ? `Hours: ${pack.hours.map((h) => h.value).join(" | ")}` : "Hours: (not provided)",
    id.cuisine.length ? `Cuisine: ${id.cuisine.join(", ")}` : "",
    "",
    "## 4. Menu",
    menu,
    "",
    "## 5. Reviews / testimonials",
    reviews,
    "",
    "## 6. Photos",
    photos,
    brief.photographyDirection,
    "",
    "## 7. Pages & sections",
    "Home (hero, highlights), Menu, About/Story, Contact (map + hours + phone). Mobile-first, fast, accessible.",
    "",
    "## 8. Hard constraints",
    "- No lorem ipsum. No invented dishes, prices, or reviews.",
    `- Avoid: ${brief.avoidList.join(", ")}.`,
    "- If a fact is missing above, leave that section out — never fabricate.",
  ]
    .filter(Boolean)
    .join("\n");
}

export interface FactCheckResult {
  ok: boolean;
  violations: string[];
}

/**
 * Deterministic grounding check: every quoted review and menu item in the
 * prompt must exist in the research pack. Cheap guard before spending a build.
 */
export function factCheckPrompt(prompt: string, pack: BusinessResearchPack): FactCheckResult {
  const violations: string[] = [];

  // Quoted strings in the prompt should trace to a real review.
  const quotes = [...prompt.matchAll(/"([^"]{12,})"/g)].map((m) => m[1]);
  const reviewTexts = pack.reviews.map((r) => r.text);
  for (const q of quotes) {
    if (!reviewTexts.some((t) => t.includes(q))) {
      violations.push(`Quote not found in research reviews: "${q.slice(0, 40)}…"`);
    }
  }

  // Any menu bullet must match a real menu item name.
  const menuNames = new Set(pack.menu.items.map((m) => m.name.toLowerCase()));
  const menuSection = prompt.split("## 4. Menu")[1]?.split("## 5.")[0] ?? "";
  for (const line of menuSection.split("\n")) {
    const m = line.match(/^- ([^(—]+)/);
    if (!m) continue;
    const name = m[1].trim().toLowerCase();
    if (name && !menuNames.has(name)) {
      violations.push(`Menu item not in research pack: "${m[1].trim()}"`);
    }
  }

  return { ok: violations.length === 0, violations };
}
