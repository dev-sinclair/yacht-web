// Cards, ordering and paging for the /yachts catalogue. Shared by the server
// (so crawlers get real yacht links in the HTML) and the client-side filters.
import type { YachtCard } from "../data/types/yacht";
import { convertCents } from "./currency";
import { getYachtCardImage, resolveYachtCardImage } from "./yacht-card-images";

export type SortMode =
  | "default"
  | "name-asc"
  | "price-asc"
  | "price-desc"
  | "length-asc"
  | "length-desc";

const SORT_MODES: readonly SortMode[] = [
  "default", "name-asc", "price-asc", "price-desc", "length-asc", "length-desc",
] as const;

export function isSortMode(s: string): s is SortMode {
  return (SORT_MODES as readonly string[]).includes(s);
}

export const PAGE_SIZE = 36;
// Default ordering: these yachts lead the list (see sortYachts).
const CORE_MIN_WEEK_EUR = 100_000;
const CORE_MAX_GUESTS = 12;
const CURRENT_YEAR = new Date().getFullYear();

function formatPrice(cents: number | null | undefined, currency = "EUR"): string {
  if (!cents) return "On Request";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

function formatLength(meters: number): string {
  const feet = Math.round(meters * 3.28084);
  return `${meters.toFixed(1)}m / ${feet}'`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function renderCard(yacht: YachtCard): string {
  const selection = getYachtCardImage(yacht);
  const tileImage = selection?.image ?? yacht.hero;
  const heroUrl = resolveYachtCardImage(tileImage, 640);
  const heroUrlHi = resolveYachtCardImage(tileImage, 1280);
  const imageDimensions = selection ? ` width="${selection.width}" height="${selection.height}"` : "";
  // Week-only display. Day-only yachts that clear the €15k/week eligibility
  // gate are shown with their aggregated week price (day × 7). API only
  // ships eligible yachts so this branch is non-empty whenever it runs.
  const weekCents =
    yacht.weekPricingFrom != null && yacht.weekPricingFrom > 0
      ? yacht.weekPricingFrom
      : yacht.dayPricingFrom != null && yacht.dayPricingFrom > 0
        ? yacht.dayPricingFrom * 7
        : null;
  const priceMain = weekCents != null ? formatPrice(weekCents, yacht.currency) : "On Request";
  const priceUnit = weekCents != null ? "/ week" : "";
  const builder = yacht.builder || "—";
  const name = escapeHtml(yacht.name);
  const builderEsc = escapeHtml(builder);

  return `
<a
href="/yachts/${escapeHtml(yacht.slug)}"
class="yacht-card group flex flex-col border border-beige/60 bg-white transition-all duration-500 hover:bg-deep hover:border-deep hover:shadow-lg"
data-yacht-type="${escapeHtml(yacht.yachtType[0] ?? "")}"
data-yacht-name="${escapeHtml(yacht.name.toLowerCase())}"
data-yacht-builder="${escapeHtml(builder.toLowerCase())}"
data-yacht-length="${yacht.length}"
data-yacht-guests="${yacht.sleeps}"
data-yacht-price="${yacht.weekPricingFrom ?? yacht.dayPricingFrom ?? 0}"
>
<div class="yacht-card-image aspect-[3/2] shrink-0 overflow-hidden bg-cream">
  ${heroUrl
    ? `<img src="${escapeHtml(heroUrl)}" srcset="${escapeHtml(heroUrl)} 640w, ${escapeHtml(heroUrlHi)} 1280w" sizes="(min-width: 1280px) 33vw, (min-width: 640px) 50vw, 100vw" alt="${name}"${imageDimensions} class="block h-full w-full object-cover" loading="lazy" />`
    : `<div class="aspect-[3/2] w-full bg-cream"></div>`}
</div>
<div class="flex flex-1 flex-col">
  <div class="px-5 pt-5">
    <h3 class="marquee-on-overflow text-xl tracking-[0.1em] uppercase text-charcoal transition-colors duration-500 group-hover:text-white" style="font-family: 'Raleway', sans-serif; font-weight: 500;">
      <span class="marquee-track">
        <span class="marquee-text">${name}</span>
        <span class="marquee-text marquee-clone" aria-hidden="true">${name}</span>
      </span>
    </h3>
  </div>
  <div class="flex items-baseline justify-between gap-3 px-5 pt-1.5 pb-3">
    <span class="marquee-on-overflow min-w-0 flex-1 text-[10px] font-medium tracking-[0.15em] uppercase text-taupe-light transition-colors duration-500 group-hover:text-white/50">
      <span class="marquee-track">
        <span class="marquee-text">${builderEsc}</span>
        <span class="marquee-text marquee-clone" aria-hidden="true">${builderEsc}</span>
      </span>
    </span>
    <p class="num text-sm tracking-[0.05em] text-charcoal transition-colors duration-500 group-hover:text-white whitespace-nowrap shrink-0">
      <span
        class="cur-price"
        data-week-cents="${yacht.weekPricingFrom ?? ""}"
        data-day-cents="${yacht.dayPricingFrom ?? ""}"
        data-native="${escapeHtml(yacht.currency || "EUR")}"
        data-unit-class="text-[10px] font-light text-taupe-light transition-colors duration-500 group-hover:text-white/60"
      >${priceMain}${priceUnit ? `<span class="text-[10px] font-light text-taupe-light transition-colors duration-500 group-hover:text-white/60"> ${priceUnit}</span>` : ""}</span>
    </p>
  </div>
  <div class="mt-auto grid grid-cols-4 gap-x-4 border-t border-beige/60 px-5 py-2.5 transition-colors duration-500 group-hover:border-white/10">
    <div>
      <p class="text-[8px] font-medium tracking-[0.15em] uppercase text-taupe-light transition-colors duration-500 group-hover:text-white/40">Length</p>
      <p class="num mt-0.5 text-[11px] text-charcoal transition-colors duration-500 group-hover:text-white/80">${formatLength(yacht.length)}</p>
    </div>
    <div>
      <p class="text-[8px] font-medium tracking-[0.15em] uppercase text-taupe-light transition-colors duration-500 group-hover:text-white/40">Guests</p>
      <p class="num mt-0.5 text-[11px] text-charcoal transition-colors duration-500 group-hover:text-white/80">${yacht.sleeps || "—"}</p>
    </div>
    <div>
      <p class="text-[8px] font-medium tracking-[0.15em] uppercase text-taupe-light transition-colors duration-500 group-hover:text-white/40">Year</p>
      <p class="num mt-0.5 text-[11px] text-charcoal transition-colors duration-500 group-hover:text-white/80">${yacht.builtYear ?? "—"}</p>
    </div>
    <div>
      <p class="text-[8px] font-medium tracking-[0.15em] uppercase text-taupe-light transition-colors duration-500 group-hover:text-white/40">Cabins</p>
      <p class="num mt-0.5 text-[11px] text-charcoal transition-colors duration-500 group-hover:text-white/80">${yacht.cabins || "—"}</p>
    </div>
  </div>
</div>
</a>`.trim();
}

/**
 * EUR-equivalent price in cents for a yacht. Returns null for "On Request"
 * yachts (no week or day price set, or ≤ 0). Conversion uses the current
 * activeRates from currency.ts — which start at fallbacks and update once
 * /api/fx-rates.json resolves. We deliberately do NOT re-sort when rates
 * arrive (would shuffle cards under the user); fallback rates are within
 * a few percent of live, so initial page-1 ordering is correct.
 */
export function priceInEurCents(y: YachtCard): number | null {
  const native = y.weekPricingFrom != null && y.weekPricingFrom > 0
    ? y.weekPricingFrom
    : y.dayPricingFrom != null && y.dayPricingFrom > 0
      ? y.dayPricingFrom * 7
      : null;
  if (native == null || native <= 0) return null;
  return convertCents(native, y.currency, "EUR");
}

function compareByPrice(a: YachtCard, b: YachtCard, dir: "asc" | "desc"): number {
  const ap = priceInEurCents(a);
  const bp = priceInEurCents(b);
  // "On Request" always sorts last regardless of direction.
  if (ap == null && bp == null) return 0;
  if (ap == null) return 1;
  if (bp == null) return -1;
  return dir === "asc" ? ap - bp : bp - ap;
}

export function sortYachts(items: YachtCard[], mode: SortMode, activeYachtType = ""): YachtCard[] {
  if (mode === "default") {
    // On the broad /yachts listing, lead with the curated subset: skip
    // boats >100m and any Sailing/Classic. Excluded boats aren't removed —
    // they fall to later pages via pagination. Category-filtered views
    // (?yachtType=...) keep the snapshot order untouched.
    if (activeYachtType) return items;
    // Core business leads: from €100,000/week and up to 12 guests (private
    // superyacht charter). Within each group, newer yachts come first and
    // classics rank alongside the newest (they're desirable in their own
    // right). Yachts over 100m go last. Nothing is removed, so clients
    // filtering for larger groups or lower budgets still find everything.
    const core: YachtCard[] = [];
    const eligible: YachtCard[] = [];
    const tail: YachtCard[] = [];
    for (const y of items) {
      if (y.length > 100) { tail.push(y); continue; }
      const eur = priceInEurCents(y);
      const isCore =
        eur != null && eur >= CORE_MIN_WEEK_EUR * 100 &&
        Number.isFinite(y.sleeps) && y.sleeps > 0 && y.sleeps <= CORE_MAX_GUESTS;
      (isCore ? core : eligible).push(y);
    }
    const rankYear = (y: YachtCard): number => {
      const types = y.yachtType ?? [];
      if (types.includes("Classic")) return CURRENT_YEAR;
      return y.builtYear ?? 0;
    };
    // Stable sort: equal years keep the curated snapshot order.
    const byDesirability = (list: YachtCard[]) =>
      list.map((y, i) => ({ y, i }))
        .sort((p, q) => rankYear(q.y) - rankYear(p.y) || p.i - q.i)
        .map((x) => x.y);
    return [...byDesirability(core), ...byDesirability(eligible), ...tail];
  }
  const out = items.slice();
  switch (mode) {
    case "name-asc":    out.sort((a, b) => a.name.localeCompare(b.name)); break;
    case "price-asc":   out.sort((a, b) => compareByPrice(a, b, "asc")); break;
    case "price-desc":  out.sort((a, b) => compareByPrice(a, b, "desc")); break;
    case "length-asc":  out.sort((a, b) => a.length - b.length); break;
    case "length-desc": out.sort((a, b) => b.length - a.length); break;
  }
  return out;
}
