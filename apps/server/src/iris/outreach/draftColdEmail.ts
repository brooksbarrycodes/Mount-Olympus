import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getLlm } from "../../core/llm/index.ts";
import { listDrafts, type IrisLead } from "../storage/repositories.ts";
import { buildPlaybook } from "../stats/outreachStats.ts";

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
/** Brooks pastes 2–3 example cold emails here (gitignored) — BLOCKER for real outreach. */
export const EXAMPLES_FILE = path.join(serverRoot, "secrets", "iris-examples.md");

export function loadExamples(): string | null {
  try {
    const text = fs.readFileSync(EXAMPLES_FILE, "utf8").trim();
    return text.length > 40 ? text : null;
  } catch {
    return null;
  }
}

export interface DraftFeatures {
  subjectStyle: string | null;
  openingType: string | null;
  tone: string | null;
  keywords: string[];
}

export interface ColdDraft {
  subject: string;
  body: string;
  features: DraftFeatures | null;
}

export async function draftColdEmail(lead: IrisLead): Promise<ColdDraft> {
  const examples = loadExamples();
  if (!examples) {
    throw new Error(
      `No example emails found. Paste 2-3 of Brooks's cold emails into ${EXAMPLES_FILE} first.`,
    );
  }

  // Cross-email dedup: show the model what it recently sent so it actively avoids
  // repeating subjects and openings across the batch (each call is otherwise stateless).
  const recent = listDrafts(undefined, 20).map((d) => ({
    subject: d.subject,
    opening: firstSentence(d.body),
  }));
  const recentBlock = recent.length
    ? "RECENT SUBJECTS + OPENINGS ALREADY USED (do NOT reuse or closely echo these):\n" +
      recent.map((r) => `- subject: "${r.subject}" | opening: "${r.opening}"`).join("\n")
    : "";

  // "Herald's Gift": when a preview site already exists, the email SHARES it rather
  // than offering to build one. Same voice, different framing.
  const premade = Boolean(lead.previewUrl);
  const intentLines = premade
    ? [
        `- Brooks has ALREADY BUILT a free preview website for this restaurant. The email SHARES it:`,
        `  "I put together a website for you — here it is" — NOT "I'd like to build you one".`,
        `- You MUST include this exact preview link in the body, on its own line: ${lead.previewUrl}`,
        `- Invite honest feedback and make clear it's free with no obligation — they can use it or not.`,
      ]
    : [
        "- Keep the intent identical: free, no-commitment website mockup; personal and low-pressure.",
        "- Complimentary offer, no pressure, no pricing in the first email.",
      ];

  const playbook = buildPlaybook();
  const playbookLine = playbook
    ? "WHAT'S BEEN WORKING (measured reply data — lean toward these patterns, do not copy verbatim):\n" +
      playbook
    : null;

  const system = [
    "You draft short, personal cold emails for Brooks, who reaches out to independent restaurants",
    "about their website. The example emails show his VOICE and INTENT — they are NOT templates. Rules:",
    "- Every email must be UNIQUE. Vary the subject line, the opening sentence, the order ideas",
    "  appear, sentence structure, and word choice so no two sends look alike. Do NOT reuse",
    "  distinctive phrases verbatim from the examples (e.g. 'whip up', 'give it a shot') — treat",
    "  them as one option among many, not a script. This is critical to avoid spam filtering.",
    "- Do NOT open every email the same way. Rotate the entry point: some can lead with a",
    "  compliment, some with who Brooks is, some with the offer, some with an observation about",
    "  their online presence. Never default to 'I came across [Business] while...'.",
    "- SUBJECT LINE: keep it short and plain (no clickbait, no emojis, no ALL CAPS). Vary it —",
    "  do not use the same subject twice. Good directions to riff on, not copy verbatim:",
    '    "Website Mockup for [Business]", "Complimentary Website Mockup",',
    '    "A free website preview for [Business]", "An idea for [Business]\'s website",',
    '    "[Business] — a website on the house", "Quick question about [Business]\'s website".',
    ...intentLines,
    "- Personal 1:1 tone; never sound automated or bulk. No unsubscribe footer.",
    "- Mention the business by name; one specific, plausible touch (cuisine/neighborhood) only",
    "  if supported by the facts given — never invent reviews, dishes, or history.",
    "- If a 'Website opportunity' is given, weave ONE of those points in naturally and honestly",
    "  as the reason for reaching out (e.g. their menu isn't on their site, or it's not",
    "  mobile-friendly) — it makes the offer concrete. Stay warm and complimentary, never harsh.",
    "- Keep it roughly the length of the examples (~3 short paragraphs). Sign off as Brooks Barry.",
    ...(playbookLine ? [playbookLine] : []),
    "Also self-label the draft you wrote. Respond with JSON only:",
    '{"subject": "...", "body": "...", "features": {"subject_style": "question|offer|name_drop|observation|other",',
    '  "opening_type": "compliment|who_i_am|offer|observation|other", "tone": "casual|warm|direct|playful",',
    '  "keywords": ["3-5 lowercase keywords describing this email\'s angle"]}}',
  ].join("\n");

  const facts = [
    `Business: ${lead.businessName}`,
    lead.address ? `Address: ${lead.address}` : null,
    lead.zip ? `Zip: ${lead.zip}` : null,
    lead.priceTier ? `Price tier: ${lead.priceTier}` : null,
    lead.instagramUrl ? `Instagram: ${lead.instagramUrl}` : null,
    lead.notes ? `Website opportunity (why we're reaching out): ${lead.notes}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  const res = await getLlm().complete({
    system,
    messages: [
      {
        role: "user",
        content: `EXAMPLE EMAILS (gold standard):\n${examples}\n\n${recentBlock ? recentBlock + "\n\n" : ""}LEAD FACTS:\n${facts}\n\nDraft the cold email as JSON.`,
      },
    ],
    tier: "balanced",
    meta: { agent: "iris" },
  });

  const parsed = extractJson(res.text);
  if (!parsed?.subject || !parsed?.body) {
    throw new Error(`Draft LLM returned unparseable output for lead ${lead.id}`);
  }
  return {
    subject: String(parsed.subject),
    body: String(parsed.body),
    features: parseFeatures(parsed.features),
  };
}

/** Coerce the model's self-labels into a clean features object (best-effort). */
function parseFeatures(raw: unknown): DraftFeatures | null {
  if (!raw || typeof raw !== "object") return null;
  const f = raw as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().toLowerCase() : null);
  return {
    subjectStyle: str(f.subject_style),
    openingType: str(f.opening_type),
    tone: str(f.tone),
    keywords: Array.isArray(f.keywords)
      ? f.keywords.filter((k): k is string => typeof k === "string").map((k) => k.toLowerCase()).slice(0, 5)
      : [],
  };
}

/** First sentence/line of a draft body, past the greeting, for the dedup fingerprint. */
function firstSentence(body: string): string {
  const lines = body.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const opener = lines.find((l) => !/^(hi|hello|hey|dear)\b/i.test(l)) ?? lines[0] ?? "";
  return opener.split(/(?<=[.!?])\s/)[0].slice(0, 120);
}

function extractJson(text: string): { subject?: unknown; body?: unknown; features?: unknown } | null {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]) as { subject?: unknown; body?: unknown; features?: unknown };
  } catch {
    return null;
  }
}
