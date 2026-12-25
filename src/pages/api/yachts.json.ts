import type { APIRoute } from "astro";
import { getFacets, isYachtCategory, isYachtSeason } from "../../data/yacht-service";
import { queryYachts } from "../../lib/yacht-query";

export const GET: APIRoute = async ({ url }) => {
  const rawType = url.searchParams.get("yachtType") ?? "";
  const activeType = isYachtCategory(rawType) ? rawType : "";

  const rawSeason = url.searchParams.get("season") ?? "";
  const activeSeason = isYachtSeason(rawSeason) ? rawSeason : "";

  try {
    const items = await queryYachts({
      yachtType: activeType,
      region: url.searchParams.get("region") ?? "",
      location: url.searchParams.get("location") ?? "",
      season: activeSeason,
    });

    const facets = getFacets(items);

    return new Response(JSON.stringify({ items, facets }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=86400",
      },
    });
  } catch (err) {
    console.error("[api/yachts] failed:", err);
    return new Response(JSON.stringify({ error: "Failed to load yachts" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
