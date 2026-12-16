import type { APIRoute } from "astro";
import { absoluteUrl } from "../lib/site";

// Search engines and AI assistants (ChatGPT, Claude, Perplexity, Google's
// AI answers) are all welcome to read the public site. API routes and the
// private /welcome page are excluded.
export const prerender = true;

export const GET: APIRoute = () => {
  const body = [
    "User-agent: *",
    "Allow: /",
    "Disallow: /api/",
    "Disallow: /welcome",
    "",
    "# AI search and assistant crawlers — explicitly allowed",
    ...[
      "GPTBot",
      "OAI-SearchBot",
      "ChatGPT-User",
      "ClaudeBot",
      "Claude-SearchBot",
      "Claude-User",
      "PerplexityBot",
      "Perplexity-User",
      "Google-Extended",
      "Applebot-Extended",
    ].flatMap((ua) => [`User-agent: ${ua}`, "Allow: /", "Disallow: /api/", ""]),
    `Sitemap: ${absoluteUrl("/sitemap.xml")}`,
    "",
  ].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
