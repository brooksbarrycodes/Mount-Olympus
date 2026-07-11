import { getLlm } from "../../core/llm/index.ts";
import { llmIsLive } from "../../config.ts";

export interface IntentResult {
  tier: "none" | "soft" | "strong";
  confidence: number;
  evidence: string;
}

const STRONG_RE =
  /\b(let'?s do it|how do i pay|send (me )?(an? )?invoice|ready to go live|sign (me )?up|where do i sign|sounds good,? let'?s|\$?200 (is|works|sounds) (fine|good|ok))\b/i;
const SOFT_RE =
  /\b(looks nice|looks good|maybe|what'?s included|can we talk|tell me more|send more info|interested|how does (it|this) work|what would it cost)\b/i;

/** Keyword fallback — always available, no tokens. */
function keywordClassify(text: string): IntentResult {
  if (STRONG_RE.test(text)) {
    return { tier: "strong", confidence: 0.6, evidence: text.match(STRONG_RE)?.[0] ?? "" };
  }
  if (SOFT_RE.test(text)) {
    return { tier: "soft", confidence: 0.5, evidence: text.match(SOFT_RE)?.[0] ?? "" };
  }
  return { tier: "none", confidence: 0.5, evidence: "" };
}

/** LLM classifier with keyword fallback. Runs on every inbound on tracked threads. */
export async function classifyIntent(bodyText: string): Promise<IntentResult> {
  const fallback = keywordClassify(bodyText);
  if (!llmIsLive()) return fallback;

  try {
    const res = await getLlm().complete({
      system: [
        "Classify a restaurant owner's reply to a complimentary-website offer for purchase intent.",
        '"strong" = ready to pay / go live / asking how to pay. "soft" = curious, positive, wants more info.',
        '"none" = neutral, negative, or unrelated.',
        'Respond with JSON only: {"tier": "none|soft|strong", "confidence": 0.0-1.0, "evidence": "short quote from the message"}',
      ].join("\n"),
      messages: [{ role: "user", content: bodyText.slice(0, 4000) }],
      tier: "fast",
      meta: { agent: "iris" },
    });
    const match = res.text.match(/\{[\s\S]*\}/);
    if (!match) return fallback;
    const parsed = JSON.parse(match[0]) as { tier?: string; confidence?: number; evidence?: string };
    if (parsed.tier !== "none" && parsed.tier !== "soft" && parsed.tier !== "strong") return fallback;
    return {
      tier: parsed.tier,
      confidence: Math.max(0, Math.min(1, Number(parsed.confidence ?? 0.5))),
      evidence: String(parsed.evidence ?? "").slice(0, 300),
    };
  } catch {
    return fallback;
  }
}
