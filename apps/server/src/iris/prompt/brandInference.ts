import { getLlm } from "../../core/llm/index.ts";
import { llmIsLive } from "../../config.ts";
import type { BusinessResearchPack } from "../research/types.ts";

/** Inferred aesthetic/brand identity — doc §9. Drives a bespoke (not templated) site. */
export interface BrandBrief {
  vibeKeywords: string[];
  colorPalette: { primary: string; secondary: string; accent: string; rationale: string };
  typographyStyle: string;
  photographyDirection: string;
  voiceTone: string;
  layoutConcept: string;
  avoidList: string[];
  competitorDifferentiation: string;
}

function fallbackBrief(pack: BusinessResearchPack): BrandBrief {
  const cuisine = pack.identity.cuisine[0] ?? "restaurant";
  return {
    vibeKeywords: ["warm", "family-run", cuisine],
    colorPalette: {
      primary: "#7a2e2e",
      secondary: "#f4ecd6",
      accent: "#c8a24a",
      rationale: `Earthy, appetite-forward tones suited to a ${cuisine} spot.`,
    },
    typographyStyle: "warm serif headlines, clean sans body",
    photographyDirection: "Use the real listing photos full-bleed; avoid stock imagery.",
    voiceTone: "friendly, unpretentious, neighborhood-proud",
    layoutConcept: "hero photo → menu highlights → story → hours/contact",
    avoidList: ["generic stock food photos", "corporate blue", "lorem ipsum"],
    competitorDifferentiation: "Lean into the owner's personal, local character.",
  };
}

export async function inferBrand(pack: BusinessResearchPack): Promise<BrandBrief> {
  if (!llmIsLive()) return fallbackBrief(pack);

  const facts = JSON.stringify(
    {
      name: pack.identity.name,
      cuisine: pack.identity.cuisine,
      neighborhood: pack.identity.neighborhood,
      reviews: pack.reviews.map((r) => r.text).slice(0, 5),
      instagram: pack.social.instagramUrl,
    },
    null,
    2,
  );

  try {
    const res = await getLlm().complete({
      system: [
        "You are a brand designer. From a restaurant's real research data, infer a bespoke brand brief",
        "so its website feels unique — never a template. Base every choice on the facts given; do not invent",
        "menu items or reviews. Respond with JSON matching this shape exactly:",
        '{"vibeKeywords":[],"colorPalette":{"primary":"#hex","secondary":"#hex","accent":"#hex","rationale":""},',
        '"typographyStyle":"","photographyDirection":"","voiceTone":"","layoutConcept":"","avoidList":[],"competitorDifferentiation":""}',
      ].join("\n"),
      messages: [{ role: "user", content: `RESEARCH:\n${facts}\n\nProduce the BrandBrief JSON.` }],
      tier: "deep",
      meta: { agent: "iris" },
    });
    const match = res.text.match(/\{[\s\S]*\}/);
    if (!match) return fallbackBrief(pack);
    return JSON.parse(match[0]) as BrandBrief;
  } catch {
    return fallbackBrief(pack);
  }
}
