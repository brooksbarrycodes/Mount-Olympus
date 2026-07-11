import { getLlm } from "../../core/llm/index.ts";
import { llmIsLive } from "../../config.ts";
import { getResearchPack } from "../research/merge.ts";
import { factCheckPrompt, type FactCheckResult } from "./lovablePromptBuilder.ts";
import type { IrisLead } from "../storage/repositories.ts";

/**
 * PromptSmith, revision direction: an owner's informal "can you change X" must NOT
 * go to Lovable raw. This interprets their request against the research pack and the
 * original build prompt, and produces a precise, self-contained revision prompt to
 * paste into the existing Lovable project's chat. Never invents facts.
 */
export async function buildRevisionPrompt(
  lead: IrisLead,
  ownerRequest: string,
): Promise<{ prompt: string; factCheck: FactCheckResult }> {
  const pack = getResearchPack(lead);
  if (!pack) throw new Error("run research first");

  const original = lead.lovablePrompt
    ? `ORIGINAL BUILD PROMPT (the site was built from this):\n${lead.lovablePrompt}`
    : "ORIGINAL BUILD PROMPT: not on file — write the revision to be self-contained.";

  const facts = JSON.stringify(
    {
      name: pack.identity.name,
      cuisine: pack.identity.cuisine,
      neighborhood: pack.identity.neighborhood,
      hours: pack.hours.map((h) => h.value).slice(0, 3),
      menu: pack.menu.items.map((m) => m.name).slice(0, 40),
      reviews: pack.reviews.map((r) => r.text).slice(0, 5),
    },
    null,
    2,
  );

  const system = [
    "You are a prompt engineer for the Lovable website builder. A restaurant owner has replied",
    "asking for changes to their preview site. Turn their informal request into ONE precise,",
    "self-contained revision prompt to paste into the existing project's chat. Rules:",
    "- Address exactly what they asked for; be specific about sections, copy, and layout.",
    "- Ground every fact in the RESEARCH PACK. If they ask for content we don't have (a new dish,",
    "  new hours, new photos), do NOT invent it — insert a clearly-marked [PLACEHOLDER: …] and add",
    "  a final line 'NOTE FOR BROOKS:' listing what you need from him.",
    "- Reference the existing site rather than rebuilding from scratch.",
    "- Output the revision prompt as plain text only (no preamble, no JSON).",
  ].join("\n");

  if (!llmIsLive()) {
    // Deterministic fallback keeps the flow usable without a live LLM.
    const prompt = [
      `Revision request for ${pack.identity.name}'s site:`,
      "",
      ownerRequest.trim(),
      "",
      "Apply these changes to the existing site, keeping the current design and only using",
      "real business facts already on the site. Flag anything not provided as a placeholder.",
    ].join("\n");
    return { prompt, factCheck: factCheckPrompt(prompt, pack) };
  }

  const res = await getLlm().complete({
    system,
    messages: [
      {
        role: "user",
        content: `${original}\n\nRESEARCH PACK:\n${facts}\n\nOWNER'S REQUEST:\n${ownerRequest.trim()}\n\nWrite the revision prompt.`,
      },
    ],
    tier: "balanced",
    meta: { agent: "iris" },
  });

  const prompt = res.text.trim();
  return { prompt, factCheck: factCheckPrompt(prompt, pack) };
}
