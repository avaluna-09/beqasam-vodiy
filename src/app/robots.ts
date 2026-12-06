import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/api", "/ru/cart", "/uz/cart", "/ru/checkout", "/uz/checkout", "/ru/order", "/uz/order"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}