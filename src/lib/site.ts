// Canonical public address of the site. Used for canonical tags, social
// share URLs, the sitemap and structured data — so search engines always
// credit sinclairyachting.com, never a Vercel preview address.
export const SITE_URL = "https://sinclairyachting.com";

export const BUSINESS = {
  name: "Sinclair Yachting",
  legalName: "Sinclair Yachting Ltd",
  email: "info@sinclairyachting.com",
  telephone: "+44 7779 130021",
  whatsapp: "+34 744 409 765",
  linkedin: "https://www.linkedin.com/company/sinclair-yachting-ltd/",
  address: {
    streetAddress: "167-169 Great Portland Street, 5th Floor",
    addressLocality: "London",
    postalCode: "W1W 5PF",
    addressCountry: "GB",
  },
  description:
    "Sinclair Yachting is an independent superyacht brokerage based in London and Palma de Mallorca, offering crewed yacht charter, charter management, yacht management, acquisition and sales, and new-build representation.",
} as const;

export function absoluteUrl(path: string): string {
  return new URL(path, SITE_URL).href;
}
