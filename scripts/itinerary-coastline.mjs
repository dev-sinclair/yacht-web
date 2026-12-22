// Saves the island outlines around an itinerary's stops, for its route map.
// Usage: node scripts/itinerary-coastline.mjs <slug>
// Outlines are Natural Earth 1:10m (public domain). Illustrative only.
import { readFile, writeFile, mkdir } from "node:fs/promises";

const slug = process.argv[2];
if (!slug) throw new Error("Usage: node scripts/itinerary-coastline.mjs <slug>");
const dir = "src/data/itineraries";
const { stops } = JSON.parse(await readFile(`${dir}/${slug}.json`, "utf8"));
const lons = stops.map((s) => s.lon);
const lats = stops.map((s) => s.lat);
const pad = Math.max(0.35, (Math.max(...lons) - Math.min(...lons)) * 0.35);
const box = [Math.min(...lons) - pad, Math.min(...lats) - pad, Math.max(...lons) + pad, Math.max(...lats) + pad];

const rings = [];
for (const name of ["ne_10m_land", "ne_10m_minor_islands"]) {
  const res = await fetch(`https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/${name}.geojson`);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  for (const { geometry: g } of (await res.json()).features) {
    for (const [ring] of g.type === "Polygon" ? [g.coordinates] : g.coordinates) {
      const x = ring.map((p) => p[0]);
      const y = ring.map((p) => p[1]);
      if (Math.max(...x) < box[0] || Math.min(...x) > box[2] || Math.max(...y) < box[1] || Math.min(...y) > box[3]) continue;
      rings.push(ring.map(([a, b]) => [+a.toFixed(3), +b.toFixed(3)]));
    }
  }
}
await mkdir(`${dir}/coastlines`, { recursive: true });
await writeFile(`${dir}/coastlines/${slug}.json`, JSON.stringify(rings) + "\n");
console.log(`${rings.length} outlines saved for ${slug}`);
