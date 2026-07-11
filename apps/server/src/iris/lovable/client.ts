/**
 * Lovable integration. There is NO key-based REST API — the real, supported path
 * is "Build with URL" (open beta): a link that opens Lovable in the browser and
 * auto-starts a build under the logged-in user's account, spending their free
 * daily credits. So Iris composes the master prompt and hands Brooks a link; he
 * clicks it, Lovable builds, and he pastes the preview URL back.
 *
 * Revisions can't use this (it always creates a NEW project) — revision prompts
 * are pasted into the existing project's chat by hand.
 */

export const LOVABLE_PROMPT_LIMIT = 50_000;

/**
 * Build-with-URL link: `?autosubmit=true#prompt=<encoded>&images=<url>…`.
 * Up to 10 publicly-reachable image URLs may ride along as references.
 */
export function buildWithUrl(prompt: string, imageUrls: string[] = []): string {
  if (prompt.length > LOVABLE_PROMPT_LIMIT) {
    throw new Error(`Prompt is ${prompt.length} chars — over Lovable's ${LOVABLE_PROMPT_LIMIT} limit.`);
  }
  const images = imageUrls
    .filter((u) => /^https?:\/\//i.test(u))
    .slice(0, 10)
    .map((u) => `&images=${encodeURIComponent(u)}`)
    .join("");
  return `https://lovable.dev/?autosubmit=true#prompt=${encodeURIComponent(prompt)}${images}`;
}
