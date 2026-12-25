import type { YachtCard } from "../data/types/yacht";
import { getAllYachts, type YachtCategory, type YachtSeason } from "../data/yacht-service";
import { getYachtSlugsForLocation, getYachtSlugsForRegion, locationBySlug } from "./destinations/location-yachts";
import { regionBySlug } from "./destinations/registry";

interface YachtQuery {
  yachtType?: YachtCategory | "";
  region?: string;
  location?: string;
  season?: YachtSeason | "";
}

/** Eligible yachts matching the catalogue's URL filters. Unknown regions and locations are ignored. */
export async function queryYachts(q: YachtQuery): Promise<YachtCard[]> {
  // Eligibility (length/week-price) is enforced inside getAllYachts.
  let items = await getAllYachts(q.yachtType || undefined);

  const region = q.region ? regionBySlug(q.region) : null;
  const location = region && q.location ? locationBySlug(region, q.location) : null;
  if (region) {
    const allowed = location
      ? await getYachtSlugsForLocation(location, region.slug)
      : await getYachtSlugsForRegion(region);
    items = items.filter((y) => allowed.has(y.slug));
  }

  // Yachts with no seasons array (older snapshots or no pricing dates)
  // get dropped — we can't confirm they have inventory in that window.
  const { season } = q;
  if (season) items = items.filter((y) => y.seasons?.includes(season));

  return items;
}
