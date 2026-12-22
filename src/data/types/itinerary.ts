export interface ItineraryStop {
  name: string;
  /** Decimal degrees, used for the route map only. */
  lat: number;
  lon: number;
  /** Which side of the dot the map label sits on. */
  label?: "left" | "right" | "above" | "below";
}

/** An unnamed point that bends the route line around land. */
export interface ItineraryWaypoint {
  via: true;
  lat: number;
  lon: number;
}

export interface ItineraryDay {
  title: string;
  /** Passage made that day in nautical miles. Leave out for a day at rest. */
  distanceNm?: number;
  body: string[];
  highlights?: string[];
  /** Practical point worth flagging, e.g. a size limit in an anchorage. */
  note?: string;
  image?: string;
  imageAlt?: string;
}

export interface Itinerary {
  slug: string;
  title: string;
  tagline: string;
  region: string;
  embark: string;
  disembark: string;
  season: string;
  heroImage: string;
  heroAlt: string;
  intro: string[];
  /** In route order. Repeat the first stop at the end for a round trip. */
  stops: (ItineraryStop | ItineraryWaypoint)[];
  days: ItineraryDay[];
  goodToKnow: { heading: string; body: string }[];
  /** Catalogue slugs. Any yacht no longer in the catalogue is skipped. */
  yachts?: string[];
}
