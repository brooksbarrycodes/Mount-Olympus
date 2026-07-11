import { config, irisPlacesConfigured } from "../../config.ts";
import type { PhotoItem, ReviewItem } from "./types.ts";

/** Raw per-source research pulled before the merge step. */
export interface SourceData {
  source: string;
  hours: string | null;
  phone: string | null;
  cuisine: string[];
  reviews: ReviewItem[];
  photos: PhotoItem[];
  fetchedAt: string;
}

interface PlaceDetails {
  regularOpeningHours?: { weekdayDescriptions?: string[] };
  nationalPhoneNumber?: string;
  types?: string[];
  reviews?: Array<{
    text?: { text?: string };
    authorAttribution?: { displayName?: string };
    rating?: number;
    publishTime?: string;
  }>;
  photos?: Array<{ name?: string }>;
}

/** Google Place Details: hours, reviews, cuisine types, photo refs. */
export async function fetchGooglePlace(placeId: string | null): Promise<SourceData | null> {
  if (!placeId) return null;
  if (!irisPlacesConfigured()) return mockGoogle(placeId);

  const res = await fetch(`https://places.googleapis.com/v1/places/${placeId}`, {
    headers: {
      "X-Goog-Api-Key": config.iris.googlePlacesApiKey,
      "X-Goog-FieldMask":
        "regularOpeningHours,nationalPhoneNumber,types,reviews,photos",
    },
  });
  if (!res.ok) throw new Error(`Place details ${placeId} -> ${res.status}: ${await res.text()}`);
  const d = (await res.json()) as PlaceDetails;
  const fetchedAt = new Date().toISOString();
  return {
    source: "Google",
    hours: d.regularOpeningHours?.weekdayDescriptions?.join("; ") ?? null,
    phone: d.nationalPhoneNumber ?? null,
    cuisine: (d.types ?? []).filter((t) => t.endsWith("_restaurant")).map((t) => t.replace(/_restaurant$/, "")),
    reviews: (d.reviews ?? []).slice(0, 5).map((r) => ({
      text: r.text?.text ?? "",
      author: r.authorAttribution?.displayName ?? null,
      source: "Google review",
      rating: r.rating ?? null,
      date: r.publishTime ?? null,
    })),
    photos: (d.photos ?? []).slice(0, 8).map((p) => ({
      url: `https://places.googleapis.com/v1/${p.name}/media?maxWidthPx=1200&key=${config.iris.googlePlacesApiKey}`,
      source: "Google",
      caption: null,
    })),
    fetchedAt,
  };
}

function mockGoogle(_placeId: string): SourceData {
  return {
    source: "Google",
    hours: "Mon-Fri 11am-9pm; Sat-Sun 10am-10pm",
    phone: "(914) 555-0188",
    cuisine: ["italian"],
    reviews: [
      {
        text: "Cozy neighborhood spot with handmade pasta. The owner remembers your name.",
        author: "A. Local",
        source: "Google review",
        rating: 5,
        date: "2026-05-01T00:00:00Z",
      },
    ],
    photos: [],
    fetchedAt: new Date().toISOString(),
  };
}
