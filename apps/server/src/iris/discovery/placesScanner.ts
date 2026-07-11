import { config, irisPlacesConfigured } from "../../config.ts";

/** One raw food-business candidate from Google Places, pre-filtering. */
export interface PlaceCandidate {
  placeId: string;
  name: string;
  address: string;
  phone: string | null;
  websiteUri: string | null;
  /** Normalized $..$$$$ (null when Places omits price level). */
  priceTier: string | null;
  types: string[];
  zip: string;
  /** Filled by a scanner when it already knows the email (mock mode). */
  email?: string;
}

const PRICE_MAP: Record<string, string> = {
  PRICE_LEVEL_INEXPENSIVE: "$",
  PRICE_LEVEL_MODERATE: "$$",
  PRICE_LEVEL_EXPENSIVE: "$$$",
  PRICE_LEVEL_VERY_EXPENSIVE: "$$$$",
};

interface PlacesTextResponse {
  places?: Array<{
    id: string;
    displayName?: { text?: string };
    formattedAddress?: string;
    nationalPhoneNumber?: string;
    websiteUri?: string;
    priceLevel?: string;
    types?: string[];
  }>;
}

/** Places API (New) text search per zip. Cost logged by the caller. */
export async function scanZip(zip: string): Promise<PlaceCandidate[]> {
  if (!irisPlacesConfigured()) return mockCandidates(zip);

  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "X-Goog-Api-Key": config.iris.googlePlacesApiKey,
      "X-Goog-FieldMask":
        "places.id,places.displayName,places.formattedAddress,places.nationalPhoneNumber,places.websiteUri,places.priceLevel,places.types",
    },
    body: JSON.stringify({
      textQuery: `restaurants in ${zip} New York`,
      includedType: "restaurant",
      pageSize: 20,
    }),
  });
  if (!res.ok) {
    throw new Error(`Places searchText ${zip} -> ${res.status}: ${await res.text()}`);
  }
  const data = (await res.json()) as PlacesTextResponse;
  return (data.places ?? []).map((p) => ({
    placeId: p.id,
    name: p.displayName?.text ?? "(unnamed)",
    address: p.formattedAddress ?? "",
    phone: p.nationalPhoneNumber ?? null,
    websiteUri: p.websiteUri ?? null,
    priceTier: p.priceLevel ? (PRICE_MAP[p.priceLevel] ?? null) : null,
    types: p.types ?? [],
    zip,
  }));
}

/** Offline candidates so the pipeline is testable without a key. */
function mockCandidates(zip: string): PlaceCandidate[] {
  return [
    {
      placeId: `mock-${zip}-trattoria`,
      name: `Trattoria di Prova ${zip}`,
      address: `12 Main St, ${zip} NY`,
      phone: "(914) 555-0101",
      websiteUri: "https://www.instagram.com/trattoriadiprova",
      priceTier: "$$$",
      types: ["italian_restaurant", "restaurant"],
      zip,
      email: "ciao@trattoriadiprova.example",
    },
    {
      placeId: `mock-${zip}-chain`,
      name: "McDonald's",
      address: `40 Main St, ${zip} NY`,
      phone: null,
      websiteUri: "https://www.mcdonalds.com",
      priceTier: "$",
      types: ["fast_food_restaurant", "restaurant"],
      zip,
    },
    {
      placeId: `mock-${zip}-bistro`,
      name: `Bistro Sans Site ${zip}`,
      address: `88 Elm Ave, ${zip} NY`,
      phone: "(914) 555-0188",
      websiteUri: null,
      priceTier: "$$$$",
      types: ["french_restaurant", "restaurant"],
      zip,
    },
  ];
}
