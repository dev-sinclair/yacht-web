import type { APIRoute } from "astro";
import { getAllRegions } from "../lib/destinations/registry";
import { getAllYachts } from "../data/yacht-service";
import { absoluteUrl } from "../lib/site";

// XML sitemap for Google, Bing and AI crawlers. Lists every public page:
// core pages, each destination region and each eligible charter yacht.
// Rebuilt on every deploy, so new yachts from the Ankor sync appear
// automatically.
export const prerender = true;

const CORE_PAGES: Array<{ path: string; priority: string; changefreq: string }> = [
  { path: "/", priority: "1.0", changefreq: "weekly" },
  { path: "/charter", priority: "0.9", changefreq: "monthly" },
  { path: "/about", priority: "0.8", changefreq: "monthly" },
  { path: "/yachts", priority: "0.9", changefreq: "daily" },
  { path: "/destinations", priority: "0.8", changefreq: "monthly" },
  { path: "/charter-management", priority: "0.7", changefreq: "monthly" },
  { path: "/yacht-management", priority: "0.7", changefreq: "monthly" },
  { path: "/sales", priority: "0.7", changefreq: "monthly" },
  { path: "/build", priority: "0.7", changefreq: "monthly" },
  { path: "/fuel-calculator", priority: "0.6", changefreq: "monthly" },
  { path: "/privacy-policy", priority: "0.2", changefreq: "yearly" },
  { path: "/terms-of-service", priority: "0.2", changefreq: "yearly" },
];

function entry(path: string, priority: string, changefreq: string, lastmod: string): string {
  return `  <url><loc>${absoluteUrl(path)}</loc><lastmod>${lastmod}</lastmod><changefreq>${changefreq}</changefreq><priority>${priority}</priority></url>`;
}

export const GET: APIRoute = async () => {
  const lastmod = new Date().toISOString().slice(0, 10);
  const urls: string[] = CORE_PAGES.map((p) => entry(p.path, p.priority, p.changefreq, lastmod));
  for (const r of getAllRegions()) urls.push(entry(`/destinations/${r.slug}`, "0.8", "monthly", lastmod));
  for (const y of await getAllYachts()) urls.push(entry(`/yachts/${y.slug}`, "0.6", "weekly", lastmod));

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
};
