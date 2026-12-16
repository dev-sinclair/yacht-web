import { readdir, readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import type { YachtCard } from "../../data/types/yacht";
import type { Region, Location } from "../../data/types/destination";
import type { VesselEntity } from "../ankor/types";
import { summaryToCard } from "../ankor/mappers";
import { loadSnapshotIndex } from "../../data/snapshot";
import { isEligibleYacht } from "../../data/yacht-service";

interface YachtForLocation extends YachtCard {
  zones: string[];
  /** "operating" = agent's stated operating area (free text, phrase match
   *  only); "pricing" = short rate-card zone labels (token fallback OK). */
  zoneSource: "operating" | "pricing";
}

function resolveEntitiesDir(): string {
  const candidates = [
    join(process.cwd(), "src", "data", "yachts", "entities"),
    resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "data", "yachts", "entities"),
  ];
  for (const dir of candidates) {
    if (existsSync(dir)) return dir;
  }
  return candidates[0]!;
}

const ENTITIES_DIR = resolveEntitiesDir();

let cachePromise: Promise<YachtForLocation[]> | null = null;

/** Broad pricing "inclusion zones" from the central agent's rate cards. */
function extractPricingZones(entity: VesselEntity): string[] {
  const set = new Set<string>();
  const info = entity.pricing?.pricingInfo;
  if (!info) return [];
  for (const item of info) {
    for (const zone of item.inclusionZones ?? []) {
      if (zone.label) set.add(zone.label);
    }
  }
  return [...set];
}

/**
 * The agent's own statement of where the yacht is based and cruises, taken
 * from the "Operating Area" / "Summer Operating Area" / "Winter Operating
 * Area" lines in the Ankor description (present for ~94% of the fleet).
 * This is a far more reliable signal than the pricing zones, which often
 * list every area a yacht *could* be quoted for (e.g. an Arctic expedition
 * yacht priced for Monaco). Each line is split into its individual places.
 */
const OPERATING_AREA_RE = /^[ \t]*(?:Summer|Winter)?\s*Operating\s+Area\s*:\s*(.+?)[ \t]*$/gim;
function extractOperatingAreas(entity: VesselEntity): string[] {
  const desc = typeof entity.description === "string" ? entity.description : "";
  const set = new Set<string>();
  for (const m of desc.matchAll(OPERATING_AREA_RE)) {
    const value = (m[1] ?? "").trim();
    if (!value) continue;
    set.add(value);
    for (const part of value.split(/[,;/()&]| - |\band\b|\.(?:\s|$)/i)) {
      const p = part.trim();
      if (p.length >= 3) set.add(p);
    }
  }
  return [...set];
}

/** Stated operating areas when the listing has them; otherwise pricing zones. */
function extractZones(entity: VesselEntity): { zones: string[]; zoneSource: "operating" | "pricing" } {
  const operating = extractOperatingAreas(entity);
  return operating.length > 0
    ? { zones: operating, zoneSource: "operating" }
    : { zones: extractPricingZones(entity), zoneSource: "pricing" };
}

/**
 * Manual corrections: yachts whose Ankor data places them in a region where
 * they don't realistically charter. Key = yacht slug, value = region slugs
 * to hide it from. The yacht still appears in the main catalogue and in
 * every other region it matches. Add entries here as they are spotted.
 */
const REGION_EXCLUSIONS: Record<string, string[]> = {
  // Ice-class expedition yacht; no stated operating area, but its rate cards
  // list Monaco/France/Corsica alongside the polar regions.
  arctic: ["west-mediterranean", "east-mediterranean"],
};

/**
 * Extra phrases that identify a region in agents' wording but don't appear
 * in our own region/location/cruising-spot names.
 */
const REGION_ALIASES: Record<string, string[]> = {
  "west-mediterranean": [
    "west mediterranean", "western mediterranean", "west med", "western med",
    "mediterranean", "mediterranean sea", "med",
    "french riviera", "italian riviera", "cote d azur", "south of france", "provence", "balearics", "balearic islands",
    "mallorca", "majorca", "ibiza", "menorca", "formentera", "costa brava",
    "ligurian", "liguria", "tuscany", "tuscan archipelago", "naples", "amalfi", "costa smeralda",
    "pontine islands", "aeolian islands", "malta",
  ],
  "east-mediterranean": [
    "east mediterranean", "eastern mediterranean", "east med", "eastern med",
    "mediterranean", "mediterranean sea", "med",
    "adriatic", "aegean", "ionian", "cyclades", "dodecanese", "saronic", "greek islands",
    "turkish riviera", "turquoise coast", "albania", "slovenia",
    "athens", "piraeus", "lavrion", "mykonos", "santorini", "corfu", "rhodes", "lefkas", "paros",
    "bodrum", "gocek", "fethiye", "marmaris", "dubrovnik", "split", "venice",
  ],
  "caribbean-and-bahamas": [
    "caribbean", "caribbean sea", "leewards", "windwards", "virgin islands", "bvi", "usvi", "turks and caicos",
    "nassau", "exuma", "exumas", "abaco", "abacos", "eleuthera", "harbour island", "berry islands",
  ],
  "northern-europe-and-arctic": [
    "arctic", "svalbard", "iceland", "faroe", "faroe islands", "baltic", "sweden", "finland", "denmark",
  ],
  "arabian-gulf-and-red-sea": [
    "middle east", "arabian gulf", "persian gulf", "red sea", "united arab emirates", "abu dhabi",
    "qatar", "doha", "bahrain", "saudi arabia", "jeddah", "egypt", "jordan", "aqaba",
  ],
  "south-east-asia": [
    "andaman", "phuket", "krabi", "phang nga", "langkawi", "bali", "lombok", "komodo", "flores",
    "raja ampat", "maluku", "sumba", "sumbawa", "philippines", "palawan", "vietnam", "cambodia",
  ],
  "north-america": [
    "usa", "united states", "united states of america", "florida", "miami", "palm beach",
    "fort lauderdale", "chesapeake", "pacific northwest", "seattle", "california", "maine",
    "rhode island", "newport", "nantucket", "martha s vineyard", "british columbia",
  ],
  antarctic: ["antartica", "antarctic peninsula"],
};

/**
 * Broad labels that must match a whole zone exactly. A yacht whose stated
 * area is simply "Mediterranean" belongs in both Med regions, but
 * "West Mediterranean" must not also land in the Eastern Med.
 */
const EXACT_ONLY = new Set(["mediterranean", "mediterranean sea", "med", "caribbean sea"]);

const GENERIC_WORDS = new Set(["mediterranean", "med", "caribbean", "sea"]);

/** Parts of our own location names too broad to match on their own. */
const BROAD_LOCATION_PARTS = new Set(["pacific", "the pacific", "islands", "the islands"]);

/**
 * Phrases for a location: its full name plus each part of a compound name
 * ("Croatia & Montenegro" → "croatia", "montenegro"), with a leading "the"
 * dropped so "The Bahamas" also matches "Summer: Bahamas".
 */
function locationPhrases(name: string): string[] {
  const out = [normalizeTerm(name)];
  for (const part of name.split(/,|&|\band\b/i)) {
    const p = normalizeTerm(part).replace(/^the\s+/, "");
    if (p && !BROAD_LOCATION_PARTS.has(p)) out.push(p);
  }
  const whole = normalizeTerm(name).replace(/^the\s+/, "");
  if (whole) out.push(whole);
  return [...new Set(out)];
}

async function loadEnrichedYachts(): Promise<YachtForLocation[]> {
  if (cachePromise) return cachePromise;
  cachePromise = (async () => {
    // Apply the global eligibility gate up front so every region/location
    // matcher (and its consumers) sees the same yacht universe as the catalog.
    const cards = (await loadSnapshotIndex()).filter(isEligibleYacht);
    const cardBySlug = new Map(cards.map((c) => [c.slug, c]));

    let entityFiles: string[];
    try {
      entityFiles = (await readdir(ENTITIES_DIR)).filter((f) => f.endsWith(".json"));
    } catch {
      return [];
    }

    const enriched = await Promise.all(
      entityFiles.map(async (file) => {
        const slug = file.replace(/\.json$/, "");
        const card = cardBySlug.get(slug);
        if (!card) return null;
        try {
          const raw = await readFile(join(ENTITIES_DIR, file), "utf8");
          const entity = JSON.parse(raw) as VesselEntity;
          const { zones, zoneSource } = extractZones(entity);
          if (zones.length === 0) return null;
          return { ...card, zones, zoneSource } as YachtForLocation;
        } catch {
          return null;
        }
      }),
    );

    return enriched.filter((y): y is YachtForLocation => y !== null);
  })();
  return cachePromise;
}

function normalizeTerm(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function tokenize(s: string): string[] {
  return normalizeTerm(s).split(" ").filter(Boolean);
}

// Generic geographic modifier tokens. These appear in many place names (e.g.
// "Papua **New** Guinea" and "**New** England") and create false positives
// when used as standalone match keys. Phrase-level matching still uses them —
// "new england" as a whole phrase will still match curated cruising spots —
// only the *single-token* fallback excludes them. Without this stop-list a
// yacht cruising Papua New Guinea would match the North America region via
// the "new" token shared with "New England".
const STOP_TOKENS = new Set([
  // Articles/conjunctions. These glue words appear in both region phrase names
  // ("Norway & **the** Fjords") and unrelated zone labels ("Nassau, **The**
  // Bahamas", "St Vincent **and** the Grenadines"), so as single-token keys
  // they match across regions — e.g. pulling Bahamas/Caribbean yachts into
  // Northern Europe & Arctic. ("of" is already excluded by the length >= 3 gate.)
  "the", "and",
  "new", "old",
  "north", "south", "east", "west", "central", "far",
  "northern", "southern", "eastern", "western",
  "great", "greater", "lesser", "upper", "lower",
  "coast", "coastal", "bay", "gulf", "sea", "ocean", "lake", "river",
  "island", "islands", "isles", "isle",
  "cape", "point",
  // Broad labels that span several of our regions or countries. As single
  // tokens they caused cross-region false positives: "Mediterranean Sea"
  // put a yacht in both Med regions, "Turkish Riviera" in the Western Med,
  // "United States of America" in Central & South America.
  "mediterranean", "med", "riviera", "america", "united", "states", "mainland",
  "worldwide", "surroundings", "destinations", "area", "areas", "summer", "winter",
]);

function isMeaningfulToken(t: string): boolean {
  return t.length >= 3 && !STOP_TOKENS.has(t);
}

export interface LocationMatch {
  yachts: YachtCard[];
  totalMatches: number;
}

/**
 * Return matching yachts for a whole region, as YachtCards. Wraps
 * `getYachtSlugsForRegion` so the matching logic isn't duplicated.
 */
export async function getYachtsForRegion(
  region: Region,
  limit = 6,
): Promise<LocationMatch> {
  const slugs = await getYachtSlugsForRegion(region);
  const all = await loadEnrichedYachts();
  const matches = all.filter((y) => slugs.has(y.slug));
  const publicCards: YachtCard[] = matches.map(({ zones: _zones, zoneSource: _src, ...rest }) => rest);
  return {
    yachts: publicCards.slice(0, limit),
    totalMatches: publicCards.length,
  };
}

/**
 * Return the set of yacht slugs that match any location within a region.
 * Used by `/api/yachts.json?region=<slug>` to filter the catalogue server-side.
 */
export async function getYachtSlugsForRegion(region: Region): Promise<Set<string>> {
  const phraseTerms: string[] = [...locationPhrases(region.name)];
  for (const alias of REGION_ALIASES[region.slug] ?? []) phraseTerms.push(normalizeTerm(alias));
  for (const location of region.locations) {
    phraseTerms.push(...locationPhrases(location.name));
    for (const spot of location.cruisingSpots) {
      phraseTerms.push(normalizeTerm(spot));
    }
  }
  return applyExclusions(await matchSlugsForPhrases(phraseTerms), region.slug);
}

function applyExclusions(slugs: Set<string>, regionSlug: string): Set<string> {
  for (const [slug, regions] of Object.entries(REGION_EXCLUSIONS)) {
    if (regions.includes(regionSlug)) slugs.delete(slug);
  }
  return slugs;
}

/**
 * Return the set of yacht slugs that match a single location within a region.
 * Used by `/api/yachts.json?region=<slug>&location=<slug>` to drill down
 * below the region filter. Matching uses only the location's own name and
 * cruisingSpots — sibling locations and the region name are excluded so the
 * result is a strict subset of `getYachtSlugsForRegion`.
 */
export async function getYachtSlugsForLocation(location: Location, regionSlug?: string): Promise<Set<string>> {
  const phraseTerms: string[] = [...locationPhrases(location.name)];
  for (const spot of location.cruisingSpots) {
    phraseTerms.push(normalizeTerm(spot));
  }
  const slugs = await matchSlugsForPhrases(phraseTerms);
  return regionSlug ? applyExclusions(slugs, regionSlug) : slugs;
}

async function matchSlugsForPhrases(phraseTerms: string[]): Promise<Set<string>> {
  const all = await loadEnrichedYachts();
  const cleanedPhrases = phraseTerms.filter(Boolean);
  const tokenTerms = new Set(cleanedPhrases.flatMap((t) => tokenize(t)));
  const meaningfulTokens = [...tokenTerms].filter(isMeaningfulToken);

  const slugs = new Set<string>();
  for (const y of all) {
    const zonesNorm = y.zones.map(normalizeTerm);
    // Generic labels ("Mediterranean") only count when the listing names
    // nothing more specific: a yacht listing Sardinia, Corsica, Porto Cervo
    // *and* "Mediterranean" belongs in the Western Med only, while one whose
    // whole area is "Mediterranean Sea, Caribbean Sea" appears in both Meds.
    const genericOnly = zonesNorm.every((z) => tokenize(z).every((t) => GENERIC_WORDS.has(t)));
    const matches = zonesNorm.some((zone) => {
      for (const term of cleanedPhrases) {
        // Whole-word containment either way ("amalfi coast" ⊂ "the amalfi
        // coast"), but never partial words ("oman" must not match "romania").
        // A zone made only of generic words ("North", "Mediterranean Sea")
        // must not match on its own — "north" is inside "North America".
        const z = ` ${zone} `, t = ` ${term} `;
        if (EXACT_ONLY.has(term)) {
          if (genericOnly && zone === term) return true;
          continue;
        }
        if (z.includes(t)) return true;
        if (zone.length >= 4 && t.includes(z) && tokenize(zone).some(isMeaningfulToken)) return true;
      }
      // Single-word fallback only for short rate-card labels. Agents' free-
      // text operating areas are full of words like "French" (Polynesia),
      // "Costa" (Rica) or "Harbour" that would match unrelated regions.
      if (y.zoneSource === "operating") return false;
      const zoneTokens = new Set(tokenize(zone));
      for (const t of meaningfulTokens) {
        if (zoneTokens.has(t)) return true;
      }
      return false;
    });
    if (matches) slugs.add(y.slug);
  }
  return slugs;
}

/** Find a Location by slug under a Region. Returns undefined if not present. */
export function locationBySlug(region: Region, slug: string): Location | undefined {
  return region.locations.find((l) => l.slug === slug);
}

// Re-export summaryToCard so callers don't need to dig into ankor/mappers.
export { summaryToCard };
