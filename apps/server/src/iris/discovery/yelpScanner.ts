import { config } from "../../config.ts";

/** Yelp Fusion enrichment: price tier when Places omits it. Silent no-op without a key. */
export async function yelpPriceTier(name: string, zip: string): Promise<string | null> {
  const key = config.iris.yelpApiKey;
  if (!key) return null;
  try {
    const q = new URLSearchParams({ term: name, location: `${zip}, NY`, limit: "1" });
    const res = await fetch(`https://api.yelp.com/v3/businesses/search?${q}`, {
      headers: { authorization: `Bearer ${key}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { businesses?: Array<{ price?: string }> };
    return data.businesses?.[0]?.price ?? null;
  } catch {
    return null;
  }
}
