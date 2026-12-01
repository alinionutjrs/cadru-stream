import type { MetadataRoute } from "next";

const BASE = "https://cadru-stream.vercel.app";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // pagini personale / utilitare / player — nu au conținut indexabil
        disallow: ["/api/", "/search", "/watch", "/watchlist", "/history", "/settings", "/diagnostics", "/tv", "/offline"],
      },
      // AI crawlers — explicit permiteți (recomandare din researchul SEO)
      { userAgent: "GPTBot", allow: "/" },
      { userAgent: "ClaudeBot", allow: "/" },
      { userAgent: "PerplexityBot", allow: "/" },
    ],
    sitemap: `${BASE}/sitemap.xml`,
  };
}
