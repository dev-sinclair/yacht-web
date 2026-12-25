// HTML for the yacht detail page. Rendered on the server so search engines and
// AI crawlers (most of which don't run JavaScript) can read every yacht.
import type { Yacht } from "../data/types/yacht";
import { weekEquivalentCents } from "../data/yacht-service";
import { SITE_URL, absoluteUrl } from "./site";
import { yachtWhatsAppUrl } from "./yacht-whatsapp";

// ----- formatting helpers (mirror src/data/yacht-service.ts on the client) -----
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

function escapeHtml(s: string | number | null | undefined): string {
  if (s === null || s === undefined) return "";
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * Pulls "Summer/Winter Base Port" and "Summer/Winter Operating Area" lines
 * (plus a bare "Operating Area: X" line when no seasonal split is present)
 * out of the Ankor description so they can be rendered as their own titled
 * blocks. Returns the description with those lines removed and orphan
 * blank lines collapsed.
 */
function extractCruisingInfo(desc: string | null | undefined): {
  summerPort: string | null;
  winterPort: string | null;
  summerArea: string | null;
  winterArea: string | null;
  operatingArea: string | null;
  body: string;
} {
  const text = desc ?? "";
  const summerPortRe = /^[ \t]*Summer\s+Base\s+Port\s*:\s*(.+?)[ \t]*$/im;
  const winterPortRe = /^[ \t]*Winter\s+Base\s+Port\s*:\s*(.+?)[ \t]*$/im;
  const summerAreaRe = /^[ \t]*Summer\s+Operating\s+Area\s*:\s*(.+?)[ \t]*$/im;
  const winterAreaRe = /^[ \t]*Winter\s+Operating\s+Area\s*:\s*(.+?)[ \t]*$/im;
  // Bare "Operating Area:" — value may be empty (often is when seasonal
  // variants follow). We strip the line either way.
  const operatingAreaRe = /^[ \t]*Operating\s+Area\s*:\s*(.*?)[ \t]*$/im;

  const summerPort = text.match(summerPortRe)?.[1]?.trim() || null;
  const winterPort = text.match(winterPortRe)?.[1]?.trim() || null;
  const summerArea = text.match(summerAreaRe)?.[1]?.trim() || null;
  const winterArea = text.match(winterAreaRe)?.[1]?.trim() || null;
  const opValue = text.match(operatingAreaRe)?.[1]?.trim() || null;
  // Only surface the bare Operating Area when seasonal variants are absent —
  // otherwise it duplicates information already in the Summer/Winter rows.
  const operatingArea = summerArea || winterArea ? null : opValue;

  const body = text
    .replace(summerPortRe, "")
    .replace(winterPortRe, "")
    .replace(summerAreaRe, "")
    .replace(winterAreaRe, "")
    .replace(operatingAreaRe, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { summerPort, winterPort, summerArea, winterArea, operatingArea, body };
}

// WhatsApp SVG path used by Hero, pricing card, and Inquiry CTA
const WA_SVG = (size: string) => `
<svg class="${size}" viewBox="0 0 24 24" fill="currentColor">
<path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
</svg>`;

export function yachtEnquiryUrl(yacht: Yacht): string {
  return yachtWhatsAppUrl(yacht.blueprint.name, `/yachts/${yacht.slug}`);
}

// Ankor cabin types sometimes already end in "Cabins" ("Double Cabins"),
// which used to render as "Double Cabins Cabins".
function cabinLabel(type: string): string {
  const base = String(type ?? "").trim().replace(/\s*cabins?$/i, "");
  return `${base} cabins`;
}

// ----- section renderers -----
function renderHero(yacht: Yacht): string {
  const image = yacht.images[0] ?? { url: "", alt: yacht.blueprint.name };
  return `
<section class="relative h-screen w-full bg-white px-3 pb-3 sm:px-4 sm:pb-4 lg:px-5 lg:pb-5">
<div id="hero" class="relative h-full w-full overflow-hidden bg-deep">
<img src="${escapeHtml(image.url)}" alt="${escapeHtml(image.alt)}" class="absolute inset-0 h-full w-full object-cover" loading="eager" />
<div class="absolute inset-0 bg-gradient-to-t from-black/60 via-black/15 to-transparent"></div>
<div class="absolute bottom-0 left-0 right-0 z-10 px-6 pb-10 sm:px-8 lg:px-12">
  <div class="mx-auto max-w-[1440px] flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
    <div>
      <span class="inline-block bg-white/90 px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.15em] text-charcoal backdrop-blur-sm mb-4">
        ${escapeHtml(yacht.yachtType.join(" / "))}
      </span>
      <h1 class="text-4xl font-light tracking-[0.12em] uppercase text-white sm:text-5xl lg:text-6xl xl:text-7xl" style="font-family: 'Raleway', sans-serif; font-weight: 300;">
        ${escapeHtml(yacht.blueprint.name)}
      </h1>
      <p class="mt-2 text-sm text-white/60 tracking-wider">
        ${escapeHtml(yacht.blueprint.builder)} &middot; ${escapeHtml(yacht.blueprint.buildYear)}
      </p>
    </div>
    <a href="${escapeHtml(yachtEnquiryUrl(yacht))}" target="_blank" rel="noopener noreferrer" class="btn-fill-light inline-flex items-center gap-3 border border-white/30 px-6 py-3 text-[11px] font-medium tracking-[0.2em] uppercase text-white shrink-0">
      Enquire on WhatsApp ${WA_SVG("w-4 h-4")}
    </a>
  </div>
</div>
</div>
</section>`.trim();
}

function renderQuickSpecs(yacht: Yacht): string {
  const quickSpecs = [
    { label: "Length", value: formatLength(yacht.blueprint.length) },
    { label: "Beam", value: `${yacht.blueprint.beam}m` },
    { label: "Guests", value: `${yacht.blueprint.sleeps}` },
    { label: "Cabins", value: `${yacht.cabins.total}` },
    { label: "Year", value: `${yacht.blueprint.buildYear}` },
    { label: "Builder", value: yacht.blueprint.builder },
    { label: "Top Speed", value: `${yacht.performance.topSpeed} kn` },
    { label: "Cruising Speed", value: `${yacht.performance.cruisingSpeed} kn` },
  ];
  return `
<section class="border-b border-beige/60 bg-white py-6">
<div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
  <div class="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-8">
    ${quickSpecs.map((s) => `
      <div>
        <p class="text-[8px] font-medium tracking-[0.15em] uppercase text-taupe-light">${escapeHtml(s.label)}</p>
        <p class="num mt-0.5 text-sm text-charcoal">${escapeHtml(s.value)}</p>
      </div>
    `).join("")}
  </div>
</div>
</section>`.trim();
}

function renderTechSpecs(yacht: Yacht): string {
  // Skip rows whose value is empty or zero — yachts often have partial
  // metadata in Ankor and "Architect: " (blank) looks broken.
  const detailSpecs = [
    { label: "Hull Type", value: yacht.hull.type },
    { label: "Hull Construction", value: yacht.hull.construction },
    { label: "Draft", value: yacht.blueprint.draft > 0 ? `${yacht.blueprint.draft}m` : "" },
    { label: "Architect", value: yacht.blueprint.architect },
    { label: "Bathrooms", value: yacht.cabins.bathrooms > 0 ? `${yacht.cabins.bathrooms}` : "" },
    { label: "Day Capacity", value: yacht.blueprint.cruisingCapacity > 0 ? `${yacht.blueprint.cruisingCapacity}` : "" },
    ...(yacht.blueprint.refitYear ? [{ label: "Last Refit", value: `${yacht.blueprint.refitYear}` }] : []),
  ].filter((s) => !!s.value && String(s.value).trim() !== "");
  return `
<section class="bg-white py-16 lg:py-20" id="specs">
<div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
  <div data-reveal>
    <p class="text-[11px] font-light tracking-[0.3em] uppercase text-gold/70">Specifications</p>
    <h2 class="mt-3 text-3xl font-light tracking-[0.15em] uppercase text-charcoal sm:text-4xl" style="font-family: 'Raleway', sans-serif; font-weight: 300;">
      Technical Details
    </h2>
  </div>
  <div class="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3" data-reveal>
    ${detailSpecs.map((s) => `
      <div class="flex justify-between border-b border-beige/40 py-3">
        <span class="text-xs font-medium tracking-[0.1em] uppercase text-taupe-light">${escapeHtml(s.label)}</span>
        <span class="num text-sm text-charcoal">${escapeHtml(s.value)}</span>
      </div>
    `).join("")}
    ${yacht.cabins.byType.map((c) => `
      <div class="flex justify-between border-b border-beige/40 py-3">
        <span class="text-xs font-medium tracking-[0.1em] uppercase text-taupe-light">${escapeHtml(cabinLabel(c.type))}</span>
        <span class="num text-sm text-charcoal">${escapeHtml(c.count)}</span>
      </div>
    `).join("")}
  </div>
</div>
</section>`.trim();
}

function renderDescriptionPricing(yacht: Yacht): string {
  // Week-only display. Day-only yachts get their aggregated week price
  // (day × 7) so the user never sees a "/day" rate on this page.
  const weekCents =
    yacht.weekPricingFrom != null && yacht.weekPricingFrom > 0
      ? yacht.weekPricingFrom
      : yacht.dayPricingFrom != null && yacht.dayPricingFrom > 0
        ? yacht.dayPricingFrom * 7
        : null;
  const priceMain = weekCents != null
    ? formatPrice(weekCents, yacht.currency)
    : "On Request";
  const priceUnit = weekCents != null ? "week" : "";
  const {
    summerPort,
    winterPort,
    summerArea,
    winterArea,
    operatingArea,
    body: descriptionBody,
  } = extractCruisingInfo(yacht.description);
  const field = (label: string, value: string) => `
    <div>
      <p class="text-[10px] font-medium tracking-[0.15em] uppercase text-taupe-light">${escapeHtml(label)}</p>
      <p class="mt-1 text-sm text-charcoal">${escapeHtml(value)}</p>
    </div>`;
  const portsRow = summerPort || winterPort ? `
    <div class="grid gap-5 ${summerPort && winterPort ? "sm:grid-cols-2" : ""}">
      ${summerPort ? field("Summer Base Port", summerPort) : ""}
      ${winterPort ? field("Winter Base Port", winterPort) : ""}
    </div>` : "";
  const areasRow = summerArea || winterArea ? `
    <div class="grid gap-5 ${summerArea && winterArea ? "sm:grid-cols-2" : ""}">
      ${summerArea ? field("Summer Operating Area", summerArea) : ""}
      ${winterArea ? field("Winter Operating Area", winterArea) : ""}
    </div>` : "";
  const opRow = operatingArea ? field("Operating Area", operatingArea) : "";
  const cruisingInfoHtml = portsRow || areasRow || opRow ? `
    <div class="mt-6 space-y-5">${portsRow}${areasRow}${opRow}</div>` : "";
  const zonesHtml = yacht.geographicZones.length > 0 ? `
    <div class="mt-6">
      <p class="text-xs font-medium tracking-[0.1em] uppercase text-taupe-light mb-2">Cruising Areas</p>
      <div class="flex flex-wrap gap-2">
        ${yacht.geographicZones.map((z) => `
          <span class="px-3 py-1 text-[10px] font-medium tracking-[0.1em] uppercase border border-beige/60 text-taupe">${escapeHtml(z)}</span>
        `).join("")}
      </div>
    </div>` : "";

  return `
<section class="bg-white py-16 lg:py-20">
<div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
  <div class="grid gap-12 lg:grid-cols-[1fr_380px] lg:gap-20">
    <div data-reveal>
      <p class="text-[11px] font-light tracking-[0.3em] uppercase text-gold/70">Overview</p>
      <h2 class="mt-3 text-3xl font-light tracking-[0.15em] uppercase text-charcoal sm:text-4xl" style="font-family: 'Raleway', sans-serif; font-weight: 300;">
        About ${escapeHtml(yacht.blueprint.name)}
      </h2>
      ${cruisingInfoHtml}
      <div class="overview-collapse mt-6" data-collapsed="true">
        <p class="overview-text text-base leading-[1.8] text-taupe">${escapeHtml(descriptionBody)}</p>
        <div class="overview-fade" aria-hidden="true"></div>
      </div>
      <button type="button" class="overview-toggle group" aria-expanded="false">
        Read more
        <svg class="h-3 w-3 transition-transform duration-300 group-hover:translate-y-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
          <path d="M19 9l-7 7-7-7" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
      ${zonesHtml}
    </div>
    <div class="lg:sticky lg:top-28 self-start" data-reveal>
      <div class="border border-beige/60 p-6">
        <p class="text-[10px] font-medium tracking-[0.15em] uppercase text-taupe-light">Charter from</p>
        <p class="num mt-1 text-2xl tracking-[0.05em] text-charcoal sm:text-3xl">
          <span
            class="cur-price"
            data-week-cents="${yacht.weekPricingFrom ?? ""}"
            data-day-cents="${yacht.dayPricingFrom ?? ""}"
            data-native="${escapeHtml(yacht.currency || "EUR")}"
            data-unit-class="text-base text-taupe-light font-light"
          >${escapeHtml(priceMain)}${priceUnit ? `<span class="text-base text-taupe-light font-light"> / ${priceUnit}</span>` : ""}</span>
        </p>
        <div class="mt-6 grid grid-cols-2 gap-3 border-t border-beige/40 pt-6">
          <div>
            <p class="text-[8px] font-medium tracking-[0.15em] uppercase text-taupe-light">Length</p>
            <p class="num mt-0.5 text-sm text-charcoal">${yacht.blueprint.length.toFixed(1)}m</p>
          </div>
          <div>
            <p class="text-[8px] font-medium tracking-[0.15em] uppercase text-taupe-light">Guests</p>
            <p class="num mt-0.5 text-sm text-charcoal">${yacht.blueprint.sleeps}</p>
          </div>
          <div>
            <p class="text-[8px] font-medium tracking-[0.15em] uppercase text-taupe-light">Cabins</p>
            <p class="num mt-0.5 text-sm text-charcoal">${yacht.cabins.total}</p>
          </div>
          <div>
            <p class="text-[8px] font-medium tracking-[0.15em] uppercase text-taupe-light">Crew</p>
            <p class="num mt-0.5 text-sm text-charcoal">${yacht.crew.length}</p>
          </div>
        </div>
        <a href="${escapeHtml(yachtEnquiryUrl(yacht))}" target="_blank" rel="noopener noreferrer" class="btn-fill mt-6 w-full inline-flex items-center justify-center gap-3 border border-deep/20 px-6 py-3.5 text-[11px] font-medium tracking-[0.2em] uppercase text-charcoal">
          Enquire on WhatsApp ${WA_SVG("w-4 h-4")}
        </a>
        <p class="mt-4 text-[11px] font-light leading-relaxed text-taupe-light">
          Specifications, cruising areas and rates are supplied by the yacht&rsquo;s central agent and are subject to confirmation at the time of enquiry.
        </p>
      </div>
    </div>
  </div>
</div>
</section>`.trim();
}

function renderAmenities(yacht: Yacht): string {
  const sections = [
    { title: "Amenities", items: yacht.amenities },
    { title: "Toys & Water Sports", items: yacht.toys },
    { title: "Entertainment", items: yacht.entertainment },
    ...(yacht.tenders.length > 0 ? [{ title: "Tenders", items: yacht.tenders }] : []),
  ].filter((s) => s.items.length > 0);

  if (sections.length === 0) return "";

  return `
<section class="bg-cream/30 py-16 lg:py-20">
<div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
  <div data-reveal>
    <p class="text-[11px] font-light tracking-[0.3em] uppercase text-gold/70">On Board</p>
    <h2 class="mt-3 text-3xl font-light tracking-[0.15em] uppercase text-charcoal sm:text-4xl" style="font-family: 'Raleway', sans-serif; font-weight: 300;">
      Amenities & Features
    </h2>
  </div>
  <div class="mt-10 grid gap-10 sm:grid-cols-2 lg:grid-cols-4" data-reveal-stagger>
    ${sections.map((s) => `
      <div>
        <h3 class="text-xs font-medium tracking-[0.15em] uppercase text-charcoal mb-4" style="font-family: 'Raleway', sans-serif;">${escapeHtml(s.title)}</h3>
        <ul class="space-y-2">
          ${s.items.map((it) => `
            <li class="flex items-center gap-2 text-sm text-taupe">
              <span class="w-1 h-1 rounded-full bg-gold/50 shrink-0"></span>
              ${escapeHtml(it)}
            </li>
          `).join("")}
        </ul>
      </div>
    `).join("")}
  </div>
</div>
</section>`.trim();
}

function renderGallery(yacht: Yacht): string {
  const images = yacht.images.slice(1);
  if (images.length === 0) return "";
  // Two visibility thresholds — mobile shows 6 (two rows of 3), desktop
  // shows 8 (two rows of 4). Each image gets per-viewport flags so CSS
  // can reveal the right set per breakpoint. The "View more" button is
  // hidden on lg+ when desktop already shows everything.
  const MOBILE_VISIBLE = 6;
  const DESKTOP_VISIBLE = 8;
  const mobileExtra = images.length - MOBILE_VISIBLE;
  const desktopExtra = images.length - DESKTOP_VISIBLE;
  const hasMoreMobile = mobileExtra > 0;
  const hasMoreDesktop = desktopExtra > 0;
  const moreLabel = (n: number) => `View ${n} more ${n === 1 ? "photo" : "photos"}`;
  return `
<section class="bg-white py-16 lg:py-20">
<div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
  <div data-reveal>
    <p class="text-[11px] font-light tracking-[0.3em] uppercase text-gold/70">Gallery</p>
    <h2 class="mt-3 text-3xl font-light tracking-[0.15em] uppercase text-charcoal sm:text-4xl" style="font-family: 'Raleway', sans-serif; font-weight: 300;">
      ${escapeHtml(yacht.blueprint.name)}
    </h2>
  </div>
  <div data-gallery-grid class="mt-10 grid grid-cols-3 gap-2 sm:gap-3 lg:grid-cols-4 lg:gap-4" data-reveal-stagger>
    ${images.map((img, i) => {
      const flags =
        (i >= MOBILE_VISIBLE ? ' data-gallery-extra-mobile="true"' : "") +
        (i >= DESKTOP_VISIBLE ? ' data-gallery-extra-desktop="true"' : "");
      return `
      <button type="button" data-gallery-item data-gallery-index="${i}" class="group/cell aspect-[4/3] overflow-hidden bg-cream cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"${flags}>
        <img src="${escapeHtml(img.url)}" alt="${escapeHtml(img.alt)}" class="h-full w-full object-cover transition-transform duration-500 group-hover/cell:scale-105" loading="lazy" width="400" height="300" />
      </button>`;
    }).join("")}
  </div>
  ${hasMoreMobile ? `
  <div class="mt-8 text-center${!hasMoreDesktop ? " lg:hidden" : ""}">
    <button type="button" data-gallery-toggle class="btn-fill inline-flex items-center gap-3 border border-deep/20 px-8 py-3.5 text-[11px] font-medium tracking-[0.2em] uppercase text-charcoal cursor-pointer">
      ${hasMoreDesktop
        ? `<span class="lg:hidden">${moreLabel(mobileExtra)}</span><span class="hidden lg:inline">${moreLabel(desktopExtra)}</span>`
        : moreLabel(mobileExtra)}
      <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
        <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7" />
      </svg>
    </button>
  </div>
  ` : ""}
</div>

<!-- Lightbox: hidden by default, toggled by JS when a thumbnail is clicked. -->
<div data-lightbox aria-hidden="true" role="dialog" class="fixed inset-0 z-[100] hidden items-center justify-center bg-black/90 px-4 py-12 sm:px-12">
  <button type="button" data-lightbox-close aria-label="Close gallery" class="absolute top-4 right-4 flex h-10 w-10 items-center justify-center text-white/80 transition-colors duration-200 hover:cursor-pointer hover:text-white sm:top-6 sm:right-6">
    <svg class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
      <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
    </svg>
  </button>
  <button type="button" data-lightbox-prev aria-label="Previous image" class="absolute left-2 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center text-white/80 transition-colors duration-200 hover:cursor-pointer hover:text-white sm:left-6">
    <svg class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
      <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
    </svg>
  </button>
  <button type="button" data-lightbox-next aria-label="Next image" class="absolute right-2 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center text-white/80 transition-colors duration-200 hover:cursor-pointer hover:text-white sm:right-6">
    <svg class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
      <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
    </svg>
  </button>
  <img data-lightbox-image src="" alt="" class="max-h-full max-w-full object-contain pointer-events-none" />
  <div data-lightbox-counter class="absolute bottom-4 left-1/2 -translate-x-1/2 text-[11px] font-medium tracking-[0.25em] uppercase text-white/60 num pointer-events-none"></div>
</div>
</section>`.trim();
}

function renderInquiry(yacht: Yacht): string {
  return `
<section class="bg-white py-20 lg:py-24">
<div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 text-center">
  <p class="text-[11px] font-light tracking-[0.3em] uppercase text-gold/70" data-reveal="fade">Interested?</p>
  <h2 class="mt-4 text-3xl font-light tracking-[0.15em] uppercase text-charcoal sm:text-4xl lg:text-5xl" style="font-family: 'Raleway', sans-serif; font-weight: 300;" data-reveal>
    Enquire About ${escapeHtml(yacht.blueprint.name)}
  </h2>
  <p class="mx-auto mt-5 max-w-lg text-base text-taupe" data-reveal>
    Speak directly with our team to check availability, or discuss itineraries.
  </p>
  <div class="mt-10" data-reveal>
    <a href="${escapeHtml(yachtEnquiryUrl(yacht))}" target="_blank" rel="noopener noreferrer" class="btn-fill inline-flex items-center gap-3 border border-deep/20 px-10 py-4 text-[11px] font-medium tracking-[0.2em] uppercase text-charcoal">
      Chat on WhatsApp ${WA_SVG("w-5 h-5")}
    </a>
  </div>
</div>
</section>`.trim();
}

/** schema.org description of the yacht, for BaseLayout's structuredData. */
export function yachtStructuredData(yacht: Yacht): Record<string, unknown> {
  const weekCents = weekEquivalentCents(yacht);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: yacht.blueprint.name,
    description: extractCruisingInfo(yacht.description).body,
    url: absoluteUrl(`/yachts/${yacht.slug}`),
    image: yacht.images.slice(0, 3).map((i) => i.url),
    ...(yacht.blueprint.builder ? { brand: { "@type": "Brand", name: yacht.blueprint.builder } } : {}),
    ...(weekCents ? {
      offers: {
        "@type": "Offer",
        url: absoluteUrl(`/yachts/${yacht.slug}`),
        priceCurrency: yacht.currency,
        price: (weekCents / 100).toString(),
        priceSpecification: {
          "@type": "UnitPriceSpecification",
          priceCurrency: yacht.currency,
          price: (weekCents / 100).toString(),
          unitText: "week",
        },
        seller: { "@id": `${SITE_URL}/#organization` },
      },
    } : {}),
  };
}

export function renderYacht(yacht: Yacht): string {
  return [
    renderHero(yacht),
    renderQuickSpecs(yacht),
    renderTechSpecs(yacht),
    renderDescriptionPricing(yacht),
    renderGallery(yacht),
    renderAmenities(yacht),
    renderInquiry(yacht),
  ].join("\n");
}
