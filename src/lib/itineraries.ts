import type { Itinerary } from "../data/types/itinerary";

// One JSON file per itinerary in src/data/itineraries. Adding a file there
// creates the page at /itineraries/<slug>.
const files = import.meta.glob<{ default: Itinerary }>("../data/itineraries/*.json", { eager: true });
const coastFiles = import.meta.glob<{ default: number[][][] }>("../data/itineraries/coastlines/*.json", { eager: true });

export function getAllItineraries(): Itinerary[] {
  return Object.values(files).map((f) => f.default);
}

/** Island outlines as [lon, lat] rings, made by scripts/itinerary-coastline.mjs. */
export function getCoastline(slug: string): number[][][] {
  return coastFiles[`../data/itineraries/coastlines/${slug}.json`]?.default ?? [];
}

/** Passage time at a given speed, rounded to the nearest quarter hour. */
export function passageTime(nm: number, knots: number): string {
  const quarters = Math.max(1, Math.round((nm / knots) * 4));
  const h = Math.floor(quarters / 4);
  const m = (quarters % 4) * 15;
  return [h ? `${h}h` : "", m ? `${m}m` : ""].filter(Boolean).join(" ");
}
