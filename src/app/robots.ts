import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/dashboard", "/ledger", "/notifications", "/login", "/api"],
      },
    ],
    sitemap: "https://www.easytech.org.uk/sitemap.xml",
    host: "https://www.easytech.org.uk",
  };
}
