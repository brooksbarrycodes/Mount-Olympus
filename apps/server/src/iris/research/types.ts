/** Structured research artifact per lead — doc §8. Only extracted facts; gaps
 *  allowed, nothing invented. Consumed by brand inference + the Lovable prompt. */

export interface MenuItem {
  name: string;
  price: string | null;
  description: string | null;
  source: string;
}

export interface ReviewItem {
  text: string;
  author: string | null;
  source: string;
  rating: number | null;
  date: string | null;
}

export interface PhotoItem {
  url: string;
  source: string;
  caption: string | null;
}

export interface ResearchConflict {
  field: string;
  values: string[];
  resolution: string;
}

export interface BusinessResearchPack {
  leadId: number;
  mergedAt: string;
  identity: {
    name: string;
    address: string | null;
    phone: string | null;
    cuisine: string[];
    neighborhood: string | null;
  };
  hours: Array<{ source: string; value: string; fetchedAt: string }>;
  menu: { items: MenuItem[]; sources: string[] };
  reviews: ReviewItem[];
  photos: PhotoItem[];
  social: { instagramUrl: string | null; aestheticNotes: string | null };
  conflicts: ResearchConflict[];
  photosMissing: boolean;
}
